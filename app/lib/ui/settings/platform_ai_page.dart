// 平台 AI：通用中转站页面。
// 登录平台账号后实时向上游拉取模型并写入引擎，用户直接在模型列表里选择即可；
// 后台只存线路（地址/密钥/协议），不保存任何模型清单。
// 页面同时展示中转站地址与三种兼容协议，方便第三方程序接入。

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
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

  Future<void> _pull({bool announce = false}) async {
    await ref.read(platformAiProvider.notifier).refresh();
    if (!mounted || !announce) return;
    final ai = ref.read(platformAiProvider);
    final messenger = ScaffoldMessenger.maybeOf(context);
    if (ai.error == null) {
      messenger?.showSnackBar(SnackBar(content: Text('已同步：${ai.models.length} 个模型可直接使用')));
    } else {
      messenger?.showSnackBar(SnackBar(content: Text(ai.error!)));
    }
  }

  Future<void> _apply() async {
    if (_applying) return;
    setState(() => _applying = true);
    try {
      await ref.read(platformAiProvider.notifier).enable();
    } finally {
      if (mounted) setState(() => _applying = false);
    }
    if (!mounted) return;
    final ai = ref.read(platformAiProvider);
    final messenger = ScaffoldMessenger.maybeOf(context);
    if (ai.error == null) {
      messenger?.showSnackBar(const SnackBar(content: Text('已写入引擎，可在模型列表中选择「平台 AI」')));
    } else {
      messenger?.showSnackBar(SnackBar(content: Text(ai.error!)));
    }
  }

  Future<void> _pickInterval() async {
    final current = ref.read(platformAiProvider).refreshHours;
    final picked = await showDialog<double>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('自动刷新间隔'),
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

  Future<void> _copy(String text, String label) async {
    if (text.isEmpty) return;
    await Clipboard.setData(ClipboardData(text: text));
    if (!mounted) return;
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(SnackBar(content: Text('已复制$label')));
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
        : ai.error != null && ai.models.isEmpty
            ? '异常'
            : ai.enabled
                ? '已开放'
                : '未开放';

    return AppPage(
      title: '平台 AI',
      subtitle: Text('通用中转站 · 登录后自动配置'),
      actions: [
        IconButton(
          icon: const Icon(Icons.refresh),
          tooltip: '立即刷新',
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
                          ? '请先登录平台账号，登录后会自动导入平台 AI。'
                          : ai.error != null
                              ? ai.error!
                              : ai.enabled
                                  ? '已就绪 · ${ai.models.length} 个模型 · ${ai.imported ? '已写入引擎' : '等待同步'}'
                                  : '平台暂未开放 AI，点右上角刷新重试。',
                      style: theme.textTheme.bodyMedium?.copyWith(color: colors.onSurfaceVariant),
                    ),
                    if (account != null) ...[
                      const SizedBox(height: 8),
                      Text('剩余额度：${ai.credits}',
                          style: theme.textTheme.bodyMedium?.copyWith(color: colors.onSurfaceVariant)),
                      if (ai.routes.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text('线路：${ai.routes.map((r) => r.name).join(' · ')}',
                            style: theme.textTheme.bodySmall?.copyWith(color: colors.onSurfaceVariant)),
                      ],
                      if (ai.lastRefreshAt != null) ...[
                        const SizedBox(height: 4),
                        Text('上次刷新：${_formatTime(ai.lastRefreshAt!)}',
                            style: theme.textTheme.bodySmall?.copyWith(color: colors.onSurfaceVariant)),
                      ],
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
        // AppPage 会把每个 sliver 再包一层 SliverPadding，这里必须都是真正的 Sliver。
        SliverToBoxAdapter(
          child: SettingsSection(
            title: '中转站',
            footer: const Text('平台账号令牌即 API Key；令牌只写入本机引擎的凭据存储，不会显示在界面上。'),
            children: [
              SettingsTile(
                icon: AppIcons.cloud,
                title: '接口地址',
                subtitle: ai.gatewayBase.isEmpty ? '登录后自动获取' : ai.gatewayBase,
                chevron: false,
                onTap: () => _copy(ai.gatewayBase, '接口地址'),
              ),
              SettingsTile(
                icon: AppIcons.model,
                title: '同步到引擎',
                subtitle: '向各线路上游实时拉取模型，令牌直接可用',
                value: Text(ai.imported ? '已同步' : '未同步'),
                onTap: busy || account == null || ai.models.isEmpty ? null : _apply,
              ),
              SettingsTile(
                icon: AppIcons.refresh,
                title: '自动刷新间隔',
                subtitle: '按间隔自动拉取最新模型（不可关闭）',
                value: Text(_intervalLabel(ai.refreshHours)),
                onTap: account == null ? null : _pickInterval,
              ),
            ],
          ),
        ),
        if (ai.models.isNotEmpty)
          SliverToBoxAdapter(
            child: SettingsSection(
              title: '可用模型（${ai.models.length}）',
              footer: const Text('模型由网关在请求时向各线路的上游实时获取，后台不保存也不缓存；列表来自上游，能否调用以上游实际返回为准，点右上角可随时重新拉取。'),
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                  child: Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      for (final m in ai.models)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                          decoration: BoxDecoration(
                            color: colors.surfaceContainerHighest.withValues(alpha: 0.6),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(m.name,
                                  style: theme.textTheme.labelMedium?.copyWith(
                                    color: colors.onSurfaceVariant,
                                  )),
                              if (m.hasLabel)
                                Text(m.id,
                                    style: theme.textTheme.labelSmall?.copyWith(
                                      fontFamily: 'monospace',
                                      color: colors.onSurfaceVariant.withValues(alpha: 0.7),
                                    )),
                              if (m.routeName case final route?)
                                Text(route,
                                    style: theme.textTheme.labelSmall?.copyWith(
                                      color: colors.primary.withValues(alpha: 0.8),
                                    )),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        SliverToBoxAdapter(
          child: SettingsSection(
            title: '给其他程序调用',
            footer: const Text('任何兼容 OpenAI / Responses / Anthropic 的客户端都能用这个地址，消耗同一份平台额度。'),
            children: [
              SettingsTile(
                icon: AppIcons.link,
                title: 'OpenAI / Responses',
                subtitle: '${ai.gatewayBase.isEmpty ? '/v1' : ai.gatewayBase} · /chat/completions 与 /responses',
                chevron: false,
                onTap: () => _copy(ai.gatewayBase, 'OpenAI 地址'),
              ),
              SettingsTile(
                icon: AppIcons.link,
                title: 'Anthropic Messages',
                subtitle: '${_origin(ai.gatewayBase)} · /v1/messages',
                chevron: false,
                onTap: () => _copy(_origin(ai.gatewayBase), 'Anthropic 地址'),
              ),
              SettingsTile(
                icon: AppIcons.model,
                title: '模型列表接口',
                subtitle: '${ai.gatewayBase.isEmpty ? '/v1' : ai.gatewayBase}/models',
                chevron: false,
                onTap: () => _copy(ai.gatewayBase.isEmpty ? '' : '${ai.gatewayBase}/models', '模型列表地址'),
              ),
            ],
          ),
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 4, 24, 24),
            child: Text(
              '提示：平台 AI 的密钥只保存在服务器；App 与第三方程序使用平台账号令牌调用，不包含任何上游密钥。',
              style: theme.textTheme.labelSmall?.copyWith(color: colors.onSurfaceVariant),
            ),
          ),
        ),
      ],
    );
  }

  static String _origin(String base) {
    final v = base.trim();
    if (v.isEmpty) return '';
    return v.endsWith('/v1') ? v.substring(0, v.length - 3) : v;
  }

  static String _intervalLabel(double hours) {
    if (hours >= 24 && hours % 24 == 0) return '${(hours / 24).round()} 天';
    return '${hours.round()} 小时';
  }

  static String _formatTime(DateTime time) {
    String two(int value) => value.toString().padLeft(2, '0');
    final local = time.toLocal();
    return '${local.year}-${two(local.month)}-${two(local.day)} ${two(local.hour)}:${two(local.minute)}';
  }
}
