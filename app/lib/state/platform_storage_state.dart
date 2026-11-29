/// 平台网络存储：登录平台账号后，用同一个 token 通过 /api/storage/* 操作
/// 自己的云端文件（按账号隔离）。用户手动操作与平台内置 AI 共用这套接口。
library;

import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;

import '../diagnostics/runtime_event_log.dart' show RtLog;
import 'sync_state.dart' show syncControllerProvider;

class StorageFile {
  const StorageFile({
    required this.name,
    required this.path,
    required this.isDir,
    required this.size,
    this.modified,
  });

  final String name;
  final String path;
  final bool isDir;
  final int size;
  final String? modified;

  static StorageFile fromJson(Map m) => StorageFile(
        name: (m['name'] as String?) ?? '',
        path: (m['path'] as String?) ?? '',
        isDir: m['isDir'] == true,
        size: (m['size'] as num?)?.toInt() ?? 0,
        modified: m['modified'] as String?,
      );
}

class StorageInfo {
  const StorageInfo({required this.quotaBytes, required this.usedBytes, required this.fileCount});
  final int quotaBytes;
  final int usedBytes;
  final int fileCount;

  static StorageInfo fromJson(Map m) => StorageInfo(
        quotaBytes: (m['quotaBytes'] as num?)?.toInt() ?? 0,
        usedBytes: (m['usedBytes'] as num?)?.toInt() ?? 0,
        fileCount: (m['fileCount'] as num?)?.toInt() ?? 0,
      );
}

class StorageException implements Exception {
  const StorageException(this.message);
  final String message;
  @override
  String toString() => message;
}

/// API 客户端：所有方法都要平台账号 token；未登录会抛 StorageException。
class PlatformStorageApi {
  PlatformStorageApi(this._ref);
  final Ref _ref;

  String get _base => _ref.read(syncControllerProvider).baseUrl.replaceFirst(RegExp(r'/+$'), '');

  Map<String, String> _headers() {
    final account = _ref.read(syncControllerProvider).account;
    if (account == null) throw const StorageException('请先登录平台账号。');
    return {'authorization': 'Bearer ${account.token}'};
  }

  Uri _uri(String path, [Map<String, String>? query]) =>
      Uri.parse('$_base$path').replace(queryParameters: query);

  Map<String, dynamic> _decode(http.Response res) {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      try {
        return jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
      } catch (_) {
        throw const StorageException('返回格式有误。');
      }
    }
    String msg = '请求失败 (${res.statusCode})';
    try {
      final m = jsonDecode(utf8.decode(res.bodyBytes));
      if (m is Map && m['message'] is String) msg = m['message'] as String;
    } catch (_) {}
    // 网络存储的失败几乎都来自平台/DAV 侧，把状态码与原始 message 落进运行日志。
    RtLog.w('storage', '${res.statusCode} $msg');
    throw StorageException(msg);
  }

  Future<StorageInfo> info() async {
    final res = await http.get(_uri('/api/storage/info'), headers: _headers());
    return StorageInfo.fromJson(_decode(res));
  }

  Future<List<StorageFile>> list(String path) async {
    final res = await http.get(_uri('/api/storage/list', {'path': path}), headers: _headers());
    final data = _decode(res);
    final raw = data['files'];
    if (raw is! List) return const [];
    return [for (final x in raw) if (x is Map) StorageFile.fromJson(x)];
  }

  Future<void> mkdir(String path) async {
    final res = await http.post(_uri('/api/storage/mkdir'),
        headers: {..._headers(), 'content-type': 'application/json'},
        body: jsonEncode({'path': path}));
    _decode(res);
  }

  Future<void> upload(String name, Uint8List bytes, {String path = ''}) async {
    final res = await http.put(_uri('/api/storage/upload', {'name': name, 'path': path}),
        headers: _headers(), body: bytes);
    _decode(res);
  }

  Future<Uint8List> download(String name, {String path = ''}) async {
    final res = await http.get(_uri('/api/storage/download', {'name': name, 'path': path}),
        headers: _headers());
    if (res.statusCode >= 200 && res.statusCode < 300) return res.bodyBytes;
    _decode(res);
    throw const StorageException('下载失败。');
  }

  Future<String> read(String name, {String path = ''}) async {
    final res = await http.get(_uri('/api/storage/read', {'name': name, 'path': path}),
        headers: _headers());
    final data = _decode(res);
    return (data['content'] as String?) ?? '';
  }

  Future<void> write(String name, String content, {String path = ''}) async {
    final res = await http.post(_uri('/api/storage/write'),
        headers: {..._headers(), 'content-type': 'application/json'},
        body: jsonEncode({'name': name, 'path': path, 'content': content}));
    _decode(res);
  }

  Future<void> delete(String name, {String path = ''}) async {
    final res = await http.post(_uri('/api/storage/delete'),
        headers: {..._headers(), 'content-type': 'application/json'},
        body: jsonEncode({'name': name, 'path': path}));
    _decode(res);
  }

  Future<void> rename(String from, String to, {String path = ''}) async {
    final res = await http.post(_uri('/api/storage/rename'),
        headers: {..._headers(), 'content-type': 'application/json'},
        body: jsonEncode({'from': from, 'to': to, 'path': path}));
    _decode(res);
  }
}

final platformStorageApiProvider = Provider<PlatformStorageApi>(
  (ref) => PlatformStorageApi(ref),
);
