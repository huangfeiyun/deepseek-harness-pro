// 账号与同步: a platform account on harness-pro-sync-worker, used to keep this
// phone's provider profiles and API keys across resets and new phones.
// Signing in uploads what is here; 从云端恢复 writes the cloud copy back into
// the connected engine.

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../l10n/l10n.dart';
import '../../state/sync_state.dart';
import '../providers/provider_widgets.dart' show FormFieldBlock, FormFieldGroup;
import '../shell/page_frame.dart';
import '../theme/app_icons.dart';
import 'settings_widgets.dart';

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
                icon: AppIcons.fetchModels,
                title: l10n.syncNow,
                onTap: busy ? null : () => unawaited(controller.pushNow()),
              ),
              SettingsTile(
                icon: AppIcons.cloud,
                title: l10n.syncRestore,
                onTap: busy ? null : () => unawaited(controller.restoreNow()),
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
