import 'dart:convert';

import 'package:deepseek_harness/state/sync_api.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  group('base url', () {
    test('normalizes trailing slashes and validates schemes', () {
      expect(SyncApi.normalizeBaseUrl(' https://sync.example.com/ '), 'https://sync.example.com');
      expect(SyncApi.validBaseUrl('https://sync.example.com'), isTrue);
      expect(SyncApi.validBaseUrl('http://127.0.0.1:8787'), isTrue);
      expect(SyncApi.validBaseUrl('sync.example.com'), isFalse);
      expect(SyncApi.validBaseUrl('ftp://sync.example.com'), isFalse);
      expect(SyncApi.validBaseUrl(''), isFalse);
      expect(SyncApi.validBaseUrl('https://user:pass@sync.example.com'), isFalse);
    });
  });

  test('register parses the session', () async {
    final api = SyncApi(
      baseUrl: 'https://sync.example.com',
      client: MockClient((request) async {
        expect(request.url.toString(), 'https://sync.example.com/api/v1/auth/register');
        expect(jsonDecode(request.body), {'email': 'a@example.com', 'password': 'password1'});
        return http.Response(
          jsonEncode({
            'token': 'token-1',
            'user': {'id': 'u1', 'email': 'a@example.com'},
            'expiresAt': 1794979797,
          }),
          201,
          headers: {'content-type': 'application/json'},
        );
      }),
    );
    final session = await api.register('a@example.com', 'password1');
    expect(session.token, 'token-1');
    expect(session.user.id, 'u1');
    expect(session.user.email, 'a@example.com');
  });

  test('login surfaces the wire error code', () async {
    final api = SyncApi(
      baseUrl: 'https://sync.example.com',
      client: MockClient(
        (_) async => http.Response(
          jsonEncode({'error': 'invalid_credentials', 'message': 'Wrong email or password.'}),
          401,
        ),
      ),
    );
    await expectLater(
      api.login('a@example.com', 'nope'),
      throwsA(
        isA<SyncApiException>()
            .having((e) => e.code, 'code', 'invalid_credentials')
            .having((e) => e.status, 'status', 401),
      ),
    );
  });

  test('pull returns the snapshot and version', () async {
    final api = SyncApi(
      baseUrl: 'https://sync.example.com/',
      client: MockClient((request) async {
        expect(request.url.toString(), 'https://sync.example.com/api/v1/sync');
        expect(request.headers['authorization'], 'Bearer token-1');
        return http.Response(
          jsonEncode({
            'version': 3,
            'snapshot': {
              'schema': 1,
              'keys': {'custom-gw': 'sk-test'},
            },
            'updatedAt': 1794979797000,
          }),
          200,
        );
      }),
    );
    final remote = await api.pull('token-1');
    expect(remote.version, 3);
    expect(remote.snapshot?['keys'], {'custom-gw': 'sk-test'});
  });

  test('push sends baseVersion and reports a conflict version', () async {
    var sent = <String, Object?>{};
    final api = SyncApi(
      baseUrl: 'https://sync.example.com',
      client: MockClient((request) async {
        sent = jsonDecode(request.body) as Map<String, Object?>;
        return http.Response(jsonEncode({'error': 'conflict', 'message': 'Conflict.', 'version': 4}), 409);
      }),
    );
    await expectLater(
      api.push('token-1', baseVersion: 2, snapshot: {'schema': 1, 'keys': <String, Object?>{}}),
      throwsA(
        isA<SyncApiException>()
            .having((e) => e.code, 'code', 'conflict')
            .having((e) => e.version, 'version', 4),
      ),
    );
    expect(sent['baseVersion'], 2);
    expect(sent['snapshot'], {'schema': 1, 'keys': <String, Object?>{}});
  });
}
