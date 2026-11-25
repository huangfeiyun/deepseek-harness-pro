// The configuration that travels to the platform account: custom provider
// profiles, their API keys (the same keys [ProviderKeyVault] keeps for
// self-heal) and the DeepSeek platform key. Everything is collected into one
// JSON object; the Worker encrypts it at rest.

import 'package:dsh_client/dsh_client.dart';

import '../state/provider_backend.dart';
import '../state/provider_keys.dart';

class SyncRestoreResult {
  const SyncRestoreResult({this.providers = 0, this.keys = 0, this.failures = 0, this.deepseekApiKey, this.settings});

  /// Provider profiles created or updated.
  final int providers;

  /// API keys written back to the local vault.
  final int keys;

  /// Providers the engine refused (the rest are still applied).
  final int failures;

  /// The DeepSeek platform key found in the snapshot, for the caller to put
  /// back through the settings notifier.
  final String? deepseekApiKey;

  /// Synced app preferences found in the snapshot, for the caller to apply.
  final Map<String, Object?>? settings;
}

abstract final class SyncSnapshot {
  /// Bumped only when the meaning of a field changes; readers ignore fields
  /// they do not know.
  static const schema = 2;

  /// The app settings key for the DeepSeek platform key.
  static const deepseekKeyField = 'deepseekApiKey';

  /// Synced app preferences (theme, toggles, text scale, etc.).
  static const settingsField = 'settings';

  static Future<Map<String, Object?>> collect(
    ProviderBackend backend,
    ProviderKeyVault vault, {
    String deepseekKey = '',
    Map<String, Object?> appSettings = const {},
  }) async {
    final settings = await backend.read();
    return {
      'schema': schema,
      'savedAt': DateTime.now().toUtc().toIso8601String(),
      'providers': [
        if (settings != null)
          for (final profile in settings.profiles) {'route': profile.route, ...profile.toJson()},
      ],
      'keys': await vault.readAll(),
      if (deepseekKey.isNotEmpty) deepseekKeyField: deepseekKey,
      if (appSettings.isNotEmpty) settingsField: appSettings,
    };
  }

  /// Writes [snapshot] into the connected engine and local vault. Unknown
  /// routes and malformed entries are skipped; a provider the engine refuses
  /// is counted in [SyncRestoreResult.failures] and does not abort the rest.
  static Future<SyncRestoreResult> apply(
    Map<String, Object?> snapshot,
    ProviderBackend backend,
    ProviderKeyVault vault,
  ) async {
    var providers = 0;
    var failures = 0;
    final settings = await backend.read();
    final rawProviders = snapshot['providers'];
    if (rawProviders is List) {
      for (final raw in rawProviders) {
        if (raw is! Map) continue;
        final map = raw.cast<String, dynamic>();
        final route = map['route'];
        if (route is! String || !providerRoutePattern.hasMatch(route)) continue;
        final data = Map<String, Object?>.from(map)..remove('route');
        final profile = ProviderProfile.fromJson(route, data);
        try {
          final existing = settings?.byRoute(route);
          if (existing == null) {
            await backend.create(profile);
          } else {
            await backend.update(
              route,
              displayName: profile.displayName,
              api: profile.protocol,
              baseUrl: profile.baseUrl,
              apiKeyEnv: profile.apiKeyEnv,
              models: profile.models,
              headers: profile.headers,
            );
          }
          providers += 1;
        } catch (_) {
          failures += 1;
        }
      }
    }
    var keys = 0;
    final rawKeys = snapshot['keys'];
    if (rawKeys is Map) {
      for (final entry in rawKeys.entries) {
        final id = entry.key;
        final key = entry.value;
        if (id is String && id.isNotEmpty && key is String && key.isNotEmpty) {
          await vault.write(id, key);
          keys += 1;
        }
      }
      if (keys > 0) await healProviderKeys(backend, vault);
    }
    final deepseek = snapshot[deepseekKeyField];
    final rawSettings = snapshot[settingsField];
    return SyncRestoreResult(
      providers: providers,
      keys: keys,
      failures: failures,
      deepseekApiKey: deepseek is String && deepseek.isNotEmpty ? deepseek : null,
      settings: rawSettings is Map ? rawSettings.cast<String, Object?>() : null,
    );
  }
}
