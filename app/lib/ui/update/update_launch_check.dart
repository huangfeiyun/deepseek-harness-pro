import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../state/chat_backup_state.dart' show chatBackupControllerProvider;
import '../../state/notify_state.dart' show launchNoticeShownProvider;
import '../../state/platform_ai_state.dart' show platformAiProvider;
import '../../state/platform_state.dart'
    show PlatformMeta, platformMetaProvider, seenAnnouncementProvider;
import '../../state/sync_state.dart' show syncControllerProvider;
import '../../state/update_state.dart';
import 'announcement_dialog.dart';
import 'update_sheet.dart';

/// Mounted once in the home shell; draws nothing.
///
/// A few seconds after launch (the engine starts first) it runs the daily
/// automatic check and offers the sheet when there's a version the person
/// hasn't skipped. It also tells the controller when the app comes back to
/// the front, which continues an install waiting on the "install unknown
/// apps" permission.
class UpdateLaunchCheck extends ConsumerStatefulWidget {
  const UpdateLaunchCheck({super.key, this.delay = const Duration(seconds: 6)});

  final Duration delay;

  @override
  ConsumerState<UpdateLaunchCheck> createState() => _UpdateLaunchCheckState();
}

class _UpdateLaunchCheckState extends ConsumerState<UpdateLaunchCheck> {
  Timer? _timer;
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    _timer = Timer(widget.delay, () => unawaited(_run()));
    _lifecycle = AppLifecycleListener(onResume: () => unawaited(ref.read(appUpdateProvider.notifier).onAppResumed()));
  }

  @override
  void dispose() {
    _timer?.cancel();
    _lifecycle.dispose();
    super.dispose();
  }

  Future<void> _run() async {
    if (!mounted) return;

    // 每次启动都触发一次「全部」：账号配置与 API Key 同步 + 全部聊天记录备份
    // + 拉取平台 AI 线路配置。没有登录账号时会安全返回，静默执行、不打扰。
    unawaited(_backupAllOnLaunch());
    unawaited(_refreshPlatformAi());

    // 拉取平台信息（公告 / 平台最新信息），公告优先弹出；看完再检查更新，
    // 避免两个弹窗叠在一起。任何一步失败都静默跳过。
    final meta = await ref.read(platformMetaProvider.future);
    if (!mounted) return;
    final offerAnnouncement = await _maybeShowAnnouncement(meta);

    // 每次启动强制检查最新版本（绕过「每天一次」的节流），有新版本则提示。
    final offer = await ref.read(appUpdateProvider.notifier).autoCheckIfDue(force: true);
    if (!offer || !mounted) return;
    // Don't cover a page or sheet the person is in, or interrupt typing (raw
    // view insets: a Scaffold on the way may have consumed the keyboard's).
    // The mark in 设置 → 关于 stays either way.
    if (offerAnnouncement || ModalRoute.of(context)?.isCurrent == false || View.of(context).viewInsets.bottom > 0) {
      return;
    }
    ref.read(launchNoticeShownProvider.notifier).set(true);
    await showUpdateSheet(context);
  }

  /// 拉取平台 AI 线路配置（Auto 模式下 App 依次尝试全部线路）。
  Future<void> _refreshPlatformAi() async {
    try {
      await ref.read(platformAiProvider.notifier).refresh();
    } catch (_) {
    }
  }

  /// 若后台配置了公告且此刻应弹出，则弹窗并返回 true；否则 false。
  Future<bool> _maybeShowAnnouncement(PlatformMeta? meta) async {
    final ann = meta?.announcement;
    if (ann == null) return false;
    if (!ref.read(seenAnnouncementProvider.notifier).shouldShow(ann)) return false;
    if (!mounted) return false;
    if (ModalRoute.of(context)?.isCurrent == false || View.of(context).viewInsets.bottom > 0) return false;
    ref.read(launchNoticeShownProvider.notifier).set(true);
    await showAnnouncementDialog(context, ann);
    return true;
  }

  /// One full backup pass at launch: account settings (including API keys)
  /// and every chat session. Independent, so one failing does not block the
  /// other; both are silent when there is no signed-in account.
  Future<void> _backupAllOnLaunch() async {
    try {
      await ref.read(syncControllerProvider.notifier).pushNow(silent: true);
    } catch (_) {
    }
    try {
      await ref.read(chatBackupControllerProvider.notifier).backupAllChats(silent: true);
    } catch (_) {
    }
  }

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}
