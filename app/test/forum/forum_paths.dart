// The forum does not sit at the root of every base URL: the default base is
// `https://deepseek-harness-pro.huangfeiyun.cn/forum`, so its requests carry a
// `/forum` prefix while a user-supplied base (e.g. `https://forum.example`)
// carries none. Mocks that compare `request.url.path` must build the expected
// path from the base they are answering for, or they drift the moment the
// prefix changes.

import 'package:deepseek_harness/forum/forum_config.dart';

/// The path prefix of [base] without a trailing slash ('' when there is none).
String forumBasePrefix([String base = forumDefaultBaseUrl]) {
  final path = Uri.parse(base).path;
  return path.endsWith('/') ? path.substring(0, path.length - 1) : path;
}

/// A request path below [base]: `forumPath('/t/7.json')` → `/forum/t/7.json`
/// for the default base, `/t/7.json` for a base without a path component.
String forumPath(String path, {String base = forumDefaultBaseUrl}) => '${forumBasePrefix(base)}$path';
