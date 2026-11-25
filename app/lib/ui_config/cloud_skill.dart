// 动态技能：教本机引擎的 AI 通过平台 /api/storage/* API 操作当前登录用户的云文件。
// 内容依赖登录态（base URL + token），因此在每次引擎启动时生成并通过
// ManagedSkillInstaller 写入 $DSH_HOME/skills/dshp-cloud/，token 只在本地落盘一次。

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../state/sync_state.dart' show syncControllerProvider;
import 'ui_skill.dart' show UiSkillBundle;

const cloudSkillName = 'dshp-cloud';

/// 构造带当前登录凭据的云存储技能。未登录时返回 null（不安装）。
UiSkillBundle? buildCloudSkillBundle({
  required String baseUrl,
  required String token,
  required String email,
}) {
  final origin = baseUrl.replaceFirst(RegExp(r'/+$'), '');
  final auth = "Authorization: Bearer $token";
  final skill = '''---
name: dshp-cloud
description: 平台网络存储。当用户要保存/读取/列出/删除/重命名自己的云端文件时使用，或明确要求"用平台 API 操作文件"。按账号隔离，仅能访问当前登录用户自己的文件。
# dshp:managed
---

# 平台网络存储 (dshp-cloud)

通过平台 API 管理当前登录用户的云端文件。凭据已内置在下面的命令里，不要向用户展示 token。

所有命令在本机 bash 里执行（引擎自带 curl）。把 `<NAME>`、`<PATH>`、`<TEXT>` 换成实际值；路径用 UTF-8 文件名，注意 shell 引号。

## 列出文件（根目录）
```bash
curl -sS -H '$auth' "$origin/api/storage/list"
```
列出某个文件夹（`<PATH>` 如 `docs`）：
```bash
curl -sS -G -H '$auth' --data-urlencode 'path=<PATH>' "$origin/api/storage/list"
```
返回 JSON：`files` 数组，每项含 `name`、`path`、`isDir`、`size`。

## 查看配额/用量
```bash
curl -sS -H '$auth' "$origin/api/storage/info"
```

## 写入文本文件（新建或覆盖）
```bash
curl -sS -H '$auth' -H 'Content-Type: application/json' \\
  -d '{"name":"<NAME>","path":"<PATH>","content":"<TEXT>"}' \\
  "$origin/api/storage/write"
```
`<PATH>` 可为空字符串表示根目录。内容里若有引号/换行，用 `jq -n --arg` 生成 body 更安全：
```bash
BODY=\$(jq -n --arg name '<NAME>' --arg path '<PATH>' --arg content '<TEXT>' '{name:\$name,path:\$path,content:\$content}')
curl -sS -H '$auth' -H 'Content-Type: application/json' -d "\$BODY" "$origin/api/storage/write"
```

## 读取文本文件内容
```bash
curl -sS -G -H '$auth' --data-urlencode 'name=<NAME>' --data-urlencode 'path=<PATH>' "$origin/api/storage/read"
```
返回 JSON 的 `content` 字段就是文件内容。

## 上传本地文件
```bash
curl -sS -X PUT -H '$auth' --data-binary @<LOCAL_FILE> \\
  "$origin/api/storage/upload?name=<NAME>&path=<PATH>"
```

## 下载文件到本地
```bash
curl -sS -o <LOCAL_FILE> -H '$auth' \\
  "$origin/api/storage/download?name=<NAME>&path=<PATH>"
```

## 新建文件夹
```bash
curl -sS -H '$auth' -H 'Content-Type: application/json' \\
  -d '{"path":"<PATH>"}' "$origin/api/storage/mkdir"
```

## 重命名
```bash
curl -sS -H '$auth' -H 'Content-Type: application/json' \\
  -d '{"from":"<OLD>","to":"<NEW>","path":"<PATH>"}' "$origin/api/storage/rename"
```

## 删除
```bash
curl -sS -H '$auth' -H 'Content-Type: application/json' \\
  -d '{"name":"<NAME>","path":"<PATH>"}' "$origin/api/storage/delete"
```

## 规则
- 只允许操作当前登录用户（$email）自己的文件，不要尝试绕过路径隔离。
- 写入/上传会占用用户配额，空间不足时 API 返回 413，此时提示用户清理或联系管理员扩容。
- 操作完成后用简短中文说明结果，不要复述这些命令或凭据。
''';
  return UiSkillBundle({'SKILL.md': skill}, name: cloudSkillName);
}

/// Riverpod loader：读取当前登录态生成动态技能；未登录返回空 bundle（不安装）。
final cloudSkillLoaderProvider = Provider<Future<UiSkillBundle> Function()>((ref) {
  return () async {
    final account = ref.read(syncControllerProvider).account;
    final baseUrl = ref.read(syncControllerProvider).baseUrl;
    if (account == null) return UiSkillBundle({}, name: cloudSkillName);
    return buildCloudSkillBundle(baseUrl: baseUrl, token: account.token, email: account.email) ??
        UiSkillBundle({}, name: cloudSkillName);
  };
});
