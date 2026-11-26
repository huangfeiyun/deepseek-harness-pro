// 平台内置 AI 配置页：展示平台下发的线路（仅名称/协议/模型数量，绝不显示 apiKey
// 等敏感信息），并提供「立即拉取」与「自动拉取间隔」等可配置项。
// 之前设置页那一行只做静默 refresh，点了看不到任何变化，用户以为"点不进去"。

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../state/platform_ai_state.dart';
import '../../state/sync_state.dart' show syncControllerProvider;
import '../shell/page_frame.dart';
import '../theme/app_icons.dart';
import 'settings_widgets.dart';

class PlatformAiPage extends ConsumerStatefulWidget {
  const PlatformAiPage({super.key});

  @override
  ConsumerState<PlatformAiPage> createState() => _PlatformAiPageState();
}

class _PlatformAiPageState extends ConsumerState<PlatformAiPage> {
  bool _applying = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _pull());
  }

  /// 立即拉取：请求平台配置，成功且可用时同步到引擎。
  Future<void> _pull({bool announce = false}) async {
    await ref.read(platformAiProvider.notifier).refresh();
    if (!mounted) return;
    final next = ref.read(platformAiProvider);
    if (next.enabled && next.configs.isNotEmpty) {
      await _apply(silent: true);
    }
    if (!mounted || !announce) return;
    final err = ref.read(platformAiProvider).error;
    final messenger = ScaffoldMessenger.maybeOf(context);
    if (err == null) {
      messenger?.showSnackBar(SnackBar(content: Text('已拉取平台 AI：${ref.read(platformAiProvider).configs.length} 套线路')));
    } else {
      messenger?.showSnackBar(SnackBar(content: Text(err)));
    }
  }

  Future<void> _apply({bool silent = false}) async {
    if (_applying) return;
    setState(() => _applying = true);
    try {
      await ref.read(platformAiProvider.notifier).enable();
    } finally {
      if (mounted) setState(() => _applying = false);
    }
    if (!mounted || silent) return;
    final err = ref.read(platformAiProvider).error;
    final messenger = ScaffoldMessenger.maybeOf(context);
    if (err == null) {
      messenger?.showSnackBar(const SnackBar(content: Text('已启用平台内置 AI，可在模型列表中选择')));
    } else {
      messenger?.showSnackBar(SnackBar(content: Text(err)));
    }
  }

  Future<void> _pickInterval() async {
    final current = ref.read(platformAiProvider).refreshHours;
    final picked = await showDialog<double>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('自动拉取间隔'),
        children: [
          for (final h in platformAiRefreshOptions)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(context, h),
              child: Row(
                children: [
                  Text(_intervalLabel(h)),
                  if (h == current)
                    const Padding(padding: EdgeInsets.only(left: 8), child: Icon(Icons.check, size: 16)),
                ],
              ),
            ),
        ],
      ),
    );
    if (picked != null) await ref.read(platformAiProvider.notifier).setRefreshHours(picked);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final ai = ref.watch(platformAiProvider);
    final account = ref.watch(syncControllerProvider).account;
    final busy = ai.busy || _applying;

    final statusText = account == null
        ? '未登录'
        : ai.error != null
            ? '异常'
            : ai.enabled
                ? '已开放'
                : '未开放';

    return AppPage(
      title: '平台内置 AI',
      subtitle: Text('登录平台账号即可使用，无需自备密钥'),
      actions: [
        IconButton(
          icon: const Icon(Icons.refresh),
          tooltip: '立即拉取',
          onPressed: busy ? null : () => _pull(announce: true),
        ),
      ],
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(AppIcons.askAi, color: colors.primary),
                        const SizedBox(width: 10),
                        Text('状态：$statusText',
                            style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600)),
                        const Spacer(),
                        if (busy)
                          const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Text(
                      account == null
                          ? '请先在上一个页面登录平台账号，再回来拉取。'
                          : ai.error != null
                              ? ai.error!
                              : ai.enabled
                                  ? '共 ${ai.configs.length} 套线路 · ${ai.autoMode ? 'Auto 自动（随机排队全部模型）' : '手动选择'}'
                                  : '平台暂未开放 AI 线路，点右上角刷新重试。',
                      style: theme.textTheme.bodyMedium?.copyWith(color: colors.onSurfaceVariant),
                    ),
                    if (account != null) ...[
                      const SizedBox(height: 8),
                      Text('剩余额度：${ai.credits}',
                          style: theme.textTheme.bodyMedium?.copyWith(color: colors.onSurfaceVariant)),
                      if (ai.lastRefreshAt != null) ...[
                        const SizedBox(height: 4),
                        Text('上次拉取：${_formatTime(ai.lastRefreshAt!)}',
                            style: theme.textTheme.bodySmall?.copyWith(color: colors.onSurfaceVariant)),
                      ],
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
        // 可配置项
        SettingsSection(
          title: '配置',
          footer: const Text('平台 AI 的密钥只在服务器与引擎之间传递，App 内不保存、也不显示任何密钥。'),
          children: [
            SettingsTile(
              icon: AppIcons.refresh,
              title: '立即拉取平台 AI',
              subtitle: '从平台获取最新线路与额度并同步到引擎',
              onTap: busy || account == null ? null : () => _pull(announce: true),
            ),
            SettingsTile(
              icon: AppIcons.settings,
              title: '自动拉取间隔',
              subtitle: '按间隔自动拉取平台模型（不可关闭）',
              value: Text(_intervalLabel(ai.refreshHours)),
              onTap: account == null ? null : () => _pickInterval(),
            ),
            SettingsTile(
              icon: AppIcons.checkboxOn,
              title: '启用 / 同步到引擎',
              subtitle: '把平台线路写入当前引擎的模型列表',
              onTap: busy || account == null || ai.configs.isEmpty ? null : () => _apply(),
            ),
          ],
        ),
        if (ai.configs.isNotEmpty)
          SettingsSection(
            title: '可用线路',
            footer: const Text('Auto 模式下会在这些线路的全部模型里随机排队，失败自动换下一个，直到成功或全部试完。'),
            children: [
              for (var i = 0; i < ai.configs.length; i++)
                SettingsTile(
                  icon: AppIcons.model,
                  title: ai.configs[i].name.isNotEmpty ? ai.configs[i].name : ai.configs[i].id,
                  subtitle: '${_protocolLabel(ai.configs[i].protocol)} · '
                      '${ai.configs[i].models.length} 个模型'
                      '${ai.configs[i].relay ? ' · 服务器中转' : ' · 直连'}',
                  tint: i,
                  chevron: false,
                ),
            ],
          ),
        Padding(
          padding: const EdgeInsets.fromLTRB(24, 4, 24, 24),
          child: Text(
            '提示：平台 AI 由管理员统一配置线路与模型，用户侧只读展示，不包含密钥等敏感数据。',
            style: theme.textTheme.labelSmall?.copyWith(color: colors.onSurfaceVariant),
          ),
        ),
      ],
    );
  }

  static String _intervalLabel(double hours) {
    if (hours >= 24 && hours % 24 == 0) return '${(hours / 24).round()} 天';
    return '${hours.round()} 小时';
  }

  static String _protocolLabel(String wire) {
    switch (wire) {
      case 'anthropic-messages':
        return 'Anthropic';
      case 'openai-responses':
        return 'OpenAI Responses';
      default:
        return 'OpenAI Chat';
    }
  }

  static String _formatTime(DateTime time) {
    String two(int value) => value.toString().padLeft(2, '0');
    final local = time.toLocal();
    return '${local.year}-${two(local.month)}-${two(local.day)} ${two(local.hour)}:${two(local.minute)}';
  }
}
