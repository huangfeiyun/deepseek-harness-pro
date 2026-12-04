// Windows 上的「引擎宿主」，对应手机版那 8,716 行 Kotlin 的 DshProcess：
// 选端口、写 overlay、起 node.exe、抓 token 行、健康探测、缓冲日志、停止与崩溃上报。
//
// 契约与手机版一致：RuntimeStatus 里 phase/baseUrl/token 一给，上层的会话、工具、
// 技能、文件浏览全部照常工作，Dart 代码一行都不用改。

import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';

import '../runtime_bridge.dart';
import 'desktop_engine_installer.dart';

class DesktopRuntimeHost {
  DesktopRuntimeHost({DesktopEngineInstaller? installer}) : _installer = installer ?? DesktopEngineInstaller();

  final DesktopEngineInstaller _installer;

  final _events = StreamController<RuntimeEvent>.broadcast();
  final _logs = <RuntimeLogEntry>[];
  final _pending = <RuntimeLogEntry>[];

  Process? _process;
  int _seq = 0;
  int _port = 0;

  RuntimePhase _phase = RuntimePhase.notInstalled;
  String? _baseUrl;
  String? _token;
  String? _error;
  String? _nodeVersion;
  String? _dshVersion;
  bool _stopping = false;
  bool _turnRunning = false;
  Completer<void>? _started;
  IOSink? _logSink;

  static const _maxLogs = 2000;
  static const _startTimeout = Duration(seconds: 180);

  Stream<RuntimeEvent> get events => _events.stream;

  DesktopEngineInstaller get installer => _installer;

  bool get isRunning => _phase == RuntimePhase.running && _baseUrl != null && _token != null;

  Future<RuntimeStatus> status() async {
    if (!_installer.isInstalled) {
      // 安装失败的错误要留在界面上，别被一次刷新抹成「未安装」。
      if (_phase != RuntimePhase.installing && _phase != RuntimePhase.error) _phase = RuntimePhase.notInstalled;
    } else if (_phase == RuntimePhase.notInstalled) {
      _phase = RuntimePhase.installed;
    }
    final manifest = _installer.isInstalled ? EngineManifest.read(DesktopEnginePaths.engineDir(_installer.pin.runtimeVersion)) : null;
    if (manifest != null) {
      _dshVersion = manifest.dshVersion;
      _nodeVersion = manifest.nodeVersion;
    }
    return RuntimeStatus.fromMap(_statusMap());
  }

  Map<String, Object?> _statusMap() => {
    'phase': _phase.name,
    'abi': 'win-x64',
    'bundledVersion': _installer.pin.runtimeVersion,
    'installedVersion': _installer.isInstalled ? _installer.pin.runtimeVersion : null,
    'dshVersion': _dshVersion,
    'nodeVersion': _nodeVersion,
    'baseUrl': _baseUrl,
    'token': _token,
    'error': _error,
    'mode': EngineMode.normal.name,
    'safeState': SafeModeState.off.name,
    'strikes': 0,
    'autoSafe': true,
  };

  void _emitStatus() {
    if (_events.isClosed) return;
    _events.add(RuntimeStatusEvent(RuntimeStatus.fromMap(_statusMap())));
  }

  void _emitProgress(String step, int done, int total) {
    if (_events.isClosed) return;
    _events.add(RuntimeProgressEvent(step: step, done: done, total: total));
  }

  // ---------------------------------------------------------------- install

  Future<void> install({bool dropKept = false}) async {
    if (_phase == RuntimePhase.installing) return;
    _phase = RuntimePhase.installing;
    _error = null;
    _emitStatus();
    try {
      DesktopEnginePaths.ensure(DesktopEnginePaths.workspaceDir);
      DesktopEnginePaths.ensure(DesktopEnginePaths.dataDir);
      final manifest = await _installer.ensureInstalled(onProgress: _emitProgress);
      _dshVersion = manifest.dshVersion;
      _nodeVersion = manifest.nodeVersion;
      _phase = RuntimePhase.installed;
      _emitStatus();
    } on Object catch (e) {
      _phase = RuntimePhase.error;
      _error = '安装失败：${_message(e)}';
      _log('stderr', _error!);
      _emitStatus();
      rethrow;
    }
  }

  // ---------------------------------------------------------------- start

  Future<void> start({
    Map<String, String> env = const {},
    bool phoneStorage = false,
    EngineMode? mode,
    bool visualReplies = true,
  }) async {
    if (_phase == RuntimePhase.starting || _phase == RuntimePhase.running) return;
    if (!_installer.isInstalled) {
      _phase = RuntimePhase.notInstalled;
      _emitStatus();
      throw PlatformException(code: 'runtime_not_installed', message: '引擎还没有安装');
    }

    _phase = RuntimePhase.starting;
    _error = null;
    _token = null;
    _baseUrl = null;
    _stopping = false;
    _emitStatus();

    try {
      final manifest = _installer.manifest;
      final engineDir = DesktopEnginePaths.engineDir(_installer.pin.runtimeVersion);
      DesktopEnginePaths.ensure(DesktopEnginePaths.workspaceDir);
      DesktopEnginePaths.ensure(DesktopEnginePaths.dataDir);
      DesktopEnginePaths.ensure(DesktopEnginePaths.dshHome);

      _port = await _freePort();
      final overlay = _writeOverlay(engineDir, manifest);
      // manifest 里的 args 是 `web --patch …`，对应手机版的 `dsh` 启动器；
      // 这里没有 shim，必须自己把入口脚本放到 node 的第一个参数。
      final entry = DesktopEnginePaths.join(engineDir, manifest.entry);
      final args = [
        entry,
        for (final a in manifest.args)
          a.replaceAll('{OVERLAY}', overlay).replaceAll('{PORT}', '$_port').replaceAll('{ENGINE_DIR}', engineDir),
      ];
      final environment = <String, String>{
        for (final entry in manifest.env.entries)
          entry.key: entry.value
              .replaceAll('{DATA_DIR}', DesktopEnginePaths.dataDir)
              .replaceAll('{ENGINE_DIR}', engineDir)
              .replaceAll('{PORT}', '$_port'),
        ...env,
      };

      final node = _nodeFor(engineDir, manifest);
      // GUI 进程直接起 node.exe 会多出一个黑色控制台窗口；优先用随包的
      // dsh-engine.exe（GUI 子系统 + CREATE_NO_WINDOW）转一手，日志照旧走管道。
      final launcher = DesktopEnginePaths.join(engineDir, 'dsh-engine.exe');
      await _ensureLauncher(launcher);
      var viaLauncher = Platform.isWindows && File(launcher).existsSync();
      if (viaLauncher && !await _launcherWorks(launcher, node)) {
        // 启动器本身有问题（被杀软拦截、架构不符…）时宁可看到控制台窗口，也要能启动。
        _log('stderr', '启动器不可用，改为直接启动 node.exe');
        viaLauncher = false;
      }
      final executable = viaLauncher ? launcher : node;
      final launchArgs = viaLauncher ? [node, ...args] : args;
      _log('stdout', '启动引擎：$executable ${launchArgs.join(' ')}');
      final process = await Process.start(
        executable,
        launchArgs,
        workingDirectory: DesktopEnginePaths.workspaceDir,
        environment: environment,
        includeParentEnvironment: true,
        runInShell: false,
      );
      _process = process;

      final tokenFuture = Completer<void>();
      _started = tokenFuture;
      final tokenPattern = RegExp(manifest.tokenRegex, multiLine: true);
      void pump(String stream, String chunk) {
        for (final line in const LineSplitter().convert(chunk)) {
          if (!tokenFuture.isCompleted) {
            final match = tokenPattern.firstMatch(line);
            if (match != null) {
              // 先记住 token，再写日志：日志里的 token 一律打码。
              _baseUrl = match.group(1);
              _token = match.group(2);
              tokenFuture.complete();
            }
          }
          _log(stream, _maskToken(line));
        }
      }

      process.stdout.transform(utf8.decoder).listen((chunk) => pump('stdout', chunk));
      process.stderr.transform(utf8.decoder).listen((chunk) => pump('stderr', chunk));
      unawaited(process.exitCode.then(_onExit));

      try {
        await tokenFuture.future.timeout(_startTimeout);
      } on TimeoutException {
        _failStart('引擎启动超时（${_startTimeout.inSeconds} 秒内没有输出 token）');
        return;
      }

      if (!await _awaitHealthy(_baseUrl!)) {
        _failStart('引擎没有响应健康检查');
        return;
      }
      _phase = RuntimePhase.running;
      _started = null;
      _emitStatus();
      _log('stdout', '引擎已就绪：$_baseUrl');
    } on PlatformException {
      rethrow;
    } on Object catch (e) {
      _failStart('启动失败：${_message(e)}');
    }
  }

  /// Windows 用包里自带的 node.exe；其他平台（本地联调/CI）用 DSH_NODE 或 PATH 里的 node：
  /// 同一份 JS 树在 Linux 上也能起，方便在没有 Windows 机器时验证安装与启动链路。
  String _nodeFor(String engineDir, EngineManifest manifest) {
    if (Platform.isWindows) return DesktopEnginePaths.join(engineDir, manifest.node);
    final override = Platform.environment['DSH_NODE'];
    if (override != null && override.isNotEmpty) return override;
    return 'node';
  }

  /// 用 `launcher node --version` 做一次自检：能拿到版本号才敢把真正的引擎交给它。
  Future<bool> _launcherWorks(String launcher, String node) async {
    try {
      final probe = await Process.run(launcher, [node, '--version'], runInShell: false)
          .timeout(const Duration(seconds: 8));
      return probe.exitCode == 0 && (probe.stdout as String).trim().startsWith('v');
    } on Object {
      return false;
    }
  }

  /// 启动器随 App 资源分发（16 KB），装引擎时不在 zip 里，第一次启动补进去。
  Future<void> _ensureLauncher(String path) async {
    if (!Platform.isWindows) return;
    try {
      final data = await rootBundle.load('assets/engine/desktop/dsh-engine.exe');
      final bytes = data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes);
      final file = File(path);
      if (!file.existsSync() || file.lengthSync() != bytes.length) {
        file.writeAsBytesSync(bytes, flush: true);
      }
    } on Object {
      // 资源缺失就退回直接起 node：功能不受影响，只是会看到控制台窗口。
    }
  }

  String _writeOverlay(String engineDir, EngineManifest manifest) {
    final template = File(DesktopEnginePaths.join(engineDir, manifest.overlayTemplate));
    final text = template.existsSync()
        ? template.readAsStringSync()
        : '# generated: engine package has no overlay template\n';
    final overlay = text
        .replaceAll('{ENGINE_DIR}', engineDir)
        .replaceAll('{DATA_DIR}', DesktopEnginePaths.dataDir)
        .replaceAll('{PORT}', '$_port');
    File(DesktopEnginePaths.overlayPath).writeAsStringSync(overlay);
    return DesktopEnginePaths.overlayPath;
  }

  Future<int> _freePort() async {
    final socket = await ServerSocket.bind(InternetAddress.loopbackIPv4, 0);
    final port = socket.port;
    await socket.close();
    return port;
  }

  /// 手机版要求「没有 cookie 的 GET / 是 401」；这里只确认它真的在监听并鉴权，
  /// 拿到任何一个 HTTP 响应（401/200/303）都算起来了。
  Future<bool> _awaitHealthy(String baseUrl) async {
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 3);
    try {
      for (var i = 0; i < 40; i++) {
        try {
          final request = await client.getUrl(Uri.parse(baseUrl));
          request.followRedirects = false;
          final response = await request.close();
          await response.drain<void>();
          if (response.statusCode == 401 || response.statusCode == 200 || response.statusCode == 303) return true;
        } on Object {
          // 还没监听：继续等。
        }
        await Future<void>.delayed(const Duration(milliseconds: 250));
      }
    } finally {
      client.close(force: true);
    }
    return false;
  }

  void _failStart(String reason) {
    _started = null;
    _error = reason;
    _phase = RuntimePhase.error;
    _baseUrl = null;
    _token = null;
    _log('stderr', reason);
    unawaited(_kill(silent: true));
    _emitStatus();
  }

  // ---------------------------------------------------------------- stop

  Future<void> stop() async {
    if (_process == null) {
      _phase = _installer.isInstalled ? RuntimePhase.installed : RuntimePhase.notInstalled;
      _baseUrl = null;
      _token = null;
      _emitStatus();
      return;
    }
    _phase = RuntimePhase.stopping;
    _emitStatus();
    _stopping = true;
    await _kill(silent: false);
    _phase = _installer.isInstalled ? RuntimePhase.installed : RuntimePhase.notInstalled;
    _baseUrl = null;
    _token = null;
    _emitStatus();
  }

  Future<void> _kill({required bool silent}) async {
    final process = _process;
    _process = null;
    if (process != null) {
      // Windows 上起的是 dsh-engine.exe → node.exe 两级进程，只 kill 父进程会把 node
      // 留成孤儿（下次启动又占一个新端口）。直接 taskkill /T 结束整棵树。
      if (Platform.isWindows) {
        try {
          await Process.run('taskkill', ['/PID', '${process.pid}', '/T', '/F'], runInShell: false);
        } on Object {
          // taskkill 不可用：退回单进程 kill。
          process.kill();
        }
        try {
          await process.exitCode.timeout(const Duration(seconds: 5));
        } on Object {
          // 已经退出或系统拒绝：状态照旧走「已停止」。
        }
      } else {
        try {
          process.kill();
          await process.exitCode.timeout(const Duration(seconds: 5));
        } on Object {
          try {
            process.kill(ProcessSignal.sigkill);
          } on Object {
            // 强杀也失败：进程可能已经退出，或系统拒绝。
          }
        }
      }
    }
    if (!silent) _baseUrl = null;
  }

  void _onExit(int code) {
    _process = null;
    final waiter = _started;
    if (_phase == RuntimePhase.starting && waiter != null && !waiter.isCompleted) {
      waiter.completeError(StateError('引擎在就绪前退出（退出码 $code）'));
    }
    if (_stopping) return;
    if (_phase != RuntimePhase.running && _phase != RuntimePhase.starting) return;
    _error = '引擎异常退出（退出码 $code）';
    _log('stderr', _error!);
    _phase = RuntimePhase.error;
    _baseUrl = null;
    _token = null;
    _emitStatus();
  }

  // ---------------------------------------------------------------- logs

  late final Timer _logTimer = Timer.periodic(const Duration(milliseconds: 400), (_) => _flushLogs());

  void _log(String stream, String line) {
    final entry = RuntimeLogEntry(++_seq, line, stream);
    _logs.add(entry);
    if (_logs.length > _maxLogs) _logs.removeRange(0, _logs.length - _maxLogs);
    _pending.add(entry);
    _writeLogFile(stream, line);
    if (!_logTimer.isActive) _flushLogs();
  }

  /// 同时落一份到磁盘：出问题时用户能把日志发过来，CI 上也能当失败产物。
  void _writeLogFile(String stream, String line) {
    try {
      final dir = Directory('${DesktopEnginePaths.dataDir}/logs');
      dir.createSync(recursive: true);
      final file = File('${dir.path}/engine.log');
      if (file.existsSync() && file.lengthSync() > 5 * 1024 * 1024) {
        _logSink?.close();
        _logSink = null;
        file.renameSync('${dir.path}/engine.log.1');
      }
      _logSink ??= file.openWrite(mode: FileMode.append);
      final stamp = DateTime.now().toIso8601String();
      _logSink!.writeln('$stamp [$stream] $line');
    } on Object {
      // 写不了日志不影响引擎本身。
    }
  }

  void _flushLogs() {
    if (_pending.isEmpty || _events.isClosed) return;
    final batch = List<RuntimeLogEntry>.of(_pending);
    _pending.clear();
    _events.add(RuntimeLogsEvent(batch));
  }

  List<String> logs({int lines = 500}) {
    final tail = _logs.length <= lines ? _logs : _logs.sublist(_logs.length - lines);
    return [for (final e in tail) e.line];
  }

  RuntimeLogSnapshot logSnapshot({int lines = 300}) {
    final tail = _logs.length <= lines ? _logs : _logs.sublist(_logs.length - lines);
    return RuntimeLogSnapshot(List<RuntimeLogEntry>.of(tail), _seq);
  }

  // ---------------------------------------------------------------- misc

  void setTurnRunning(bool running) {
    _turnRunning = running;
  }

  bool get turnRunning => _turnRunning;

  /// [keep] 用手机版的 wire 名：`uiAndSkills` 保留 ui.json 与 skills，
  /// `pluginsAndSettings` 保留 cordis.patch.yml、.env 与插件目录。
  Future<void> reset({bool reinstall = false, List<String> keep = const []}) async {
    await stop();

    final preserve = <String>[
      if (keep.contains('uiAndSkills')) ...['dsh/dshp', 'dsh/skills'],
      if (keep.contains('pluginsAndSettings')) ...['dsh/cordis.patch.yml', 'dsh/.env', 'dsh/plugins', 'dsh/node_modules'],
    ];
    final stash = Directory('${DesktopEnginePaths.dataDir}.keep');
    if (stash.existsSync()) stash.deleteSync(recursive: true);
    for (final rel in preserve) {
      final src = FileSystemEntity.typeSync('${DesktopEnginePaths.dataDir}/$rel');
      if (src == FileSystemEntityType.notFound) continue;
      final dst = '${stash.path}/$rel';
      Directory(File(dst).parent.path).createSync(recursive: true);
      if (src == FileSystemEntityType.directory) {
        _copyTree(Directory('${DesktopEnginePaths.dataDir}/$rel'), Directory(dst));
      } else {
        File('${DesktopEnginePaths.dataDir}/$rel').copySync(dst);
      }
    }

    final engine = Directory(DesktopEnginePaths.engineDir(_installer.pin.runtimeVersion));
    if (engine.existsSync()) engine.deleteSync(recursive: true);
    final data = Directory(DesktopEnginePaths.dataDir);
    if (data.existsSync()) data.deleteSync(recursive: true);
    if (stash.existsSync()) {
      final entries = stash.listSync();
      for (final entry in entries) {
        final name = entry.path.split(RegExp(r'[\\/]')).last;
        final target = Directory('${DesktopEnginePaths.dataDir}/$name');
        target.createSync(recursive: true);
        if (entry is Directory) _copyTree(entry, target);
      }
      stash.deleteSync(recursive: true);
    }

    _phase = RuntimePhase.notInstalled;
    _error = null;
    _emitStatus();
    if (reinstall) await install();
  }

  static void _copyTree(Directory from, Directory to) {
    to.createSync(recursive: true);
    for (final entity in from.listSync(recursive: true)) {
      final rel = entity.path.substring(from.path.length + 1);
      final dst = '${to.path}/$rel';
      if (entity is Directory) {
        Directory(dst).createSync(recursive: true);
      } else if (entity is File) {
        File(dst).parent.createSync(recursive: true);
        entity.copySync(dst);
      }
    }
  }

  Future<void> dispose() async {
    _logTimer.cancel();
    await _kill(silent: true);
    try {
      await _logSink?.flush();
      await _logSink?.close();
    } on Object {
      // 已经关掉了。
    }
    _logSink = null;
    await _events.close();
  }

  String _maskToken(String line) {
    final token = _token;
    if (token == null || token.isEmpty) return line;
    return line.replaceAll(token, '***');
  }

  String _message(Object e) => switch (e) {
    EngineInstallException(:final message) => message,
    PlatformException(:final message) => message ?? e.code,
    _ => e.toString(),
  };
}
