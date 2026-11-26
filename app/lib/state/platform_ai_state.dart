/// Platform built-in AI: uses the owner's configured AI through the signed-in
/// platform account (sync account). No key is compiled into the app — in relay
/// mode the key stays on the server; in direct mode it is delivered over TLS
/// and stored as a provider credential on the engine.
library;

import 'dart:convert';

import 'package:dsh_client/dsh_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;

import 'sync_state.dart' show syncControllerProvider;
import 'providers_state.dart' show providerBackendProvider;

/// Route id for the primary platform provider (matches providerRoutePattern).
const platformAiRoute = 'dshp-platform-ai';

class AiConfig {
  const AiConfig({
    required this.id,
    required this.name,
    required this.enabled,
    required this.relayEnabled,
    required this.protocol,
    required this.baseUrl,
    required this.apiKey,
    required this.models,
    required this.defaultModel,
    required this.params,
  });

  final String id;
  final String name;
  final bool enabled;
  final bool relayEnabled;
  final String protocol;
  final String baseUrl;
  final String apiKey;
  final List<String> models;
  final String defaultModel;
  final Map<String, dynamic> params;

  bool get relay => relayEnabled;

  static AiConfig fromJson(Map m) => AiConfig(
        id: (m['id'] as String?) ?? 'cfg',
        name: (m['name'] as String?) ?? '',
        enabled: m['enabled'] == true,
        relayEnabled: m['relayEnabled'] != false,
        protocol: (m['protocol'] as String?) ?? 'openai-completions',
        baseUrl: (m['baseUrl'] as String?) ?? '',
        apiKey: (m['apiKey'] as String?) ?? '',
        models: [
          for (final x in (m['models'] is List ? m['models'] as List : const []))
            if (x is String) x
            else if (x is Map && x['id'] is String) x['id'] as String
        ].where((s) => s.isNotEmpty).toList(),
        defaultModel: (m['defaultModel'] as String?) ?? '',
        params: m['params'] is Map ? Map<String, dynamic>.from(m['params'] as Map) : {},
      );
}

class PlatformAiState {
  const PlatformAiState({
    this.enabled = false,
    this.autoMode = false,
    this.configs = const [],
    this.credits = 0,
    this.perRequest = 1,
    this.busy = false,
    this.error,
  });

  final bool enabled;
  final bool autoMode;
  final List<AiConfig> configs;
  final int credits;
  final int perRequest;
  final bool busy;
  final String? error;

  PlatformAiState copyWith({
    bool? enabled,
    bool? autoMode,
    List<AiConfig>? configs,
    int? credits,
    int? perRequest,
    bool? busy,
    Object? error = _sentinel,
  }) =>
      PlatformAiState(
        enabled: enabled ?? this.enabled,
        autoMode: autoMode ?? this.autoMode,
        configs: configs ?? this.configs,
        credits: credits ?? this.credits,
        perRequest: perRequest ?? this.perRequest,
        busy: busy ?? this.busy,
        error: identical(error, _sentinel) ? this.error : (error as String?),
      );
}

const _sentinel = Object();

final platformAiProvider = NotifierProvider<PlatformAiController, PlatformAiState>(PlatformAiController.new);

class PlatformAiController extends Notifier<PlatformAiState> {
  @override
  PlatformAiState build() => const PlatformAiState();

  Uri _uri(String path) {
    final base = ref.read(syncControllerProvider).baseUrl;
    return Uri.parse('${base.replaceFirst(RegExp(r'/+$'), '')}$path');
  }

  /// Fetch the platform AI config using the signed-in sync account token.
  Future<void> refresh() async {
    final account = ref.read(syncControllerProvider).account;
    if (account == null) {
      state = state.copyWith(error: '请先登录平台账号。', configs: const []);
      return;
    }
    state = state.copyWith(busy: true, error: null);
    try {
      final res = await http.get(_uri('/api/ai/config'), headers: {
        'authorization': 'Bearer ${account.token}',
        'accept': 'application/json',
      }).timeout(const Duration(seconds: 15));
      if (res.statusCode != 200) {
        state = state.copyWith(busy: false, error: '读取 AI 配置失败（${res.statusCode}）。');
        return;
      }
      final decoded = jsonDecode(res.body) as Map;
      final raw = decoded['configs'];
      final list = <AiConfig>[];
      if (raw is List) {
        for (final c in raw) {
          if (c is Map) list.add(AiConfig.fromJson(c));
        }
      }
      final credits = decoded['credits'];
      final perReq = decoded['perRequest'];
      state = state.copyWith(
        busy: false,
        enabled: decoded['enabled'] == true,
        autoMode: decoded['autoMode'] == true,
        configs: list,
        credits: credits is num ? credits.toInt() : 0,
        perRequest: perReq is num ? perReq.toInt() : 1,
        error: null,
      );
      // 配置拉取成功后自动同步线路：既能在升级后纠正旧的 query 式中转地址，
      // 也能让新账号登录后无需手动点一次"启用"就能在模型列表里看到平台 AI。
      if (state.enabled && state.configs.isNotEmpty) {
        await _apply(silent: true);
      }
    } catch (e) {
      state = state.copyWith(busy: false, error: '连接失败：$e');
    }
  }

  /// Create/update platform provider(s) on the engine. Each enabled config
  /// becomes its own provider so the user can switch (Auto = try all). In relay
  /// mode all point at the gateway with the platform token as key.
  Future<void> enable() => _apply(silent: false);

  Future<void> _apply({required bool silent}) async {
    final account = ref.read(syncControllerProvider).account;
    if (account == null) {
      if (!silent) state = state.copyWith(error: '请先登录平台账号。');
      return;
    }
    final backend = ref.read(providerBackendProvider);
    if (backend == null) {
      if (!silent) state = state.copyWith(error: '引擎未连接。');
      return;
    }
    final usable = state.configs.where((c) => c.enabled).toList();
    if (usable.isEmpty) {
      if (!silent) state = state.copyWith(error: '平台 AI 暂未开放。');
      return;
    }
    if (!silent) state = state.copyWith(busy: true, error: null);
    try {
      final origin = ref.read(syncControllerProvider).baseUrl.replaceFirst(RegExp(r'/+$'), '');
      final current = await backend.read();
      final existing = {for (final p in current?.profiles ?? const <ProviderProfile>[]) p.route};

      for (var i = 0; i < usable.length; i++) {
        final c = usable[i];
        final protocol = ProviderApi.fromWire(c.protocol) ?? ProviderApi.openaiCompletions;
        final route = i == 0 ? platformAiRoute : '$platformAiRoute-$i';
        // 优先用服务端下发的路径式中转地址（/api/ai/relay/<id>）。
        // 引擎会在 baseURL 后追加 /chat/completions 之类的路径段，
        // 若把线路 id 放在 query 上会被拼坏，导致中转找不到线路。
        final relayPath = '/api/ai/relay/${Uri.encodeComponent(c.id)}';
        final baseUrl = c.relay
            ? (c.baseUrl.isNotEmpty && !c.baseUrl.contains('?'))
                ? c.baseUrl
                : '$origin$relayPath'
            : c.baseUrl;
        final key = c.relay ? account.token : c.apiKey;
        final models = c.models.isEmpty
            ? [ProviderModelSpec(id: c.defaultModel.isNotEmpty ? c.defaultModel : 'default')]
            : [for (final m in c.models) ProviderModelSpec(id: m)];
        final keyRef = deriveProviderKeyRef(route);
        if (existing.contains(route)) {
          await backend.update(route,
              displayName: '平台 AI · ${c.name.isNotEmpty ? c.name : c.id}',
              api: protocol,
              baseUrl: baseUrl,
              apiKeyEnv: key.isEmpty ? null : keyRef,
              models: models);
        } else {
          await backend.create(ProviderProfile(
            route: route,
            displayName: '平台 AI · ${c.name.isNotEmpty ? c.name : c.id}',
            api: protocol.wire,
            baseUrl: baseUrl,
            apiKeyEnv: key.isEmpty ? null : keyRef,
            models: models,
          ));
        }
        if (key.isNotEmpty) await backend.storeKey(keyRef, key);
      }
      state = state.copyWith(busy: false, enabled: true, error: null);
    } catch (e) {
      state = state.copyWith(busy: false, error: silent ? null : '启用失败：$e');
    }
  }
}
