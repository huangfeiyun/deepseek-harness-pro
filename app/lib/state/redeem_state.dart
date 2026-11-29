// 卡密兑换：把后台生成的兑换码换成 AI 额度 / 会员天数 / 网络存储空间。
//
// 后端（harness-pro-sync-worker）的责任划分很清楚：App 只提交一串卡密，
// 由 Worker 决定这张卡是什么类型、加多少、是不是已经被别人用掉。App 不参与
// 任何金额与规则判断，所以改规则不需要重新发版。
//
// 购买链接也由后台下发（`/admin/api/redeem/settings` 里的 shopUrl），
// App 只负责把「购买卡密」按钮指过去；后台留空时按钮自动隐藏。

import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;

import 'sync_state.dart' show syncControllerProvider;

/// 兑换成功后的结果，用来给用户一句明确的「你得到了什么」。
class RedeemResult {
  const RedeemResult({
    required this.label,
    required this.amount,
    required this.unit,
    required this.credits,
    required this.memberUntil,
  });

  /// 类型名，例如「额度」「会员天数」「存储空间」。
  final String label;
  final int amount;
  final String unit;

  /// 兑换后的最新额度与会员到期（秒级时间戳，0 表示没有会员）。
  final int credits;
  final int memberUntil;

  String get summary {
    if (unit.isEmpty) return '$label +$amount';
    return '$label +$amount $unit';
  }
}

/// 兑换记录的一条。
class RedeemHistoryItem {
  const RedeemHistoryItem({
    required this.code,
    required this.label,
    required this.amount,
    required this.unit,
    required this.at,
  });

  final String code;
  final String label;
  final int amount;
  final String unit;

  /// 秒级时间戳。
  final int at;
}

/// 限定用途的额度：只能花在某个模型或某个分组上。
class ScopedBalance {
  const ScopedBalance({required this.scope, required this.balance});

  /// `model:<模型名>` 或 `group:<分组 id>`。
  final String scope;
  final int balance;

  String get label {
    if (scope.startsWith('model:')) return '模型 ${scope.substring(6)}';
    if (scope.startsWith('group:')) return '分组 ${scope.substring(6)}';
    return scope;
  }
}

class RedeemState {
  const RedeemState({
    this.enabled = true,
    this.loading = false,
    this.redeeming = false,
    this.shopUrl = '',
    this.note = '',
    this.error,
    this.credits = 0,
    this.memberUntil = 0,
    this.history = const [],
    this.scoped = const [],
    this.lastResult,
  });

  /// 后台是否开放兑换。关闭时输入框仍可用，但提交会被拒绝。
  final bool enabled;
  final bool loading;
  final bool redeeming;

  /// 购买卡密跳到哪。空字符串表示后台没配，按钮不显示。
  final String shopUrl;

  /// 购买按钮下面那行小字。
  final String note;
  final String? error;
  final int credits;
  final int memberUntil;
  final List<RedeemHistoryItem> history;

  /// 限定用途额度（不含全局余额）。
  final List<ScopedBalance> scoped;
  final RedeemResult? lastResult;

  bool get hasShop => shopUrl.trim().isNotEmpty;

  /// 会员是否还在有效期内。
  bool get memberActive {
    if (memberUntil <= 0) return false;
    return memberUntil * 1000 > DateTime.now().millisecondsSinceEpoch;
  }

  /// 剩余天数（向上取整），没会员时是 0。
  int get memberDaysLeft {
    if (!memberActive) return 0;
    final left = memberUntil * 1000 - DateTime.now().millisecondsSinceEpoch;
    return (left / Duration.millisecondsPerDay).ceil();
  }

  RedeemState copyWith({
    bool? enabled,
    bool? loading,
    bool? redeeming,
    String? shopUrl,
    String? note,
    Object? error = _sentinel,
    int? credits,
    int? memberUntil,
    List<RedeemHistoryItem>? history,
    List<ScopedBalance>? scoped,
    Object? lastResult = _sentinel,
  }) =>
      RedeemState(
        enabled: enabled ?? this.enabled,
        loading: loading ?? this.loading,
        redeeming: redeeming ?? this.redeeming,
        shopUrl: shopUrl ?? this.shopUrl,
        note: note ?? this.note,
        error: identical(error, _sentinel) ? this.error : (error as String?),
        credits: credits ?? this.credits,
        memberUntil: memberUntil ?? this.memberUntil,
        history: history ?? this.history,
        scoped: scoped ?? this.scoped,
        lastResult: identical(lastResult, _sentinel) ? this.lastResult : (lastResult as RedeemResult?),
      );
}

const _sentinel = Object();

final redeemProvider = NotifierProvider<RedeemController, RedeemState>(RedeemController.new);

class RedeemController extends Notifier<RedeemState> {
  @override
  RedeemState build() => const RedeemState();

  Uri _uri(String path) {
    final base = ref.read(syncControllerProvider).baseUrl;
    return Uri.parse('${base.replaceFirst(RegExp(r'/+$'), '')}$path');
  }

  Map<String, String> _headers() {
    final account = ref.read(syncControllerProvider).account;
    return {
      if (account != null) 'authorization': 'Bearer ${account.token}',
      'accept': 'application/json',
      'content-type': 'application/json',
    };
  }

  /// 拉一次后台配置 + 我的额度/会员/兑换记录。进页面时调用。
  Future<void> refresh() async {
    if (ref.read(syncControllerProvider).account == null) {
      state = state.copyWith(loading: false, error: '请先登录平台账号。');
      return;
    }
    state = state.copyWith(loading: true, error: null);
    try {
      final res = await http
          .get(_uri('/api/redeem'), headers: _headers())
          .timeout(const Duration(seconds: 15));
      if (res.statusCode == 401) {
        state = state.copyWith(loading: false, error: '登录已过期，请重新登录平台账号。');
        return;
      }
      if (res.statusCode != 200) {
        state = state.copyWith(loading: false, error: _httpError(res, '读取卡密配置失败'));
        return;
      }
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (decoded is! Map) {
        state = state.copyWith(loading: false, error: '服务器返回格式不对。');
        return;
      }
      final history = <RedeemHistoryItem>[];
      final rawHistory = decoded['history'];
      if (rawHistory is List) {
        for (final item in rawHistory) {
          if (item is! Map) continue;
          history.add(RedeemHistoryItem(
            code: item['code'] is String ? item['code'] as String : '',
            label: item['label'] is String ? item['label'] as String : '',
            amount: item['amount'] is num ? (item['amount'] as num).toInt() : 0,
            unit: item['unit'] is String ? item['unit'] as String : '',
            at: item['at'] is num ? (item['at'] as num).toInt() : 0,
          ));
        }
      }
      final scoped = <ScopedBalance>[];
      final rawScoped = decoded['scoped'];
      if (rawScoped is List) {
        for (final item in rawScoped) {
          if (item is! Map) continue;
          final scope = item['scope'] is String ? item['scope'] as String : '';
          final bal = item['balance'] is num ? (item['balance'] as num).toInt() : 0;
          if (scope.isNotEmpty && bal > 0) {
            scoped.add(ScopedBalance(scope: scope, balance: bal));
          }
        }
      }
      final member = decoded['membership'];
      state = state.copyWith(
        loading: false,
        enabled: decoded['enabled'] != false,
        shopUrl: decoded['shopUrl'] is String ? decoded['shopUrl'] as String : '',
        note: decoded['note'] is String ? decoded['note'] as String : '',
        credits: decoded['credits'] is num ? (decoded['credits'] as num).toInt() : 0,
        memberUntil: member is Map && member['until'] is num ? (member['until'] as num).toInt() : 0,
        history: history,
        scoped: scoped,
        error: null,
      );
    } on TimeoutException {
      state = state.copyWith(loading: false, error: '连接超时，请检查网络后重试。');
    } catch (e) {
      state = state.copyWith(loading: false, error: '连接平台失败：$e');
    }
  }

  /// 提交一张卡密。成功就更新额度/会员，并把结果放进 lastResult 供页面展示。
  Future<RedeemResult?> apply(String code) async {
    final trimmed = code.trim();
    if (trimmed.isEmpty) {
      state = state.copyWith(error: '请先输入卡密。');
      return null;
    }
    if (state.redeeming) return null;
    state = state.copyWith(redeeming: true, error: null);
    try {
      final res = await http
          .post(_uri('/api/redeem'), headers: _headers(), body: jsonEncode({'code': trimmed}))
          .timeout(const Duration(seconds: 20));
      if (res.statusCode == 401) {
        state = state.copyWith(redeeming: false, error: '登录已过期，请重新登录平台账号。');
        return null;
      }
      if (res.statusCode != 200) {
        state = state.copyWith(redeeming: false, error: _httpError(res, '兑换失败'));
        return null;
      }
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (decoded is! Map) {
        state = state.copyWith(redeeming: false, error: '服务器返回格式不对。');
        return null;
      }
      final member = decoded['membership'];
      final result = RedeemResult(
        label: decoded['label'] is String ? decoded['label'] as String : '卡密',
        amount: decoded['amount'] is num ? (decoded['amount'] as num).toInt() : 0,
        unit: decoded['unit'] is String ? decoded['unit'] as String : '',
        credits: decoded['credits'] is num ? (decoded['credits'] as num).toInt() : state.credits,
        memberUntil: member is Map && member['until'] is num ? (member['until'] as num).toInt() : state.memberUntil,
      );
      state = state.copyWith(
        redeeming: false,
        credits: result.credits,
        memberUntil: result.memberUntil,
        lastResult: result,
        error: null,
      );
      // 记录和最新额度以后台为准，兑换完再拉一次，避免本地算错。
      unawaited(refresh());
      return result;
    } on TimeoutException {
      state = state.copyWith(redeeming: false, error: '连接超时，卡密可能没提交成功，请到记录里确认后再试。');
      return null;
    } catch (e) {
      state = state.copyWith(redeeming: false, error: '兑换失败：$e');
      return null;
    }
  }

  /// 把后端的 `message` 拿出来当提示；拿不到就拼状态码。
  String _httpError(http.Response res, String fallback) {
    try {
      final m = jsonDecode(utf8.decode(res.bodyBytes));
      if (m is Map && m['message'] is String && (m['message'] as String).trim().isNotEmpty) {
        return (m['message'] as String).trim();
      }
    } catch (_) {}
    return '$fallback（HTTP ${res.statusCode}）';
  }
}
