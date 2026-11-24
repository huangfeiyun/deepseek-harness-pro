// Runtime service-address configuration, delivered by the app owner's own
// backend. Every network-facing address in the app reads from here so it can be
// changed in the admin backend without shipping a new APK.
//
// The defaults below already point at the owner's server
// (deepseek-harness-pro.huangfeiyun.cn) so an offline/first launch never
// contacts the upstream official services. On launch we try to refresh from
// /app-config.json; a cached copy in SharedPreferences is used when offline.

import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

const _configUrl = String.fromEnvironment(
  'DSH_APP_CONFIG_URL',
  defaultValue: 'https://deepseek-harness-pro.huangfeiyun.cn/app-config.json',
);
const _cacheKey = 'dsh_remote_app_config_v1';

/// Owner's origin; used as the fallback for every address.
const ownerOrigin = 'https://deepseek-harness-pro.huangfeiyun.cn';

class AppConfig {
  AppConfig._();

  static final AppConfig instance = AppConfig._();

  Map<String, dynamic> _endpoints = const {};
  Map<String, dynamic> _flags = const {};
  bool _loaded = false;

  bool get loaded => _loaded;
  Map<String, dynamic> get endpoints => Map.unmodifiable(_endpoints);

  /// Fetch the config, falling back to the last cached copy. Never throws.
  Future<void> load() async {
    // 1. Load cache first so a slow/offline network still uses the last config.
    try {
      final prefs = await SharedPreferences.getInstance();
      final cached = prefs.getString(_cacheKey);
      if (cached != null && cached.isNotEmpty) {
        _apply(jsonDecode(cached) as Map<String, dynamic>);
      }
    } catch (_) {}

    // 2. Refresh from the server (best effort, short timeout).
    try {
      final response = await http
          .get(Uri.parse(_configUrl), headers: {'accept': 'application/json'})
          .timeout(const Duration(seconds: 8));
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body) as Map<String, dynamic>;
        if (data['enabled'] == true ||
            (data['endpoints'] is Map && (data['endpoints'] as Map).isNotEmpty)) {
          _apply(data);
          try {
            final prefs = await SharedPreferences.getInstance();
            await prefs.setString(_cacheKey, jsonEncode(data));
          } catch (_) {}
        }
      }
    } catch (_) {}

    _loaded = true;
  }

  void _apply(Map<String, dynamic> data) {
    if (data['endpoints'] is Map) {
      _endpoints = Map<String, dynamic>.from(data['endpoints'] as Map);
    }
    if (data['flags'] is Map) {
      _flags = Map<String, dynamic>.from(data['flags'] as Map);
    }
  }

  String _str(String key, String fallback) {
    final v = _endpoints[key];
    if (v is String && v.isNotEmpty) return v;
    return fallback;
  }

  List<String> _list(String key, List<String> fallback) {
    final v = _endpoints[key];
    if (v is List && v.isNotEmpty) {
      final out = v.whereType<String>().where((s) => s.isNotEmpty).toList();
      if (out.isNotEmpty) return out;
    }
    return fallback;
  }

  bool _flag(String key, bool fallback) {
    final v = _flags[key];
    return v is bool ? v : fallback;
  }

  // ---- Network-facing addresses (all default to the owner's server) ----
  String get updateManifest => _str('updateManifest', '$ownerOrigin/update.json');
  String get updateMirror => _str('updateMirror', ownerOrigin);
  String get usageEndpoint => _str('usage', '$ownerOrigin/api/usage/v1');
  String get forumBaseUrl => _str('forum', '$ownerOrigin/forum');
  String get shareHostOrigin => _str('shareHost', ownerOrigin);
  String get marketIndexUrl => _str('marketIndex', '$ownerOrigin/market/index.json');
  List<String> get marketBases => _list('marketBases', const ['$ownerOrigin/market/']);
  String get dshfindIndexUrl => _str('dshfindIndex', '$ownerOrigin/market/dsh-index.json');
  String get workshopOrigin => _str('workshopOrigin', ownerOrigin);
  String get relayServer => _str('relayServer', '$ownerOrigin/relay');
  String get remoteConsole => _str('remoteConsole', '$ownerOrigin/app');
  String get syncBaseUrl => _str('syncBaseUrl', ownerOrigin);
  List<String> get legacyShareLanding => _list('legacyShareLanding', const ['$ownerOrigin/share/']);
  String get authorGithubUrl => _str('authorGithubUrl', '$ownerOrigin/about');
  String get marketSubmitUrl => _str('marketSubmitUrl', '$ownerOrigin/market/submit');
  String get downloadLatest => _str('downloadLatest', '$ownerOrigin/download/apk');

  bool get usageEnabled => _flag('usageEnabled', true);
  bool get updatesEnabled => _flag('updatesEnabled', true);
}
