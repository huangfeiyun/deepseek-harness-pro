@TestOn('windows')
library;

// 真机链路测试（只在 Windows runner 上跑，默认跳过）：
// 下载 128 MB 引擎包 → sha256 → 解压 → 起 node → 抓 token → 健康检查 → 停止。
// 这是 M2 的验收：跑通它，Windows 版就真的能对话了。
//
// 手动运行：flutter test test/runtime/desktop_engine_e2e_test.dart
// 需要 DSH_ENGINE_E2E=1（见 .github/workflows/windows-engine-e2e.yml）。

import 'dart:io';

import 'package:deepseek_harness/runtime/desktop/desktop_runtime_host.dart';
import 'package:deepseek_harness/runtime/runtime_bridge.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  // 不要初始化 TestWidgetsFlutterBinding：它会把所有 HttpClient 换成返回 400 的桩，
  // 引擎下载就永远失败。这个用例只跑真实 IO，不需要 widget 绑定（rootBundle 取不到
  // 启动器时会自动退回直接起 node，CI 里看不到控制台窗口）。
  final enabled = Platform.environment['DSH_ENGINE_E2E'] == '1';

  test('installs, starts, serves and stops the real engine', () async {
    if (!enabled) {
      markTestSkipped('DSH_ENGINE_E2E != 1');
      return;
    }

    final host = DesktopRuntimeHost();
    final phases = <RuntimePhase>[];
    final sub = host.events.listen((event) {
      if (event is RuntimeStatusEvent) phases.add(event.status.phase);
    });
    addTearDown(() async {
      await sub.cancel();
      await host.dispose();
    });

    await host.install();
    expect((await host.status()).phase, RuntimePhase.installed);

    try {
      await host.start();
    } on Object catch (e) {
      // ignore: avoid_print
      print('启动抛出异常：$e\n--- 引擎日志 ---\n${host.logs(lines: 200).join('\n')}');
      rethrow;
    }
    final running = await host.status();
    if (running.phase != RuntimePhase.running) {
      // ignore: avoid_print
      print('启动未进入 running：${running.phase} / ${running.error}\n'
          '--- 引擎日志 ---\n${host.logs(lines: 200).join('\n')}');
    }
    expect(running.phase, RuntimePhase.running, reason: '启动后应为 running：${running.error}');
    expect(running.baseUrl, isNotNull);
    expect(running.token, isNotNull);
    expect(phases, contains(RuntimePhase.starting));
    expect(phases, contains(RuntimePhase.running));

    // 未带 cookie 的首页必须是 401（引擎真的在鉴权，而不是随便一个端口）。
    final client = HttpClient();
    try {
      final response = await (await client.getUrl(Uri.parse(running.baseUrl!))).close();
      await response.drain<void>();
      expect(response.statusCode, 401);
    } finally {
      client.close(force: true);
    }

    await host.stop();
    expect((await host.status()).phase, RuntimePhase.installed);
  }, timeout: const Timeout(Duration(minutes: 12)));
}
