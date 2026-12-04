// Windows 桌面版的本地引擎：下载、校验、解压、定位。
//
// 引擎包由 tooling/windows/build-engine.py 产出（node.exe 24 + dsh 0.2.2-rc.1 +
// 153 个补丁 + dshp-bridge）。包内 manifest.json 写明启动参数、token 行格式与
// 目录布局，这里只按这份清单执行，不把 dsh 的具体版本号写死在代码里。
//
// 安装根目录取 %LOCALAPPDATA%\DeepSeekHarness（没有就用 %APPDATA%），与手机版
// 「应用私有目录 + runtime/<版本>」的布局保持一致：
//   runtime/<runtimeVersion>/   解压后的引擎
//   data/                       DSH_HOME、overlay、日志
//   workspace/                  新会话的 cwd

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:isolate';

import 'package:archive/archive_io.dart';
import 'package:crypto/crypto.dart';

/// 应用内置的引擎包身份。升级引擎时三处一起改：版本、zip 的 sha256、字节数。
class EnginePin {
  const EnginePin({
    required this.runtimeVersion,
    required this.zipSha256,
    required this.zipBytes,
    required this.urls,
  });

  final String runtimeVersion;
  final String zipSha256;
  final int zipBytes;

  /// 按顺序尝试：自己的域名优先（国内直连），GitHub 只作兜底。
  final List<String> urls;
}

const kWindowsEnginePin = EnginePin(
  runtimeVersion: 'win-0.2.2-rc.1-node24.22.1',
  zipSha256: '7e8844c9cfaae33a242f25feaa7e544e46b73b2e55fae66ebae995f223084bab',
  zipBytes: 133808221,
  urls: [
    // 自己的域名优先（国内直连、走 Worker 转发网盘）。
    'https://deepseek-harness-pro.huangfeiyun.cn/download/windows-engine',
    // 同一份 Worker 的 workers.dev 入口：某些网络下自定义域会被安全策略挡（403），
    // 这里绕开域名侧的规则；国内访问 workers.dev 不稳，所以排在自定义域之后。
    'https://harness-pro-sync.2865956237.workers.dev/download/windows-engine',
    // 最后的兜底：公开 releases 仓库（私有仓库的发行资产匿名下载是 404）。
    'https://github.com/huangfeiyun/deepseek-harness-pro-releases/releases/download/'
        'engine-win64-0.2.2-rc.1/engine-win64-0.2.2-rc.1.zip',
  ],
);

/// 包内 manifest.json 的子集：启动所需的一切都在这里。
class EngineManifest {
  const EngineManifest({
    required this.runtimeVersion,
    required this.dshVersion,
    required this.nodeVersion,
    required this.entry,
    required this.node,
    required this.args,
    required this.env,
    required this.overlayTemplate,
    required this.tokenRegex,
  });

  final String runtimeVersion;
  final String dshVersion;
  final String nodeVersion;
  final String entry;
  final String node;
  final List<String> args;
  final Map<String, String> env;
  final String overlayTemplate;
  final String tokenRegex;

  factory EngineManifest.fromJson(Map<String, dynamic> json) {
    final launch = (json['launch'] as Map?)?.cast<String, dynamic>() ?? const {};
    final tokenLine = (json['tokenLine'] as Map?)?.cast<String, dynamic>() ?? const {};
    return EngineManifest(
      runtimeVersion: json['runtimeVersion'] as String? ?? '',
      dshVersion: json['dshVersion'] as String? ?? '',
      nodeVersion: json['nodeVersion'] as String? ?? '',
      entry: json['entry'] as String? ?? 'node_modules/@deepseek-ai/dsh/lib/bin.js',
      node: json['node'] as String? ?? 'node.exe',
      args: [
        for (final a in (launch['args'] as List?) ?? const []) a as String,
      ],
      env: ((launch['env'] as Map?) ?? const {}).map((k, v) => MapEntry(k as String, v as String)),
      overlayTemplate: launch['overlay'] as String? ?? 'dsh-web.patch.yml.tmpl',
      tokenRegex: tokenLine['regex'] as String? ??
          r'^dsh web: (http://127\.0\.0\.1:[0-9]+/)\?token=([A-Za-z0-9_-]+)',
    );
  }

  static EngineManifest? read(String engineDir) {
    try {
      final file = File(DesktopEnginePaths.join(engineDir, 'manifest.json'));
      if (!file.existsSync()) return null;
      return EngineManifest.fromJson(jsonDecode(file.readAsStringSync()) as Map<String, dynamic>);
    } on Object {
      return null;
    }
  }
}

/// 安装根与各子目录。路径用正斜杠：Windows 与 Node 都认，overlay 里也不用转义。
abstract final class DesktopEnginePaths {
  static String get root {
    final local = Platform.environment['LOCALAPPDATA'];
    if (local != null && local.isNotEmpty) return '$local/DeepSeekHarness';
    final roaming = Platform.environment['APPDATA'];
    if (roaming != null && roaming.isNotEmpty) return '$roaming/DeepSeekHarness';
    final home = Platform.environment['USERPROFILE'] ?? Platform.environment['HOME'] ?? '.';
    return '$home/DeepSeekHarness';
  }

  static String get runtimeRoot => '$root/runtime';
  static String get dataDir => '$root/data';
  static String get workspaceDir => '$root/workspace';
  static String get dshHome => '$dataDir/dsh';
  static String get overlayPath => '$dataDir/dsh-web.patch.yml';
  static String get downloadPath => '$root/engine.zip';

  static String engineDir(String runtimeVersion) => '$runtimeRoot/$runtimeVersion';

  static String join(String a, String b) => a.endsWith('/') ? '$a$b' : '$a/$b';

  static Directory dir(String path) => Directory(path);

  static void ensure(String path) => Directory(path).createSync(recursive: true);
}

class EngineInstallException implements Exception {
  const EngineInstallException(this.message);
  final String message;
  @override
  String toString() => message;
}

/// 把引擎包装到本机：断点续传下载 → sha256 → 解压到 staging → 原子换名。
class DesktopEngineInstaller {
  DesktopEngineInstaller({this.pin = kWindowsEnginePin});

  final EnginePin pin;

  String get _target => DesktopEnginePaths.engineDir(pin.runtimeVersion);
  String get _staging => '$_target.staging';

  bool get isInstalled {
    final manifest = EngineManifest.read(_target);
    if (manifest == null) return false;
    return File(DesktopEnginePaths.join(_target, manifest.node)).existsSync();
  }

  EngineManifest get manifest => EngineManifest.read(_target) ?? (throw const EngineInstallException('引擎文件不完整'));

  /// 已装好就直接返回 manifest；否则下载并解压。
  /// [onProgress] 的 total 为 0 表示阶段内进度不可知（解压）。
  Future<EngineManifest> ensureInstalled({
    void Function(String step, int done, int total)? onProgress,
  }) async {
    if (isInstalled) return manifest;

    DesktopEnginePaths.ensure(DesktopEnginePaths.runtimeRoot);
    final zip = File(DesktopEnginePaths.downloadPath);
    if (!zip.existsSync() || await _sha256Of(zip) != pin.zipSha256) {
      await _download(zip, onProgress);
      final got = await _sha256Of(zip);
      if (got != pin.zipSha256) {
        // 包坏了就删掉，下一次从零再来，不要把坏字节留在盘上。
        try {
          zip.deleteSync();
        } on Object {
          // 删不掉也继续报校验失败：留着坏包，下次会重新下载并覆盖。
        }
        throw EngineInstallException('引擎包校验失败（sha256 $got）');
      }
    }

    onProgress?.call('extract', 0, 0);
    final staging = Directory(_staging);
    if (staging.existsSync()) staging.deleteSync(recursive: true);
    staging.createSync(recursive: true);

    await Isolate.run(() => _extractZip(zip.path, staging.path));

    final stagedManifest = EngineManifest.read(staging.path);
    if (stagedManifest == null || !File(DesktopEnginePaths.join(staging.path, stagedManifest.node)).existsSync()) {
      staging.deleteSync(recursive: true);
      throw const EngineInstallException('引擎包内容不完整');
    }

    // 旧版本（同名重装）先删掉再换名；Windows 上目录 rename 不覆盖已存在的目标。
    final target = Directory(_target);
    if (target.existsSync()) target.deleteSync(recursive: true);
    staging.renameSync(_target);

    // 装完就不再需要 128 MB 的压缩包。
    if (zip.existsSync()) zip.deleteSync();
    return manifest;
  }

  /// 断点续传：.part 已有多少字节就从哪里接上。服务端不支持 Range 就整包重来。
  Future<void> _download(File zip, void Function(String step, int done, int total)? onProgress) async {
    final part = File('${zip.path}.part');
    var have = part.existsSync() ? part.lengthSync() : 0;
    if (have > pin.zipBytes) {
      part.deleteSync();
      have = 0;
    }

    final failures = <String>[];
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 30);
    try {
      for (final url in pin.urls) {
        try {
          final request = await client.getUrl(Uri.parse(url));
          request.followRedirects = true;
          if (have > 0) request.headers.set(HttpHeaders.rangeHeader, 'bytes=$have-');
          final response = await request.close();
          if (response.statusCode != HttpStatus.ok && response.statusCode != HttpStatus.partialContent) {
            await response.drain<void>();
            throw EngineInstallException('HTTP ${response.statusCode}');
          }
          if (response.statusCode == HttpStatus.ok && have > 0) have = 0;

          final sink = part.openWrite(mode: have > 0 ? FileMode.append : FileMode.write);
          var done = have;
          try {
            onProgress?.call('download', done, pin.zipBytes);
            await for (final chunk in response) {
              sink.add(chunk);
              done += chunk.length;
              onProgress?.call('download', done, pin.zipBytes);
            }
          } finally {
            await sink.flush();
            await sink.close();
          }

          if (done != pin.zipBytes) throw EngineInstallException('下载不完整（$done / ${pin.zipBytes} 字节）');
          if (zip.existsSync()) zip.deleteSync();
          part.renameSync(zip.path);
          return;
        } on Object catch (e) {
          // 每个源都记下来：只留最后一个会让「自己的域名挂了」看起来像「GitHub 404」。
          failures.add('${Uri.parse(url).host} → ${e is EngineInstallException ? e.message : e}');
        }
      }
    } finally {
      client.close(force: true);
    }
    throw EngineInstallException('引擎下载失败（${failures.join('；')}）');
  }

  static Future<String> _sha256Of(File file) {
    final path = file.path;
    return Isolate.run(() => sha256.convert(File(path).readAsBytesSync()).toString());
  }

  /// 解压优先用系统自带的 bsdtar（Windows 10 1803+ 都有，2.8 万个文件快得多），
  /// 失败再退回纯 Dart。解压本身在 isolate 里跑，不卡界面。
  static Future<void> _extractZip(String zipPath, String outDir) async {
    try {
      final tar = await Process.run('tar.exe', ['-xf', zipPath, '-C', outDir], runInShell: false);
      // bsdtar 解 zip 成功时退出码 0；部分 Windows 版本对扩展属性打警告但仍是 0。
      if (tar.exitCode == 0) return;
    } on Object {
      // 没有 tar.exe：走 Dart。
    }
    // extractFileToDisk 对这个 ZIP64 包会「成功但写出 0 个文件」（实测 10 ms 返回），
    // 所以自己按流解：InputFileStream 只占一个文件句柄，不把 128 MB 全读进内存。
    final input = InputFileStream(zipPath);
    try {
      final archive = ZipDecoder().decodeStream(input);
      extractArchiveToDisk(archive, outDir, throwOnError: true);
    } finally {
      input.close();
    }
  }
}
