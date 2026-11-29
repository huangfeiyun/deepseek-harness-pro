// 运行日志上传：固定每 1 小时把本地运行日志上传到「账号与同步 → 网络存储」，
// 目录 runtime-logs/<设备ID>/。恒开启、不可设置、不可关闭。
//
// 凭证不落地：这里只调用平台 API（PUT /api/storage/upload），
// 平台 Worker 持有 DAV 账号口令并代为写入 WebDAV。

import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../diagnostics/runtime_event_log.dart';
import '../secrets/secure_storage.dart';
import 'platform_storage_state.dart' show platformStorageApiProvider;
import 'sync_state.dart' show syncControllerProvider;

class LogUploadState {
  const LogUploadState({
    this.running = false,
    this.lastUploadAt,
    this.lastUploadedBytes = 0,
    this.lastUploadedFiles = 0,
    this.pendingBytes = 0,
    this.error,
  });

  final bool running;
  final DateTime? lastUploadAt;
  final int lastUploadedBytes;
  final int lastUploadedFiles;
  final int pendingBytes;
  final String? error;

  LogUploadState copyWith({
    bool? running,
    DateTime? lastUploadAt,
    int? lastUploadedBytes,
    int? lastUploadedFiles,
    int? pendingBytes,
    String? error,
    bool clearError = false,
  }) =>
      LogUploadState(
        running: running ?? this.running,
        lastUploadAt: lastUploadAt ?? this.lastUploadAt,
        lastUploadedBytes: lastUploadedBytes ?? this.lastUploadedBytes,
        lastUploadedFiles: lastUploadedFiles ?? this.lastUploadedFiles,
        pendingBytes: pendingBytes ?? this.pendingBytes,
        error: clearError ? null : error ?? this.error,
      );
}

final logUploadControllerProvider =
    NotifierProvider<LogUploadController, LogUploadState>(
        LogUploadController.new);

class LogUploadController extends Notifier<LogUploadState> {
  /// 固定 1 小时。没有 setter，也没有关闭选项——这是刻意的。
  static const interval = Duration(hours: 1);
  static const _lastAtKey = 'harness_log_upload_last_at';
  static const _deviceKey = 'harness_log_upload_device_id';
  static const _remoteRoot = 'runtime-logs';

  final AppSecureStorage _storage = const AppSecureStorage();
  Timer? _timer;
  Timer? _startDelay;
  bool _inFlight = false;
  String? _deviceId;

  @override
  LogUploadState build() {
    ref.onDispose(() {
      _timer?.cancel();
      _startDelay?.cancel();
    });
    // 登录/换号后立即补传一次，未登录时只保留本地文件。
    ref.listen<String?>(
      syncControllerProvider.select((s) => s.account?.token),
      (previous, next) {
        if (next != null && next.isNotEmpty && previous != next) {
          unawaited(uploadNow(silent: true));
        }
      },
    );
    unawaited(_load());
    return const LogUploadState();
  }

  Future<void> _load() async {
    String? lastRaw;
    try {
      lastRaw = await _storage.read(key: _lastAtKey);
      _deviceId = await _storage.read(key: _deviceKey);
      if (_deviceId == null || _deviceId!.isEmpty) {
        _deviceId = runtimeEventDeviceId();
        await _storage.write(key: _deviceKey, value: _deviceId);
      }
    } catch (_) {
      _deviceId ??= runtimeEventDeviceId();
    }
    if (!ref.mounted) return;
    state = state.copyWith(
        lastUploadAt: lastRaw == null ? null : DateTime.tryParse(lastRaw));
    unawaited(refreshPending());
    _schedule();
  }

  /// 无论是否登录都排定时器：未登录时到点直接跳过，登录后不必等一小时。
  void _schedule() {
    _timer?.cancel();
    _startDelay?.cancel();
    // 首轮打散到间隔的前 10%，避免同时安装的用户一起打平台接口。
    final jitter = Duration(
        milliseconds: (interval.inMilliseconds * 0.1 * _seed()).round());
    _startDelay = Timer(jitter, () {
      if (!ref.mounted) return;
      unawaited(uploadNow(silent: true));
      _timer = Timer.periodic(interval, (_) {
        if (ref.mounted) unawaited(uploadNow(silent: true));
      });
    });
  }

  double _seed() =>
      (DateTime.now().microsecondsSinceEpoch % 1000000) / 1000000.0;

  Future<void> refreshPending() async {
    try {
      final stats = await RuntimeEventLog.instance.stats();
      if (!ref.mounted) return;
      state = state.copyWith(pendingBytes: stats.pendingBytes);
    } catch (_) {}
  }

  /// 上传全部未同步的日志文件。返回值是成功上传的字节数。
  Future<int> uploadNow({bool silent = false}) async {
    if (_inFlight) return 0;
    final account = ref.read(syncControllerProvider).account;
    if (account == null) {
      if (!silent && ref.mounted) state = state.copyWith(error: '请先登录平台账号。');
      return 0;
    }
    _inFlight = true;
    if (ref.mounted) state = state.copyWith(running: true, clearError: true);
    var sent = 0;
    var files = 0;
    try {
      await RuntimeEventLog.instance.start();
      final pending = await RuntimeEventLog.instance.pendingFiles();
      if (pending.isEmpty) {
        if (ref.mounted) {
          state = state.copyWith(running: false, pendingBytes: 0);
        }
        return 0;
      }
      final api = ref.read(platformStorageApiProvider);
      final folder = '$_remoteRoot/${_deviceId ?? 'unknown'}';
      try {
        await api.mkdir(folder);
      } catch (_) {
        // 目录已存在或平台不支持 mkdir，继续尝试上传。
      }
      for (final file in pending) {
        final bytes = await RuntimeEventLog.instance.readBytes(file);
        if (bytes == null) continue;
        try {
          await api.upload(file.name, bytes, path: folder);
          await RuntimeEventLog.instance.markUploaded(file.name, bytes.length);
          sent += bytes.length;
          files++;
        } catch (error) {
          RtLog.w('log-upload', '上传 ${file.name} 失败：$error');
        }
      }
      if (sent == 0 && pending.isNotEmpty) {
        throw StateError('日志上传未成功，请检查网络或平台存储是否可用。');
      }
      final at = DateTime.now();
      try {
        await _storage.write(key: _lastAtKey, value: at.toIso8601String());
      } catch (_) {}
      await refreshPending();
      if (ref.mounted) {
        state = state.copyWith(
          running: false,
          lastUploadAt: at,
          lastUploadedBytes: sent,
          lastUploadedFiles: files,
        );
      }
      RtLog.i('log-upload', '已上传 $files 个日志文件，共 $sent 字节 → $folder');
      return sent;
    } catch (error) {
      if (ref.mounted) {
        state = state.copyWith(running: false, error: silent ? null : '$error');
      }
      return sent;
    } finally {
      _inFlight = false;
    }
  }

  /// 上传目标目录，设置页用来给用户交代"传到哪了"。
  String get remoteFolder => '$_remoteRoot/${_deviceId ?? 'unknown'}';
}
