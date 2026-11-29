// 卡密兑换页：输入兑换码 → 后台核销 → 额度/会员/存储立刻到账。
//
// 页面上的「购买卡密」按钮指向后台配置的链接（后台：卡密 › 购买链接与兑换开关）。
// 后台没配链接时按钮不出现，用户看到的就是一个纯粹的兑换页。
// 卡密的类型、数量、是否用过全部由后台判定，App 不做任何规则计算。

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../state/redeem_state.dart';
import '../shell/page_frame.dart';

class RedeemPage extends ConsumerStatefulWidget {
  const RedeemPage({super.key});

  @override
  ConsumerState<RedeemPage> createState() => _RedeemPageState();
}

class _RedeemPageState extends ConsumerState<RedeemPage> {
  final _code = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(ref.read(redeemProvider.notifier).refresh());
    });
  }

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final result = await ref.read(redeemProvider.notifier).apply(_code.text);
    if (!mounted || result == null) return;
    _code.clear();
    FocusScope.of(context).unfocus();
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text('兑换成功：${result.summary}')));
  }

  Future<void> _openShop(String url) async {
    final uri = Uri.tryParse(url.trim());
    if (uri == null || !uri.hasScheme) {
      _toast('购买链接格式不对，请联系客服。');
      return;
    }
    var ok = false;
    try {
      ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {
      ok = false;
    }
    if (!ok && mounted) _toast('打不开购买页面，可以长按「购买卡密」复制链接。');
  }

  Future<void> _copyShop(String url) async {
    await Clipboard.setData(ClipboardData(text: url));
    if (mounted) _toast('购买链接已复制');
  }

  void _toast(String text) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  String _fmtDay(int seconds) {
    if (seconds <= 0) return '—';
    final d = DateTime.fromMillisecondsSinceEpoch(seconds * 1000);
    String two(int n) => n.toString().padLeft(2, '0');
    return '${d.year}-${two(d.month)}-${two(d.day)}';
  }

  String _fmtDayTime(int seconds) {
    if (seconds <= 0) return '—';
    final d = DateTime.fromMillisecondsSinceEpoch(seconds * 1000);
    String two(int n) => n.toString().padLeft(2, '0');
    return '${d.year}-${two(d.month)}-${two(d.day)} ${two(d.hour)}:${two(d.minute)}';
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final state = ref.watch(redeemProvider);

    return AppPage.list(
      title: '卡密兑换',
      subtitle: const Text('兑换码换成额度、会员或存储空间'),
      actions: [
        IconButton(
          icon: const Icon(Icons.refresh),
          tooltip: '刷新',
          onPressed: state.loading ? null : () => unawaited(ref.read(redeemProvider.notifier).refresh()),
        ),
      ],
      children: [
        if (state.loading) const Padding(padding: EdgeInsets.only(bottom: 8), child: LinearProgressIndicator()),

        // 当前状态：额度与会员，兑换前后都能看到自己的家底。
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Icon(Icons.confirmation_number_outlined, color: colors.primary),
                      const SizedBox(width: 8),
                      const Text('我的账户'),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${state.credits}',
                                style: Theme.of(context).textTheme.headlineSmall),
                            Text('AI 额度',
                                style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant)),
                          ],
                        ),
                      ),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              state.memberActive ? '${state.memberDaysLeft} 天' : '未开通',
                              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                                    color: state.memberActive ? colors.primary : colors.onSurfaceVariant,
                                  ),
                            ),
                            Text(
                              state.memberActive ? '会员到期 ${_fmtDay(state.memberUntil)}' : '会员',
                              style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  if (state.scoped.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    const Divider(height: 1),
                    const SizedBox(height: 8),
                    for (final scoped in state.scoped)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Row(
                          children: [
                            Icon(Icons.filter_alt_outlined, size: 14, color: colors.primary),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text('限定 ${scoped.label}',
                                  style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant)),
                            ),
                            Text('${scoped.balance} 点',
                                style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant)),
                          ],
                        ),
                      ),
                  ],
                ],
              ),
            ),
          ),
        ),

        // 兑换输入
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text('输入卡密'),
                  const SizedBox(height: 10),
                  TextField(
                    key: const ValueKey('redeem-code'),
                    controller: _code,
                    autofocus: false,
                    autocorrect: false,
                    enableSuggestions: false,
                    textCapitalization: TextCapitalization.characters,
                    textInputAction: TextInputAction.done,
                    onSubmitted: (_) => unawaited(_submit()),
                    decoration: const InputDecoration(
                      hintText: 'XXXX-XXXX-XXXX',
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 12),
                  FilledButton.icon(
                    onPressed: state.redeeming ? null : () => unawaited(_submit()),
                    icon: state.redeeming
                        ? const SizedBox(
                            width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.redeem, size: 18),
                    label: Text(state.redeeming ? '正在兑换…' : '立即兑换'),
                  ),
                  if (!state.enabled)
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Text(
                        '兑换功能当前未开放，请联系客服。',
                        style: TextStyle(fontSize: 12, color: colors.error),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),

        // 购买入口：只有后台配了链接才出现。
        if (state.hasShop)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.shopping_bag_outlined, color: colors.primary),
                        const SizedBox(width: 8),
                        const Text('还没有卡密？'),
                      ],
                    ),
                    if (state.note.trim().isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text(
                          state.note,
                          style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant),
                        ),
                      ),
                    const SizedBox(height: 12),
                    OutlinedButton.icon(
                      onPressed: () => unawaited(_openShop(state.shopUrl)),
                      icon: const Icon(Icons.open_in_new, size: 18),
                      label: const Text('购买卡密'),
                      // 长按复制链接：内置浏览器打不开时还能自己到外部浏览。
                    ),
                    TextButton(
                      onPressed: () => unawaited(_copyShop(state.shopUrl)),
                      child: const Text('复制购买链接'),
                    ),
                  ],
                ),
              ),
            ),
          ),

        if (state.error != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Text(
              state.error!,
              style: TextStyle(fontSize: 13, color: colors.error),
            ),
          ),

        if (state.lastResult != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Card(
              color: colors.primaryContainer,
              child: ListTile(
                leading: Icon(Icons.check_circle_outline, color: colors.primary),
                title: Text(state.lastResult!.summary),
                subtitle: Text(
                  '当前额度 ${state.lastResult!.credits}'
                  '${state.lastResult!.memberUntil > 0 ? ' · 会员到期 ${_fmtDay(state.lastResult!.memberUntil)}' : ''}',
                ),
              ),
            ),
          ),

        // 兑换记录
        if (state.history.isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
            child: Card(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 14, 14, 6),
                    child: Text('兑换记录', style: TextStyle(color: colors.onSurfaceVariant)),
                  ),
                  for (final item in state.history)
                    ListTile(
                      dense: true,
                      leading: const Icon(Icons.receipt_long_outlined, size: 20),
                      title: Text(item.code.isEmpty ? item.label : item.code),
                      subtitle: Text(_fmtDayTime(item.at)),
                      trailing: Text(
                        item.unit.isEmpty ? '+${item.amount}' : '+${item.amount} ${item.unit}',
                        style: TextStyle(color: colors.primary),
                      ),
                    ),
                  const SizedBox(height: 6),
                ],
              ),
            ),
          ),

        Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
          child: Text(
            '卡密一旦兑换立即生效，且与账号绑定，无法转移。'
            '每张卡只能用一次；提示「已被使用」说明这张卡已经在别的账号上兑换过了。',
            style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant),
          ),
        ),
      ],
    );
  }
}
