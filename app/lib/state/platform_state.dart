// 平台信息 / 启动公告。
//
// 后台「软件配置」页保存公告与平台信息到 Worker 的 config，App 启动后从这里
// 拉取 /app-meta.json（公开、无需登录）。公告是否弹出由本地记住的「已看版本」
// 决定：同一版本按需只看一次，或每次启动都弹。拉取与记忆都是尽力而为——
// 离线、解析失败、无公告时静默跳过，绝不阻塞启动流程。
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../l10n/l10n.dart';
import 'app_info.dart';

/// 公告：后台配置的内容，字段与 Worker 的 /app-meta.json 对齐。
class PlatformAnnouncement {
  const PlatformAnnouncement({
    required this.enabled,
    required this.title,
    required this.body,
    required this.version,
    required this.oncePerVersion,
    required this.confirmText,
  });

  final bool enabled;
  final String title;
  final String body;
  final String version;
  final bool oncePerVersion;
  final String confirmText;

  bool get hasContent => body.trim().isNotEmpty || title.trim().isNotEmpty;

  String get displayTitle => title.trim().isEmpty ? appL10n.viewAnnouncementTitle : title.trim();
  String get displayConfirm => confirmText.trim().isEmpty ? appL10n.viewAnnouncementGotIt : confirmText.trim();

  static PlatformAnnouncement? fromJson(Object? raw) {
    if (raw is! Map) return null;
    String s(String k) {
      final v = raw[k];
      return v is String ? v : '';
    }

    return PlatformAnnouncement(
      enabled: raw['enabled'] == true,
      title: s('title'),
      body: s('body'),
      version: s('version').isEmpty ? '1' : s('version'),
      oncePerVersion: raw['oncePerVersion'] != false,
      confirmText: s('confirmText'),
    );
  }
}

/// 一次拉取的结果。公告为空或关闭时 [announcement] 为 null。
class PlatformMeta {
  const PlatformMeta({this.announcement, this.platformName, this.supportUrl, this.note});

  final PlatformAnnouncement? announcement;
  final String? platformName;
  final String? supportUrl;
  final String? note;
}

/// 拉取平台配置的纯函数（可注入测试）。使用 dart:io HttpClient，和项目里
/// 插件市场的实现保持一致；失败时抛出，由调用方静默吞掉。
typedef PlatformMetaFetcher = Future<PlatformMeta> Function(Uri url);

Future<PlatformMeta> fetchPlatformMeta(Uri url) async {
  final http = HttpClient()
    ..connectionTimeout = const Duration(seconds: 10)
    ..userAgent = 'dsh-app';
  try {
    final request = await http.getUrl(url);
    request.headers.set(HttpHeaders.acceptHeader, 'application/json');
    final response = await request.close().timeout(const Duration(seconds: 20));
    final body = await utf8.decoder.bind(response).join();
    if (response.statusCode != 200) {
      throw HttpException('app-meta HTTP ${response.statusCode}');
    }
    final decoded = jsonDecode(body);
    if (decoded is! Map) throw const FormatException('app-meta not an object');
    final ann = PlatformAnnouncement.fromJson(decoded['announcement']);
    final plat = decoded['platform'];
    String ps(String k) => plat is Map && plat[k] is String ? plat[k] as String : '';
    return PlatformMeta(
      announcement: ann != null && ann.enabled && ann.hasContent ? ann : null,
      platformName: ps('name').isEmpty ? null : ps('name'),
      supportUrl: ps('supportUrl').isEmpty ? null : ps('supportUrl'),
      note: ps('note').isEmpty ? null : ps('note'),
    );
  } finally {
    http.close(force: true);
  }
}

/// 注入点：默认打平台域名；测试可替换。
final platformMetaFetcherProvider = Provider<PlatformMetaFetcher>((ref) => fetchPlatformMeta);

final platformMetaUrlProvider = Provider<Uri>((ref) => Uri.parse('${AppInfo.syncBaseUrl}/app-meta.json'));

/// 启动拉取一次。缓存到内存，进程内只真正请求一次；[invalidate] 可强制刷新。
final platformMetaProvider = FutureProvider<PlatformMeta?>((ref) async {
  final fetcher = ref.read(platformMetaFetcherProvider);
  try {
    return await fetcher(ref.read(platformMetaUrlProvider));
  } catch (_) {
    return null;
  }
}, retry: (_, _) => null);

/// 记住用户看过的公告版本，用于「同一版本仅一次」。
final seenAnnouncementProvider = NotifierProvider<SeenAnnouncementController, String?>(SeenAnnouncementController.new);

class SeenAnnouncementController extends Notifier<String?> {
  static const _key = 'announcement.seen_version';

  @override
  String? build() {
    unawaited(_load());
    return null;
  }

  Future<void> _load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final value = prefs.getString(_key);
      if (value != null && value.isNotEmpty) state = value;
    } catch (_) {}
  }

  /// 返回该公告此刻是否应弹出，并（按频率）标记为已看。
  bool shouldShow(PlatformAnnouncement ann) {
    if (!ann.enabled || !ann.hasContent) return false;
    if (ann.oncePerVersion && state == ann.version) return false;
    state = ann.version;
    unawaited(_persist(ann.version));
    return true;
  }

  Future<void> _persist(String version) async {
    try {
      await (await SharedPreferences.getInstance()).setString(_key, version);
    } catch (_) {}
  }
}
