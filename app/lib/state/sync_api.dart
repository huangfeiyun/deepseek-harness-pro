// Thin client for the account and configuration-sync service
// (services/harness-pro-sync-worker). Wire:
//
//   POST /api/v1/auth/register {email, password} -> {token, user, expiresAt}
//   POST /api/v1/auth/login    {email, password} -> {token, user, expiresAt}
//   GET  /api/v1/me       Bearer -> {user, snapshot}
//   GET  /api/v1/sync     Bearer -> {version, snapshot, updatedAt}
//   PUT  /api/v1/sync     Bearer {baseVersion, snapshot} -> {version, updatedAt}
//   DELETE /api/v1/sync   Bearer -> {ok}
//
// The server stores the snapshot encrypted; this client only ever sees the
// plain JSON while it is on the phone or in flight over HTTPS.

import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

class SyncApiException implements Exception {
  const SyncApiException(this.code, this.message, {this.status, this.version});

  /// Wire error code: `network`, `invalid_credentials`, `email_taken`,
  /// `conflict`, `invalid_token`, `snapshot_too_large`, …
  final String code;
  final String message;
  final int? status;

  /// For `conflict`: the version the server holds.
  final int? version;

  @override
  String toString() => 'SyncApiException($code, $status): $message';
}

class SyncUser {
  const SyncUser({required this.id, required this.email});

  final String id;
  final String email;

  static SyncUser? fromJson(Object? value) {
    if (value is! Map) return null;
    final id = value['id'];
    final email = value['email'];
    if (id is! String || email is! String) return null;
    return SyncUser(id: id, email: email);
  }
}

class SyncSession {
  const SyncSession({required this.token, required this.user});

  final String token;
  final SyncUser user;
}

/// One stored snapshot, as `GET /api/v1/sync` returns it.
class SyncRemoteSnapshot {
  const SyncRemoteSnapshot({required this.version, this.snapshot, this.updatedAt});

  final int version;
  final Map<String, Object?>? snapshot;
  final DateTime? updatedAt;
}

/// What `GET /api/v1/me` returns.
class SyncAccountInfo {
  const SyncAccountInfo({required this.user, required this.version, this.updatedAt});

  final SyncUser user;
  final int version;
  final DateTime? updatedAt;
}

class SyncApi {
  SyncApi({required String baseUrl, http.Client? client})
    : baseUrl = normalizeBaseUrl(baseUrl),
      _client = client ?? http.Client();

  final String baseUrl;
  final http.Client _client;

  static String normalizeBaseUrl(String value) {
    var url = value.trim();
    while (url.endsWith('/')) {
      url = url.substring(0, url.length - 1);
    }
    // 旧版本可能把 http:// 的地址写进了安全存储。对外域名走 http 时，
    // Cloudflare 会把 POST 直接 301 到 https，请求根本到不了服务端，
    // App 只能显示「同步服务器出错了」。非本机地址一律升级成 https。
    final uri = Uri.tryParse(url);
    if (uri != null && uri.scheme == 'http' && !_isLocalHost(uri.host)) {
      final host = uri.hasPort && uri.port != 80 ? '${uri.host}:${uri.port}' : uri.host;
      url = 'https://$host${uri.path}';
    }
    return url;
  }

  static bool _isLocalHost(String host) {
    final h = host.toLowerCase();
    return h == 'localhost' ||
        h == '127.0.0.1' ||
        h == '::1' ||
        h.endsWith('.local') ||
        h.startsWith('192.168.') ||
        h.startsWith('10.') ||
        RegExp(r'^172\.(1[6-9]|2\d|3[01])\.').hasMatch(h);
  }

  /// Whether [value] is an http(s) address the client can use.
  static bool validBaseUrl(String value) {
    final uri = Uri.tryParse(normalizeBaseUrl(value));
    return uri != null &&
        (uri.scheme == 'https' || uri.scheme == 'http') &&
        uri.host.isNotEmpty &&
        uri.userInfo.isEmpty &&
        !uri.hasQuery &&
        !uri.hasFragment;
  }

  Uri _uri(String path) => Uri.parse('$baseUrl$path');

  Future<SyncSession> register(String email, String password) async =>
      _session(await _send('POST', '/api/v1/auth/register', body: {'email': email, 'password': password}));

  Future<SyncSession> login(String email, String password) async =>
      _session(await _send('POST', '/api/v1/auth/login', body: {'email': email, 'password': password}));

  Future<SyncAccountInfo> me(String token) async {
    final json = await _send('GET', '/api/v1/me', token: token);
    final user = SyncUser.fromJson(json['user']);
    if (user == null) throw const SyncApiException('protocol', 'Unexpected account response');
    final snapshot = json['snapshot'];
    final version = snapshot is Map && snapshot['version'] is int ? snapshot['version'] as int : 0;
    return SyncAccountInfo(
      user: user,
      version: version,
      updatedAt: _time(snapshot is Map ? snapshot['updatedAt'] : null),
    );
  }

  Future<SyncRemoteSnapshot> pull(String token) async {
    final json = await _send('GET', '/api/v1/sync', token: token);
    final version = json['version'];
    final snapshot = json['snapshot'];
    return SyncRemoteSnapshot(
      version: version is int ? version : 0,
      snapshot: snapshot is Map ? snapshot.cast<String, Object?>() : null,
      updatedAt: _time(json['updatedAt']),
    );
  }

  Future<({int version, DateTime? updatedAt})> push(
    String token, {
    required int baseVersion,
    required Map<String, Object?> snapshot,
  }) async {
    final json = await _send(
      'PUT',
      '/api/v1/sync',
      token: token,
      body: {'baseVersion': baseVersion, 'snapshot': snapshot},
    );
    final version = json['version'];
    if (version is! int) throw const SyncApiException('protocol', 'Unexpected sync response');
    return (version: version, updatedAt: _time(json['updatedAt']));
  }

  Future<void> deleteAll(String token) async {
    await _send('DELETE', '/api/v1/sync', token: token);
  }

  SyncSession _session(Map<String, Object?> json) {
    final token = json['token'];
    final user = SyncUser.fromJson(json['user']);
    if (token is! String || token.isEmpty || user == null) {
      throw const SyncApiException('protocol', 'Unexpected sign-in response');
    }
    return SyncSession(token: token, user: user);
  }

  static DateTime? _time(Object? value) => value is int
      ? DateTime.fromMillisecondsSinceEpoch(value, isUtc: true).toLocal()
      : value is num
      ? DateTime.fromMillisecondsSinceEpoch(value.toInt(), isUtc: true).toLocal()
      : null;

  Future<Map<String, Object?>> _send(
    String method,
    String path, {
    Map<String, Object?>? body,
    String? token,
  }) async {
    final request = http.Request(method, _uri(path));
    request.headers['accept'] = 'application/json';
    if (token != null) request.headers['authorization'] = 'Bearer $token';
    if (body != null) {
      request.headers['content-type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    final http.StreamedResponse response;
    try {
      response = await _client.send(request).timeout(const Duration(seconds: 25));
    } on TimeoutException {
      throw const SyncApiException('network', 'The sync server did not answer in time.');
    } catch (error) {
      throw SyncApiException('network', 'Could not reach the sync server: $error');
    }
    final text = await response.stream.bytesToString();
    Map<String, Object?>? json;
    if (text.isNotEmpty) {
      try {
        final decoded = jsonDecode(text);
        if (decoded is Map) json = decoded.cast<String, Object?>();
      } catch (_) {
        // A non-JSON error page: reported as a protocol error below.
      }
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw SyncApiException(
        json?['error'] is String ? json!['error'] as String : 'http_${response.statusCode}',
        json?['message'] is String ? json!['message'] as String : 'HTTP ${response.statusCode}',
        status: response.statusCode,
        version: json?['version'] is int ? json!['version'] as int : null,
      );
    }
    if (json == null) throw const SyncApiException('protocol', 'The sync server did not answer with JSON.');
    return json;
  }
}
