/// 平台内置 AI（通用中转站）。
///
/// 平台对外提供三种兼容协议（OpenAI Chat / OpenAI Responses / Anthropic），
/// 后台只配置上游线路，模型由网关实时汇总。App 端登录后自动把中转站写入
/// 引擎的 Provider 列表（baseURL = 站点 /v1，key = 账号令牌），用户可以直接
/// 在模型列表里选择，不需要任何手工配置。第三方程序也可以拿同样的地址 + 令牌调用。
library;

import 'dart:async';
import 'dart:convert';

import 'package:dsh_client/dsh_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'providers_state.dart' show providerBackendProvider;
import 'sync_state.dart' show syncControllerProvider;

/// 旧版「一条聚合线路」用的 route。1.2.13 起后台每条线路各写一个 provider，
/// 这个常量只剩一个用途：同步时把旧的聚合条目清掉。
const platformAiRoute = 'dshp-platform-ai';

/// 后台一条线路在引擎里的 route：`dshp-platform-ai-<线路 id>`。
/// 线路名会带中文/空格，id 是后台生成的短串，直接拼进 route 最稳。
String platformAiRouteFor(String routeId) {
  final safe = routeId.replaceAll(RegExp(r'[^A-Za-z0-9_-]'), '-');
  return '$platformAiRoute-$safe';
}

/// 网关返回的一个模型：`id` 是上游真正要的名字，`name` 是后台给它的显示名，
/// `routeName` 是它所属线路的名字（后台「AI 与计费」里填的那个）。
class PlatformAiModel {
  const PlatformAiModel({required this.id, String? name, this.routeName}) : name = name ?? id;

  final String id;
  final String name;
  final String? routeName;

  /// 显示名与 id 不同才值得单独展示，否则用 id 本身。
  bool get hasLabel => name.isNotEmpty && name != id;

  @override
  String toString() => hasLabel ? '$name ($id)' : id;
}

/// 后台配置的一条上游线路。
class PlatformAiRoute {
  const PlatformAiRoute({required this.id, required this.name, this.protocol, this.count = 0});

  final String id;
  final String name;
  final String? protocol;
  final int count;
}

class PlatformAiState {
  const PlatformAiState({
    this.enabled = false,
    this.autoMode = false,
    this.models = const [],
    this.routes = const [],
    this.credits = 0,
    this.busy = false,
    this.error,
    this.refreshHours = 1,
    this.lastRefreshAt,
    this.gatewayBase = '',
    this.imported = false,
  });

  final bool enabled;
  final bool autoMode;

  /// 网关返回的模型（以后台配置为准），带显示名与所属线路。
  final List<PlatformAiModel> models;

  /// 后台配置的线路（名字 / 协议），用来解释模型从哪里来。
  final List<PlatformAiRoute> routes;
  final int credits;
  final bool busy;
  final String? error;

  /// 自动拉取间隔（小时），无关闭选项。
  final double refreshHours;
  final DateTime? lastRefreshAt;

  /// 中转站 Base URL（如 https://example.com/v1）。
  final String gatewayBase;

  /// 是否已把中转站写入引擎。
  final bool imported;

  PlatformAiState copyWith({
    bool? enabled,
    bool? autoMode,
    List<PlatformAiModel>? models,
    List<PlatformAiRoute>? routes,
    int? credits,
    bool? busy,
    Object? error = _sentinel,
    double? refreshHours,
    Object? lastRefreshAt = _sentinel,
    String? gatewayBase,
    bool? imported,
  }) =>
      PlatformAiState(
        enabled: enabled ?? this.enabled,
        autoMode: autoMode ?? this.autoMode,
        models: models ?? this.models,
        routes: routes ?? this.routes,
        credits: credits ?? this.credits,
        busy: busy ?? this.busy,
        error: identical(error, _sentinel) ? this.error : (error as String?),
        refreshHours: refreshHours ?? this.refreshHours,
        lastRefreshAt: identical(lastRefreshAt, _sentinel) ? this.lastRefreshAt : (lastRefreshAt as DateTime?),
        gatewayBase: gatewayBase ?? this.gatewayBase,
        imported: imported ?? this.imported,
      );
}

const _sentinel = Object();

/// 自动拉取间隔可选值（小时）。
const platformAiRefreshOptions = <double>[1, 2, 3, 4, 5, 10, 12, 24];

const _kRefreshHours = 'dshp_platform_ai_refresh_hours';

final platformAiProvider = NotifierProvider<PlatformAiController, PlatformAiState>(PlatformAiController.new);

class PlatformAiController extends Notifier<PlatformAiState> {
  Timer? _timer;

  @override
  PlatformAiState build() {
    ref.onDispose(() => _timer?.cancel());
    // 账号登录/切换时自动拉取并导入，用户什么都不用点。
    ref.listen(syncControllerProvider, (previous, next) {
      if (next.account != null && previous?.account?.token != next.account?.token) {
        unawaited(refresh());
      }
    });
    unawaited(_loadPrefs());
    return const PlatformAiState();
  }

  Future<void> _loadPrefs() async {
    double hours = 1;
    try {
      final prefs = await SharedPreferences.getInstance();
      final d = prefs.getDouble(_kRefreshHours);
      final s = prefs.getString(_kRefreshHours);
      final raw = d ?? (s == null ? null : double.tryParse(s));
      if (raw != null && raw > 0) hours = raw;
    } catch (_) {}
    if (!ref.mounted) return;
    state = state.copyWith(refreshHours: hours);
    _schedule();
  }

  Future<void> setRefreshHours(double hours) async {
    final v = hours > 0 ? hours : 1.0;
    state = state.copyWith(refreshHours: v);
    _schedule();
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setDouble(_kRefreshHours, v);
    } catch (_) {}
  }

  void _schedule() {
    _timer?.cancel();
    if (ref.read(syncControllerProvider).account == null) return;
    final hours = state.refreshHours > 0 ? state.refreshHours : 1.0;
    final duration = Duration(milliseconds: (hours * 3600 * 1000).round());
    _timer = Timer.periodic(duration, (_) {
      if (!ref.mounted) return;
      if (ref.read(syncControllerProvider).account == null) return;
      unawaited(refresh());
    });
  }

  Uri _uri(String path) {
    final base = ref.read(syncControllerProvider).baseUrl;
    return Uri.parse('${base.replaceFirst(RegExp(r'/+$'), '')}$path');
  }

  /// 拉取平台状态 + 实时模型列表，并自动写入引擎。
  Future<void> refresh() async {
    final account = ref.read(syncControllerProvider).account;
    if (account == null) {
      state = state.copyWith(error: '请先登录平台账号。', models: const [], imported: false);
      return;
    }
    if (state.busy) return;
    state = state.copyWith(busy: true, error: null);
    final headers = {
      'authorization': 'Bearer ${account.token}',
      'accept': 'application/json',
    };
    try {
      // 1) 平台状态（是否开放、额度、计费），同时拿到网关地址
      String gatewayBase = '';
      bool enabled = false;
      bool autoMode = false;
      int credits = 0;
      try {
        final res = await http.get(_uri('/api/ai/config'), headers: headers).timeout(const Duration(seconds: 15));
        if (res.statusCode == 401) {
          state = state.copyWith(busy: false, error: '登录已过期，请重新登录平台账号。');
          return;
        }
        if (res.statusCode == 200) {
          final decoded = jsonDecode(res.body);
          if (decoded is Map) {
            enabled = decoded['enabled'] == true;
            autoMode = decoded['autoMode'] == true;
            final c = decoded['credits'];
            credits = c is num ? c.toInt() : 0;
            final gw = decoded['gateway'];
            if (gw is Map && gw['baseUrl'] is String) gatewayBase = gw['baseUrl'] as String;
          }
        }
      } catch (e) {
        state = state.copyWith(busy: false, error: '连接平台失败：$e');
        return;
      }
      if (gatewayBase.isEmpty) {
        gatewayBase = '${ref.read(syncControllerProvider).baseUrl.replaceFirst(RegExp(r'/+$'), '')}/v1';
      }

      // 2) 模型列表：网关在请求时向上游实时获取（后台不存模型），带上线路名。
      List<PlatformAiModel> models = const [];
      List<PlatformAiRoute> routes = const [];
      String? modelError;
      try {
        final res = await http.get(_uri('/v1/models'), headers: headers).timeout(const Duration(seconds: 25));
        if (res.statusCode == 200) {
          final decoded = jsonDecode(res.body);
          final raw = decoded is Map ? decoded['data'] : null;
          final list = <PlatformAiModel>[];
          final seen = <String>{};
          if (raw is List) {
            for (final item in raw) {
              if (item is String) {
                if (item.isNotEmpty && seen.add(item)) list.add(PlatformAiModel(id: item));
                continue;
              }
              if (item is! Map) continue;
              final id = item['id'];
              if (id is! String || id.isEmpty || !seen.add(id)) continue;
              final rawName = item['display_name'] ?? item['name'];
              final label = rawName is String && rawName.trim().isNotEmpty && rawName != id ? rawName.trim() : null;
              final routeName = item['route_name'];
              list.add(PlatformAiModel(
                id: id,
                name: label,
                routeName: routeName is String && routeName.isNotEmpty ? routeName : null,
              ));
            }
          }
          models = list;
          final rawRoutes = decoded is Map ? decoded['routes'] : null;
          if (rawRoutes is List) {
            routes = [
              for (final r in rawRoutes)
                if (r is Map && r['id'] is String)
                  PlatformAiRoute(
                    id: r['id'] as String,
                    name: (r['name'] is String && (r['name'] as String).isNotEmpty) ? r['name'] as String : r['id'] as String,
                    protocol: r['protocol'] is String ? r['protocol'] as String : null,
                    count: r['count'] is num ? (r['count'] as num).toInt() : 0,
                  ),
            ];
          }
        } else {
          modelError = '拉取模型失败（${res.statusCode}）';
        }
      } catch (e) {
        modelError = '拉取模型失败：$e';
      }

      state = state.copyWith(
        busy: false,
        enabled: enabled,
        autoMode: autoMode,
        models: models,
        routes: routes,
        credits: credits,
        gatewayBase: gatewayBase,
        lastRefreshAt: DateTime.now(),
        error: enabled ? modelError : '平台暂未开放 AI。',
      );
      _schedule();
      if (state.enabled && models.isNotEmpty) {
        await _apply(silent: true);
      }
    } catch (e) {
      state = state.copyWith(busy: false, error: '连接失败：$e');
    }
  }

  /// 手动同步（页面上的「立即同步」）。
  Future<void> enable() => _apply(silent: false);

  /// 把中转站写成引擎里的一个 Provider：
  ///   baseURL = `<origin>/v1`，协议 = OpenAI Chat Completions，key = 平台令牌。
  /// 引擎会拼接 /chat/completions，正好命中网关的 /v1/chat/completions。
  Future<void> _apply({required bool silent}) async {
    final account = ref.read(syncControllerProvider).account;
    if (account == null) {
      if (!silent) state = state.copyWith(error: '请先登录平台账号。');
      return;
    }
    final backend = ref.read(providerBackendProvider);
    if (backend == null) {
      if (!silent) state = state.copyWith(error: '引擎未连接，请稍后重试。');
      return;
    }
    if (state.models.isEmpty && state.routes.isEmpty) {
      if (!silent) state = state.copyWith(error: '平台暂未返回模型，请稍后重试。');
      return;
    }
    if (!silent) state = state.copyWith(busy: true, error: null);
    try {
      final origin = ref.read(syncControllerProvider).baseUrl.replaceFirst(RegExp(r'/+$'), '');
      final baseUrl = '$origin/v1';
      final current = await backend.read();
      final profiles = current?.profiles ?? const <ProviderProfile>[];
      final existing = {for (final p in profiles) p.route};
      // 后台配了几条线路就写几个 provider；一条都没有时兜底成「中转站」。
      final routes = state.routes.isEmpty
          ? const [PlatformAiRoute(id: 'default', name: '中转站')]
          : state.routes;
      final wanted = <String>{};
      for (var i = 0; i < routes.length; i++) {
        final route = routes[i];
        final providerRoute = platformAiRouteFor(route.id);
        wanted.add(providerRoute);
        final keyRef = deriveProviderKeyRef(providerRoute);
        // 模型 id 就是上游真正要的名字；上游若给了显示名就用它，否则用 id。
        // 归属按网关返回的 route_name 判断，上游没标的模型归第一条线路，不能丢。
        final specs = <ProviderModelSpec>[
          for (final m in state.models)
            if (m.routeName == null ? i == 0 : m.routeName == route.name)
              ProviderModelSpec(id: m.id, name: m.hasLabel ? m.name : null),
        ];
        // 一条线路一个名字，用户一眼看出模型从哪条线路来。
        final displayName = '平台 AI『${route.name}』';
        if (existing.contains(providerRoute)) {
          await backend.update(
            providerRoute,
            displayName: displayName,
            api: ProviderApi.openaiCompletions,
            baseUrl: baseUrl,
            apiKeyEnv: keyRef,
            models: specs,
          );
        } else {
          await backend.create(ProviderProfile(
            route: providerRoute,
            displayName: displayName,
            api: ProviderApi.openaiCompletions.wire,
            baseUrl: baseUrl,
            apiKeyEnv: keyRef,
            models: specs,
          ));
        }
        await backend.storeKey(keyRef, account.token);
      }
      // 旧版把线路合并成一条，这里顺手清掉；后台删掉的线路也一并移除。
      for (final p in profiles) {
        if (!p.route.startsWith(platformAiRoute)) continue;
        if (wanted.contains(p.route)) continue;
        try {
          await backend.remove(p.route);
          await backend.clearKey(deriveProviderKeyRef(p.route));
        } catch (_) {}
      }
      state = state.copyWith(busy: false, imported: true, error: null);
    } catch (e) {
      state = state.copyWith(busy: false, error: silent ? null : '同步失败：$e');
    }
  }
}
