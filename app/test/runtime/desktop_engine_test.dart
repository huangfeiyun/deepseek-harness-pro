// Windows 引擎包清单与 token 行的解析：这两个格式由 tooling/windows/build-engine.py
// 产出，一旦改动这里先坏，就不用到 Windows 上才发现起不来。

import 'package:deepseek_harness/runtime/desktop/desktop_engine_installer.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('manifest keeps the launch contract', () {
    final manifest = EngineManifest.fromJson({
      'runtimeVersion': 'win-0.2.2-rc.1-node24.22.1',
      'dshVersion': '0.2.2-rc.1',
      'nodeVersion': '24.22.1',
      'entry': 'node_modules/@deepseek-ai/dsh/lib/bin.js',
      'node': 'node.exe',
      'launch': {
        'args': ['web', '--patch', '{OVERLAY}', '--host', '127.0.0.1', '--port', '{PORT}', '--no-open'],
        'env': {'DSH_HOME': '{DATA_DIR}/dsh', 'NODE_OPTIONS': '--dns-result-order=ipv4first'},
        'overlay': 'dsh-web.patch.yml.tmpl',
      },
      'tokenLine': {
        'stream': 'stdout',
        'regex': r'^dsh web: (http://127\.0\.0\.1:[0-9]+/)\?token=([A-Za-z0-9_-]+)',
      },
    });

    expect(manifest.node, 'node.exe');
    expect(manifest.args, contains('{PORT}'));
    expect(manifest.env['DSH_HOME'], '{DATA_DIR}/dsh');
    expect(manifest.overlayTemplate, 'dsh-web.patch.yml.tmpl');
  });

  test('token line yields baseUrl and token', () {
    final manifest = EngineManifest.fromJson({
      'launch': const <String, Object?>{},
      'tokenLine': {
        'regex': r'^dsh web: (http://127\.0\.0\.1:[0-9]+/)\?token=([A-Za-z0-9_-]+)',
      },
    });
    final match = RegExp(manifest.tokenRegex, multiLine: true).firstMatch(
      'dsh web: http://127.0.0.1:3080/?token=Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MGFiY2RlZmdoaWo',
    );
    expect(match?.group(1), 'http://127.0.0.1:3080/');
    expect(match?.group(2), 'Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MGFiY2RlZmdoaWo');
  });

  test('paths stay on one separator style', () {
    expect(DesktopEnginePaths.join('C:/a', 'b'), 'C:/a/b');
    expect(DesktopEnginePaths.join('C:/a/', 'b'), 'C:/a/b');
  });
}
