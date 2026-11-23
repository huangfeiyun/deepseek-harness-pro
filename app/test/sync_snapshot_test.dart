import 'package:deepseek_harness/state/provider_backend.dart';
import 'package:deepseek_harness/state/provider_keys.dart';
import 'package:deepseek_harness/sync/snapshot.dart';
import 'package:dsh_client/dsh_client.dart';
import 'package:flutter_test/flutter_test.dart';

class _FakeBackend implements ProviderBackend {
  _FakeBackend(this.settings);

  ProviderSettings? settings;
  final created = <ProviderProfile>[];
  final updated = <String>[];
  final stored = <String, String>{};

  @override
  bool get isLocal => true;

  @override
  String get hostLabel => 'test';

  @override
  Stream<void> get changes => const Stream<void>.empty();

  @override
  Future<ProviderSettings?> read() async => settings;

  @override
  Future<Map<String, CredentialStatus>> credentials(List<String> refs) async => {
    for (final ref in refs) ref: const CredentialStatus(configured: false, writable: true),
  };

  @override
  Future<Set<String>> registeredRoutes() async => const {};

  @override
  Future<Map<String, String>> diagnostics() async => const {};

  @override
  Future<ProviderSettings> create(ProviderProfile profile) async {
    created.add(profile);
    settings = ProviderSettings(profiles: [...?settings?.profiles, profile], revision: 2);
    return settings!;
  }

  @override
  Future<ProviderSettings> update(
    String id, {
    String? displayName,
    ProviderApi? api,
    String? baseUrl,
    String? apiKeyEnv,
    List<ProviderModelSpec>? models,
    Map<String, String>? headers,
    int? expectedRevision,
  }) async {
    updated.add(id);
    return settings!;
  }

  @override
  Future<void> storeKey(String ref, String key) async => stored[ref] = key;

  @override
  Future<void> clearKey(String ref) async => stored.remove(ref);

  @override
  Future<ProviderSettings> remove(String id, {int? expectedRevision}) => throw UnimplementedError();

  @override
  Future<ProviderSettings> setModelOverride(
    String route,
    String modelId,
    ModelOverride override, {
    int? expectedRevision,
  }) => throw UnimplementedError();

  @override
  Future<ProviderSettings> clearModelOverride(
    String route,
    String modelId, {
    bool last = false,
    int? expectedRevision,
  }) => throw UnimplementedError();

  @override
  Future<List<DiscoveredModel>> discover({
    String? provider,
    String? baseUrl,
    ProviderApi? api,
    String? apiKey,
    Map<String, String>? headers,
  }) => throw UnimplementedError();
}

class _FakeVault implements ProviderKeyVault {
  _FakeVault([Map<String, String>? initial]) : values = {...?initial};

  final Map<String, String> values;

  @override
  Future<Map<String, String>> readAll() async => {...values};

  @override
  Future<void> write(String id, String key) async => values[id] = key;

  @override
  Future<void> delete(String id) async => values.remove(id);
}

void main() {
  test('collect carries profiles, keys and the DeepSeek key', () async {
    final backend = _FakeBackend(
      const ProviderSettings(
        revision: 1,
        profiles: [
          ProviderProfile(
            route: 'custom-gw',
            displayName: 'Gateway',
            api: 'openai-completions',
            baseUrl: 'https://api.example.com',
            apiKeyEnv: 'CUSTOM_GW_API_KEY',
          ),
        ],
      ),
    );
    final snapshot = await SyncSnapshot.collect(
      backend,
      _FakeVault({'custom-gw': 'sk-test'}),
      deepseekKey: 'sk-deepseek',
    );

    expect(snapshot['schema'], SyncSnapshot.schema);
    expect(snapshot['providers'], [
      {
        'route': 'custom-gw',
        'displayName': 'Gateway',
        'api': 'openai-completions',
        'baseURL': 'https://api.example.com',
        'apiKeyEnv': 'CUSTOM_GW_API_KEY',
        'models': <Object?>[],
      },
    ]);
    expect(snapshot['keys'], {'custom-gw': 'sk-test'});
    expect(snapshot['deepseekApiKey'], 'sk-deepseek');
  });

  test('apply creates providers, keeps keys and heals the engine', () async {
    final backend = _FakeBackend(null);
    final vault = _FakeVault();
    final result = await SyncSnapshot.apply(
      {
        'schema': 1,
        'providers': [
          {
            'route': 'custom-gw',
            'displayName': 'Gateway',
            'api': 'openai-completions',
            'baseURL': 'https://api.example.com',
            'apiKeyEnv': 'CUSTOM_GW_API_KEY',
            'models': [
              {'id': 'm1'},
            ],
          },
          {'route': 'bad route', 'api': 'openai-completions'},
        ],
        'keys': {'custom-gw': 'sk-test'},
        'deepseekApiKey': 'sk-deepseek',
      },
      backend,
      vault,
    );

    expect(result.providers, 1);
    expect(result.keys, 1);
    expect(result.failures, 0);
    expect(result.deepseekApiKey, 'sk-deepseek');
    expect(backend.created.single.route, 'custom-gw');
    expect(vault.values, {'custom-gw': 'sk-test'});
    expect(backend.stored, {'CUSTOM_GW_API_KEY': 'sk-test'});
  });
}
