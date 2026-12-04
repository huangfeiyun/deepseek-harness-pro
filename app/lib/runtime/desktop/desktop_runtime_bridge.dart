// RuntimeBridge 的 Windows 实现：把同名的「原生方法」接到 Dart 自己的引擎宿主上。
//
// 上层（runtime_state、engine_screen、connection_state…）只认识 RuntimeBridge，
// 因此这里保持方法签名与手机版一致；Android 专属能力（电池白名单、厂商自启动、
// 扫码、存储授权…）在桌面端返回「不支持」，界面本来就会按 null / 空列表降级。

import 'dart:async';

import '../runtime_bridge.dart';
import 'desktop_engine_installer.dart';
import 'desktop_runtime_host.dart';

class DesktopRuntimeBridge extends RuntimeBridge {
  DesktopRuntimeBridge({DesktopRuntimeHost? host}) : _host = host ?? DesktopRuntimeHost();

  final DesktopRuntimeHost _host;

  @override
  Stream<RuntimeEvent> get events => _host.events;

  @override
  Future<RuntimeStatus> status() => _host.status();

  @override
  Future<void> install({bool dropKept = false}) => _host.install(dropKept: dropKept);

  @override
  Future<void> start({
    Map<String, String> env = const {},
    bool phoneStorage = false,
    EngineMode? mode,
    bool visualReplies = true,
  }) => _host.start(env: env, phoneStorage: phoneStorage, mode: mode, visualReplies: visualReplies);

  @override
  Future<void> stop() => _host.stop();

  @override
  Future<void> reset({ResetKeep keep = const ResetKeep()}) => _host.reset(keep: keep.wire);

  @override
  Future<void> resetAndReinstall({ResetKeep keep = const ResetKeep()}) => _host.reset(keep: keep.wire, reinstall: true);

  @override
  Future<List<String>> logs({int lines = 500}) async => _host.logs(lines: lines);

  @override
  Future<RuntimeLogSnapshot> logSnapshot({int lines = 300}) async => _host.logSnapshot(lines: lines);

  @override
  Future<List<String>> failureLog() async => _host.logs(lines: 200);

  @override
  Future<LastKnownGood> lastKnownGood() async => const LastKnownGood.none();

  @override
  Future<LastKnownGood> restoreLastKnownGood() async => const LastKnownGood.none();

  @override
  Future<List<SafeHazard>> safePreflight() async => const [];

  @override
  Future<List<String>> moveAside(List<String> paths) async => const [];

  @override
  Future<void> clearFailure() async {}

  @override
  Future<void> setAutoSafe(bool enabled) async {}

  @override
  Future<void> setWorkspaceRecovery(bool enabled) async {}

  @override
  Future<void> setDirectEngine(bool enabled) async {}

  @override
  Future<void> setTawcEngine(bool enabled) async {}

  @override
  Future<StorageAccess> storageStatus() async =>
      StorageAccess(granted: true, permission: true, legacy: true, guestPath: DesktopEnginePaths.workspaceDir);

  @override
  Future<StorageAccess> requestStorage() async => storageStatus();

  @override
  Future<bool> openAllFilesAccess() async => false;

  @override
  Future<bool?> batteryExempt() async => null;

  @override
  Future<bool?> requestBatteryExempt() async => null;

  @override
  Future<BackgroundSettingsInfo?> backgroundSettings() async => null;

  @override
  Future<String?> openBackgroundSettings() async => null;

  @override
  Future<String?> openVendorSettings(String vendorSwitch) async => null;

  @override
  Future<bool?> networkMetered() async => false;

  @override
  Future<String?> reminderAccess() async => 'unsupported';

  @override
  Future<void> reopenApp() async {}

  @override
  Future<void> setTurnRunning(bool running) async => _host.setTurnRunning(running);

  /// 桌面上没有 rootfs 可写：技能安装返回「不支持」，界面按未安装显示。
  @override
  Future<ManagedSkillInstallResponse> installManagedSkill({
    required String requestId,
    required String expectedRoot,
    required String expectedToken,
    required int? expectedGeneration,
    required String name,
    required Map<String, String> files,
  }) async => const ManagedSkillInstallResponse(result: 'unsupported', current: false, reason: 'desktop');

  @override
  Future<void> cancelManagedSkill(String requestId) async {}
}
