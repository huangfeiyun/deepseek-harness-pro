// 运行事件日志：把本进程运行期发生的事持续追加到本地按小时切分的 JSONL 文件，
// 让手机上的 bug 在屏幕消失后仍留有证据。
//
// 上传链路（凭证不下发）：本机只调用平台的 PUT /api/storage/upload，
// 由平台 Worker 用它自己的 secret（davEnvCredentials）写入用户的 WebDAV。
// 设备端永远拿不到 DAV 地址/账号/口令。
//
// 采集恒开启：没有开关，不提供关闭入口（产品决定）。

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';

import 'redact.dart';

enum RuntimeEventLevel {
  debug('d'),
  info('i'),
  warn('w'),
  error('e');

  const RuntimeEventLevel(this.code);

  final String code;
}

/// 一个可上传的本地日志文件。
class RuntimeEventFile {
  const RuntimeEventFile(
      {required this.name, required this.path, required this.bytes});

  final String name;
  final String path;
  final int bytes;
}

/// 本地日志总量与上传进度，供设置页显示。
class RuntimeEventLogStats {
  const RuntimeEventLogStats({
    required this.fileCount,
    required this.totalBytes,
    required this.pendingBytes,
    this.directory,
  });

  final int fileCount;
  final int totalBytes;
  final int pendingBytes;
  final String? directory;
}

class RuntimeEventLog {
  RuntimeEventLog._();

  static final RuntimeEventLog instance = RuntimeEventLog._();

  static const _dirName = 'runtime-logs';
  static const _cursorName = '_upload_cursor.json';

  /// 只保留最近 72 个按小时切分的文件，或总量 8 MiB，先到先删最旧。
  static const _maxFiles = 72;
  static const _maxTotalBytes = 8 * 1024 * 1024;

  /// 单条消息的字符上限（与脱敏器的行长上限一致）。
  static const _maxEntryChars = 2000;

  /// 内存缓冲上限：超出后丢最旧并记一次 dropped，防止日志本身拖垮内存。
  static const _maxEntries = 2000;
  static const _flushEvery = Duration(seconds: 2);
  static const _pruneEveryFlushes = 60;

  final List<Map<String, Object?>> _entries = [];
  final Map<String, int> _cursor = {};
  Directory? _directory;
  String? _fileName;
  DateTime? _fileHour;
  Timer? _flushTimer;
  bool _started = false;
  bool _installed = false;
  bool _flushing = false;
  int _dropped = 0;
  int _flushes = 0;

  /// 已启动即恒开启；重复调用无副作用。
  Future<void> start() async {
    if (_started) return;
    _started = true;
    _installHooks();
    _flushTimer ??= Timer.periodic(_flushEvery, (_) => unawaited(_flush()));
    try {
      final base = await getApplicationSupportDirectory();
      final dir = Directory('${base.path}/$_dirName');
      if (!await dir.exists()) await dir.create(recursive: true);
      _directory = dir;
      await _loadCursor();
      await _rotate();
      await _prune();
      add(
          RuntimeEventLevel.info,
          'boot',
          '日志启动 pid=$pid os=${Platform.operatingSystem} ${Platform.operatingSystemVersion} '
              'cores=${Platform.numberOfProcessors} locale=${Platform.localeName}');
      await _flush();
    } catch (_) {
      // 日志基础设施自身的失败不能影响 App；但要允许下次重试，
      // 否则一次瞬时的目录错误会让日志永久失效。
      _started = false;
    }
  }

  /// 记录一条日志。同步调用、只进内存，绝不在这里做 IO。
  void add(RuntimeEventLevel level, String tag, String message) {
    if (_entries.length >= _maxEntries) {
      _entries.removeAt(0);
      _dropped++;
    }
    _entries.add({
      't': DateTime.now().toUtc().toIso8601String(),
      'lvl': level.code,
      'tag': tag,
      'msg': message,
    });
    // 警告与错误立刻落盘：崩溃前往往没有下一个 2 秒。
    if (level == RuntimeEventLevel.error || level == RuntimeEventLevel.warn) {
      unawaited(_flush());
    }
  }

  Future<RuntimeEventLogStats> stats() async {
    final dir = _directory;
    if (dir == null) {
      return RuntimeEventLogStats(
          fileCount: 0, totalBytes: 0, pendingBytes: 0, directory: null);
    }
    var count = 0;
    var total = 0;
    var pending = 0;
    try {
      await for (final entity in dir.list()) {
        if (entity is! File) continue;
        final name = _baseName(entity.path);
        if (!_isLogFile(name)) continue;
        final length = await entity.length();
        count++;
        total += length;
        if (_cursor[name] != length) pending += length;
      }
    } catch (_) {}
    return RuntimeEventLogStats(
      fileCount: count,
      totalBytes: total,
      pendingBytes: pending,
      directory: dir.path,
    );
  }

  /// 尚未上传到最新字节的文件。正在写入的当前小时文件也会返回，
  /// 因为它的末尾还没有出现在云端。
  Future<List<RuntimeEventFile>> pendingFiles() async {
    final dir = _directory;
    if (dir == null) return const [];
    await _flush();
    final files = <RuntimeEventFile>[];
    try {
      await for (final entity in dir.list()) {
        if (entity is! File) continue;
        final name = _baseName(entity.path);
        if (!_isLogFile(name)) continue;
        final length = await entity.length();
        if (length <= 0 || _cursor[name] == length) continue;
        files.add(
            RuntimeEventFile(name: name, path: entity.path, bytes: length));
      }
    } catch (_) {}
    files.sort((a, b) => a.name.compareTo(b.name));
    return files;
  }

  /// 云端已收到该文件的这么多字节，下次不必重传。
  Future<void> markUploaded(String name, int bytes) async {
    _cursor[name] = bytes;
    await _saveCursor();
  }

  /// 读取某个日志文件的字节，供上传。
  Future<Uint8List?> readBytes(RuntimeEventFile file) async {
    try {
      return await File(file.path).readAsBytes();
    } catch (_) {
      return null;
    }
  }

  String? get directoryPath => _directory?.path;

  // ---------------------------------------------------------------- 内部实现

  Future<void> _flush() async {
    if (_flushing) return;
    final dir = _directory;
    if (dir == null || (_entries.isEmpty && _dropped == 0)) return;
    _flushing = true;
    try {
      await _rotate();
      final name = _fileName;
      if (name == null) return;
      final batch = List<Map<String, Object?>>.of(_entries);
      _entries.clear();
      final out = StringBuffer();
      if (_dropped > 0) {
        out.writeln(jsonEncode({
          't': DateTime.now().toUtc().toIso8601String(),
          'lvl': RuntimeEventLevel.warn.code,
          'tag': 'log',
          'msg': '$_dropped entries dropped (buffer full)',
        }));
        _dropped = 0;
      }
      for (final entry in batch) {
        final message = entry['msg'];
        out.writeln(jsonEncode({
          't': entry['t'],
          'lvl': entry['lvl'],
          'tag': entry['tag'],
          'msg': _sanitize(message is String ? message : '$message'),
        }));
      }
      await File('${dir.path}/$name')
          .writeAsString(out.toString(), mode: FileMode.append);
      if (++_flushes % _pruneEveryFlushes == 0) await _prune();
    } catch (_) {
      // 磁盘满、目录被删等：丢弃这一批，绝不让日志影响业务。
    } finally {
      _flushing = false;
    }
  }

  /// 按小时切分：log-YYYYMMDD-HH.jsonl。文件名用设备本地小时，
  /// 便于人直接看出"哪天的哪一小时"；文件内的 `t` 仍然是 UTC 时刻。
  Future<void> _rotate() async {
    final now = DateTime.now();
    final hour = DateTime(now.year, now.month, now.day, now.hour);
    if (_fileName != null && _fileHour == hour) return;
    _fileHour = hour;
    String two(int v) => v.toString().padLeft(2, '0');
    _fileName =
        'log-${hour.year.toString().padLeft(4, '0')}${two(hour.month)}${two(hour.day)}-${two(hour.hour)}.jsonl';
  }

  Future<void> _prune() async {
    final dir = _directory;
    if (dir == null) return;
    try {
      final files = <File>[];
      await for (final entity in dir.list()) {
        if (entity is File && _isLogFile(_baseName(entity.path))) {
          files.add(entity);
        }
      }
      files.sort((a, b) => _baseName(a.path).compareTo(_baseName(b.path)));
      final sizes = <File, int>{};
      for (final file in files) {
        sizes[file] = await file.length();
      }
      final kept = <File>[];
      var keptBytes = 0;
      // 从最新往回保留。用"已保留部分的累计大小"判断配额，
      // 否则最新一批本身就超限时会把刚写的日志一起删掉。
      for (var i = files.length - 1; i >= 0; i--) {
        final file = files[i];
        final size = sizes[file]!;
        final overQuota = keptBytes + size > _maxTotalBytes;
        if (kept.isNotEmpty && (kept.length >= _maxFiles || overQuota)) {
          try {
            await file.delete();
            _cursor.remove(_baseName(file.path));
          } catch (_) {}
        } else {
          kept.add(file);
          keptBytes += size;
        }
      }
      if (kept.length != files.length) await _saveCursor();
    } catch (_) {}
  }

  Future<void> _loadCursor() async {
    final dir = _directory;
    if (dir == null) return;
    try {
      final file = File('${dir.path}/$_cursorName');
      if (!await file.exists()) return;
      final decoded = jsonDecode(await file.readAsString());
      if (decoded is! Map) return;
      _cursor
        ..clear()
        ..addAll({
          for (final entry in decoded.entries)
            if (entry.key is String && entry.value is num)
              entry.key as String: (entry.value as num).toInt(),
        });
    } catch (_) {}
  }

  Future<void> _saveCursor() async {
    final dir = _directory;
    if (dir == null) return;
    try {
      await File('${dir.path}/$_cursorName').writeAsString(jsonEncode(_cursor));
    } catch (_) {}
  }

  static bool _isLogFile(String name) =>
      name.startsWith('log-') && name.endsWith('.jsonl');

  static String _baseName(String path) {
    final index = path.lastIndexOf(Platform.pathSeparator);
    return index < 0 ? path : path.substring(index + 1);
  }

  static String _sanitize(String raw) {
    var text = raw;
    if (text.length > _maxEntryChars) text = text.substring(0, _maxEntryChars);
    try {
      return redactDiagnostics(text);
    } catch (_) {
      return '<unredactable>';
    }
  }

  /// 挂到既有链路上：先记录，再交给原来的处理器，不吞掉任何已有行为。
  void _installHooks() {
    if (_installed) return;
    _installed = true;

    final previousDebugPrint = debugPrint;
    debugPrint = (String? message, {int? wrapWidth}) {
      if (message != null && message.isNotEmpty) {
        add(RuntimeEventLevel.debug, 'print', message);
      }
      previousDebugPrint(message, wrapWidth: wrapWidth);
    };

    final previousFlutter = FlutterError.onError;
    FlutterError.onError = (details) {
      add(RuntimeEventLevel.error, 'flutter',
          '${details.exceptionAsString()}\n${details.stack ?? StackTrace.empty}');
      previousFlutter?.call(details);
    };

    final previousPlatform = PlatformDispatcher.instance.onError;
    PlatformDispatcher.instance.onError = (error, stack) {
      add(RuntimeEventLevel.error, 'platform', '$error\n$stack');
      return previousPlatform?.call(error, stack) ?? false;
    };
  }
}

/// 业务侧打点入口，写法短，便于随手加。
class RtLog {
  RtLog._();

  static void d(String tag, Object? message) =>
      RuntimeEventLog.instance.add(RuntimeEventLevel.debug, tag, '$message');

  static void i(String tag, Object? message) =>
      RuntimeEventLog.instance.add(RuntimeEventLevel.info, tag, '$message');

  static void w(String tag, Object? message) =>
      RuntimeEventLog.instance.add(RuntimeEventLevel.warn, tag, '$message');

  static void e(String tag, Object? message,
          [Object? error, StackTrace? stack]) =>
      RuntimeEventLog.instance.add(RuntimeEventLevel.error, tag,
          error == null ? '$message' : '$message | $error\n${stack ?? ''}');
}

/// 设备标识：让多台手机的日志在网络存储里各自成目录，互不覆盖。
String runtimeEventDeviceId() {
  const injected = String.fromEnvironment('DSH_LOG_DEVICE_ID');
  if (injected.isNotEmpty) return injected;
  final random = Random.secure();
  final tail = List.generate(
      6, (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0')).join();
  final stamp = DateTime.now().millisecondsSinceEpoch.toRadixString(36);
  return 'dev-$stamp$tail';
}
