// 账号与同步: a platform account on harness-pro-sync-worker, used to keep this
// phone's provider profiles and API keys across resets and new phones.
// Signing in uploads what is here; 从云端恢复 writes the cloud copy back into
// the connected engine.

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../l10n/l10n.dart';
import '../../state/platform_ai_state.dart' show platformAiProvider;
import '../../state/sync_state.dart';
import '../providers/provider_widgets.dart' show FormFieldBlock, FormFieldGroup;
import '../shell/page_frame.dart';
import '../theme/app_icons.dart';
import 'settings_widgets.dart';
import 'platform_ai_page.dart' show PlatformAiPage;
import 'redeem_page.dart' show RedeemPage;
import 'storage_page.dart' show StoragePage;

class SyncPage extends ConsumerStatefulWidget {
  const SyncPage({super.key});

  @override
  ConsumerState<SyncPage> createState() => _SyncPageState();
}

class _SyncPageState extends ConsumerState<SyncPage> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _server = TextEditingController();
  bool _obscure = true;
  bool _serverFilled = false;
  String? _aiRefreshAccount;

  // 自动备份间隔选项（小时）：恒开启，无关闭选项；默认 1 天。
  static const _intervals = <(double, String)>[
    (1, '1 小时'),
    (2, '2 小时'),
    (5, '5 小时'),
    (12, '12 小时'),
    (24, '1 天'),
    (48, '2 天'),
    (168, '1 周'),
    (336, '2 周'),
    (720, '1 月'),
  ];

  Future<void> _backupNow() async {
    // 配置/设置/密钥同步到云端；聊天对话由网络存储页的「备份全部对话」上传。
    await ref.read(syncControllerProvider.notifier).pushNow();
  }

  String _intervalLabel(double hours) {
    for (final (h, label) in _intervals) {
      if (h == hours) return label;
    }
    return '每 $hours 小时';
  }

  Future<void> _pickInterval() async {
    final current = ref.read(syncControllerProvider).backupIntervalHours;
    final picked = await showDialog<double>(
      context: context,
      builder: (_) => SimpleDialog(
        title: const Text('自动备份间隔'),
        children: [
          for (final (h, label) in _intervals)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(context, h),
              child: Row(children: [
                Text(label),
                if (h == current) const Padding(padding: EdgeInsets.only(left: 8), child: Icon(Icons.check, size: 16)),
              ]),
            ),
        ],
      ),
    );
    if (picked != null) await ref.read(syncControllerProvider.notifier).setBackupInterval(picked);
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _server.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final state = ref.watch(syncControllerProvider);
    final controller = ref.read(syncControllerProvider.notifier);
    final ai = ref.watch(platformAiProvider);
    final aiController = ref.read(platformAiProvider.notifier);
    if (state.loaded && _aiRefreshAccount != state.account?.email) {
      _aiRefreshAccount = state.account?.email;
      if (state.account != null) unawaited(aiController.refresh());
    }
    if (state.loaded && !_serverFilled) {
      _server.text = state.baseUrl;
      _serverFilled = true;
    }
    final busy = state.busy;
    final account = state.account;

    Future<void> signIn({required bool create}) async {
      await controller.signIn(_email.text, _password.text, create: create);
      if (!mounted) return;
      _password.clear();
    }

    return AppPage.list(
      title: l10n.hubSync,
      children: [
        if (busy) const Padding(padding: EdgeInsets.only(bottom: 8), child: LinearProgressIndicator()),
        if (state.error case final error?)
          _Message(text: error, color: colors.error),
        if (state.notice case final notice?) _Message(text: notice, color: colors.onSurfaceVariant),
        if (account == null)
          SettingsSection(
            title: l10n.syncSectionAccount,
            footer: Text(l10n.syncAccountHelper),
            children: [
              FormFieldGroup(
                children: [
                  FormFieldBlock(
                    label: l10n.syncEmail,
                    child: TextField(
                      key: const ValueKey('sync-email'),
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      autocorrect: false,
                      enableSuggestions: false,
                      textInputAction: TextInputAction.next,
                      decoration: InputDecoration(hintText: l10n.syncEmailHint),
                    ),
                  ),
                  FormFieldBlock(
                    label: l10n.syncPassword,
                    helper: l10n.syncPasswordHint,
                    child: TextField(
                      key: const ValueKey('sync-password'),
                      controller: _password,
                      obscureText: _obscure,
                      obscuringCharacter: '•',
                      autocorrect: false,
                      enableSuggestions: false,
                      enableIMEPersonalizedLearning: false,
                      textInputAction: TextInputAction.done,
                      onSubmitted: busy ? null : (_) => unawaited(signIn(create: false)),
                      decoration: InputDecoration(
                        hintText: l10n.syncPasswordHint,
                        suffixIcon: IconButton(
                          tooltip: _obscure ? l10n.engineFieldShow : l10n.commonHide,
                          icon: Icon(_obscure ? AppIcons.showSecret : AppIcons.hideSecret, size: 20),
                          onPressed: () => setState(() => _obscure = !_obscure),
                        ),
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.only(bottom: 16),
                    child: Row(
                      children: [
                        FilledButton(
                          key: const ValueKey('sync-sign-in'),
                          onPressed: busy ? null : () => unawaited(signIn(create: false)),
                          child: Text(l10n.syncSignIn),
                        ),
                        const SizedBox(width: 12),
                        OutlinedButton(
                          key: const ValueKey('sync-register'),
                          onPressed: busy ? null : () => unawaited(signIn(create: true)),
                          child: Text(l10n.syncRegister),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ],
          )
        else
          SettingsSection(
            title: l10n.syncSectionAccount,
            children: [
              SettingsTile(
                icon: AppIcons.account,
                title: account.email,
                subtitle:
                    '${l10n.syncLastSync}: '
                    '${state.lastSyncAt == null ? l10n.syncNever : _formatTime(state.lastSyncAt!)}',
              ),
              SettingsTile(
                icon: AppIcons.askAi,
                title: '平台内置 AI',
                subtitle: ai.error ??
                    (!ai.enabled
                        ? '通用中转站 · 点击查看模型与额度'
                        : '${ai.models.length} 个模型 · 剩余额度 ${ai.credits}'),
                onTap: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(builder: (_) => const PlatformAiPage())),
              ),
              SettingsTile(
                icon: AppIcons.cloud,
                title: '网络存储',
                subtitle: '云端空间 · 用户与 AI 均可操作文件',
                onTap: busy ? null : () => Navigator.of(context).push(
                    MaterialPageRoute<void>(builder: (_) => const StoragePage())),
              ),
              SettingsTile(
                icon: Icons.confirmation_number_outlined,
                title: '卡密兑换',
                subtitle: '有兑换码就在这里换额度、会员或存储空间',
                onTap: busy ? null : () => Navigator.of(context).push(
                    MaterialPageRoute<void>(builder: (_) => const RedeemPage())),
              ),
              SettingsTile(
                icon: AppIcons.fetchModels,
                title: '立即备份',
                subtitle: '把本地配置、设置与密钥上传到云端平台',
                onTap: busy ? null : () => unawaited(_backupNow()),
              ),
              SettingsTile(
                icon: AppIcons.cloud,
                title: '恢复备份',
                subtitle: '从云端平台拉取并恢复本地设置与密钥',
                onTap: busy ? null : () => unawaited(controller.restoreNow()),
              ),
              SettingsTile(
                icon: AppIcons.settings,
                title: '自动备份间隔',
                subtitle: _intervalLabel(state.backupIntervalHours),
                onTap: busy ? null : () => unawaited(_pickInterval()),
              ),
              SettingsTile(
                icon: AppIcons.close,
                title: l10n.syncSignOut,
                onTap: busy ? null : () => unawaited(controller.signOut()),
              ),
              SettingsTile(
                icon: AppIcons.delete,
                title: l10n.syncDeleteRemote,
                danger: true,
                onTap: busy ? null : () => unawaited(_confirmDelete(controller)),
              ),
            ],
          ),
        SettingsSection(
          title: l10n.syncServer,
          footer: Text(l10n.syncServerHelper),
          children: [
            FormFieldGroup(
              children: [
                FormFieldBlock(
                  label: l10n.syncServer,
                  trailing: account == null
                      ? TextButton(
                          onPressed: () => unawaited(controller.setBaseUrl(_server.text)),
                          child: Text(l10n.commonSave),
                        )
                      : null,
                  child: TextField(
                    key: const ValueKey('sync-server'),
                    controller: _server,
                    enabled: account == null,
                    keyboardType: TextInputType.url,
                    autocorrect: false,
                    enableSuggestions: false,
                    onSubmitted: account == null
                        ? (_) => unawaited(controller.setBaseUrl(_server.text))
                        : null,
                    decoration: const InputDecoration(hintText: 'https://'),
                  ),
                ),
              ],
            ),
          ],
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(24, 4, 24, 24),
          child: Text(
            l10n.syncFooter,
            style: theme.textTheme.labelSmall?.copyWith(color: colors.onSurfaceVariant),
          ),
        ),
      ],
    );
  }

  Future<void> _confirmDelete(SyncController controller) async {
    final l10n = context.l10n;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(l10n.syncDeleteConfirmTitle),
        content: Text(l10n.syncDeleteConfirmBody),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: Text(l10n.commonCancel)),
          FilledButton(onPressed: () => Navigator.of(context).pop(true), child: Text(l10n.commonDelete)),
        ],
      ),
    );
    if (confirmed ?? false) await controller.deleteRemote();
  }

  static String _formatTime(DateTime time) {
    String two(int value) => value.toString().padLeft(2, '0');
    final local = time.toLocal();
    return '${local.year}-${two(local.month)}-${two(local.day)} ${two(local.hour)}:${two(local.minute)}';
  }
}

class _Message extends StatelessWidget {
  const _Message({required this.text, required this.color});

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
    child: Text(text, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: color)),
  );
}
