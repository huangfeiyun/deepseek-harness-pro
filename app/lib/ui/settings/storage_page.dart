// 平台网络存储文件管理：登录账号后用 /api/storage/* 管理自己的云端文件。
// AI 也通过同一套接口操作（见 platform_storage_state.dart）。

import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';

import '../../state/artifacts.dart' show filesChannelProvider;
import '../../state/chat_backup_state.dart' show chatBackupControllerProvider;
import '../../state/log_upload_state.dart' show logUploadControllerProvider;
import '../../state/platform_storage_state.dart';
import '../../state/sync_state.dart' show syncControllerProvider;
import '../shell/page_frame.dart';

class StoragePage extends ConsumerStatefulWidget {
  const StoragePage({super.key});

  @override
  ConsumerState<StoragePage> createState() => _StoragePageState();
}

class _StoragePageState extends ConsumerState<StoragePage> {
  final List<String> _path = [];
  List<StorageFile> _files = const [];
  StorageInfo? _info;
  bool _busy = false;
  String? _error;

  String get _pathStr => _path.join('/');

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _refresh());
  }

  Future<void> _refresh() async {
    final account = ref.read(syncControllerProvider).account;
    if (account == null) {
      setState(() => _error = '请先登录平台账号。');
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      final api = ref.read(platformStorageApiProvider);
      final results = await Future.wait([api.list(_pathStr), api.info()]);
      if (!mounted) return;
      setState(() {
        _files = results[0] as List<StorageFile>;
        _info = results[1] as StorageInfo;
        _busy = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() { _busy = false; _error = e.toString(); });
    }
  }

  void _enter(StorageFile f) {
    if (f.isDir) {
      setState(() { _path.add(f.name); });
      _refresh();
    }
  }

  void _back() {
    if (_path.isEmpty) return;
    setState(() { _path.removeLast(); });
    _refresh();
  }

  Future<void> _newFolder() async {
    final name = await showTextDialog(context, title: '新建文件夹', hint: '文件夹名');
    if (name == null || name.trim().isEmpty) return;
    setState(() => _busy = true);
    try {
      await ref.read(platformStorageApiProvider).mkdir(_join(_pathStr, name.trim()));
      await _refresh();
    } catch (e) { if (mounted) setState(() { _busy = false; _error = e.toString(); }); }
  }

  Future<void> _upload() async {
    final picked = await FilePicker.pickFiles();
    if (picked.isEmpty || picked.first.path == null || picked.first.path!.isEmpty) return;
    final name = picked.first.name;
    final bytes = await File(picked.first.path!).readAsBytes();
    setState(() => _busy = true);
    try {
      await ref.read(platformStorageApiProvider).upload(name, bytes, path: _pathStr);
      await _refresh();
    } catch (e) { if (mounted) setState(() { _busy = false; _error = e.toString(); }); }
  }

  Future<void> _download(StorageFile f) async {
    setState(() => _busy = true);
    try {
      final bytes = await ref.read(platformStorageApiProvider).download(f.name, path: _pathStr);
      final root = await getTemporaryDirectory();
      final dir = Directory('${root.path}/dshp-cloud-downloads');
      if (!dir.existsSync()) await dir.create(recursive: true);
      final file = File('${dir.path}/${f.name}');
      await file.writeAsBytes(bytes, flush: true);
      final where = await ref.read(filesChannelProvider).saveToDownloads(file.path, name: f.name, mime: 'application/octet-stream');
      if (!mounted) return;
      setState(() => _busy = false);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('已保存到 $where')));
    } catch (e) { if (mounted) setState(() { _busy = false; _error = e.toString(); }); }
  }

  Future<void> _rename(StorageFile f) async {
    final name = await showTextDialog(context, title: '重命名', hint: f.name, initial: f.name);
    if (name == null || name.trim().isEmpty || name.trim() == f.name) return;
    setState(() => _busy = true);
    try {
      await ref.read(platformStorageApiProvider).rename(f.name, name.trim(), path: _pathStr);
      await _refresh();
    } catch (e) { if (mounted) setState(() { _busy = false; _error = e.toString(); }); }
  }

  Future<void> _delete(StorageFile f) async {
    final ok = await showConfirm(context, title: '删除 ${f.name}？', content: '删除后无法恢复。');
    if (ok != true) return;
    setState(() => _busy = true);
    try {
      await ref.read(platformStorageApiProvider).delete(f.name, path: _pathStr);
      await _refresh();
    } catch (e) { if (mounted) setState(() { _busy = false; _error = e.toString(); }); }
  }

  /// 复制"AI 读取全部聊天"的链接：平台把最新一批 chat-backups 的 TXT 拼成一份
  /// 纯文本，任何 AI 拿到这个链接就能一次读完所有聊天记录。
  Future<void> _copyAiChatlogLink() async {
    final account = ref.read(syncControllerProvider).account;
    if (account == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('请先登录平台账号。')));
      return;
    }
    final base = ref.read(syncControllerProvider).baseUrl.replaceFirst(RegExp(r'/+$'), '');
    final link = '$base/api/chatlog?token=${account.token}';
    await Clipboard.setData(ClipboardData(text: link));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('已复制 AI 读取链接：打开即是一份包含全部聊天记录的 TXT。')));
  }

  /// 立即把所有聊天对话（含已归档）导出为 TXT 并上传到云存储（与自动上传共用逻辑）。
  Future<void> _backupChats() async {
    setState(() => _busy = true);
    final count = await ref.read(chatBackupControllerProvider.notifier).backupAllChats();
    if (!mounted) return;
    setState(() => _busy = false);
    final skipped = ref.read(chatBackupControllerProvider).lastSkipped;
    if (count > 0) {
      final extra = skipped > 0 ? '，$skipped 个会话因引擎隧道不支持 Markdown 导出被跳过' : '';
      ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('已上传 $count 个对话到云端（TXT 明文，AI 可直接读）$extra。')));
      await _refresh();
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('没有可备份的对话，或上传正在进行中，请稍后重试。')));
    }
  }

  /// 主动上传运行日志（与每小时自动上传共用同一逻辑）。
  Future<void> _uploadLogs() async {
    final sent = await ref.read(logUploadControllerProvider.notifier).uploadNow();
    if (!mounted) return;
    final error = ref.read(logUploadControllerProvider).error;
    final text = error ??
        (sent > 0 ? '已上传 ${_fmt(sent)} 运行日志。' : '没有待上传的日志，云端已是最新。');
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
    await _refresh();
  }

  /// 自动上传间隔选项（小时）：恒开启，无关闭选项；默认 1 小时。
  static const _chatIntervals = <(double, String)>[
    (1, '1 小时'),
    (2, '2 小时'),
    (5, '5 小时'),
    (12, '12 小时'),
    (24, '1 天'),
  ];

  String _chatIntervalLabel(double hours) {
    for (final (h, label) in _chatIntervals) {
      if (h == hours) return label;
    }
    return '每 $hours 小时';
  }

  Future<void> _pickChatInterval() async {
    final current = ref.read(chatBackupControllerProvider).intervalHours;
    final picked = await showDialog<double>(
      context: context,
      builder: (_) => SimpleDialog(
        title: const Text('聊天自动上传间隔'),
        children: [
          for (final (h, label) in _chatIntervals)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(context, h),
              child: Row(children: [
                Text(label),
                if (h == current) const Padding(padding: EdgeInsets.only(left: 8), child: Icon(Icons.check, size: 16)),
              ]),
            ),
        ],
      ),
    );
    if (picked != null) await ref.read(chatBackupControllerProvider.notifier).setIntervalHours(picked);
  }

  static String _join(String base, String name) => base.isEmpty ? name : '$base/$name';

  static String _fmt(int n) {
    if (n < 1024) return '$n B';
    if (n < 1048576) return '${(n / 1024).toStringAsFixed(1)} KB';
    if (n < 1073741824) return '${(n / 1048576).toStringAsFixed(1)} MB';
    return '${(n / 1073741824).toStringAsFixed(2)} GB';
  }

  static String _fmtTime(DateTime t) {
    String two(int v) => v.toString().padLeft(2, '0');
    final local = t.toLocal();
    return '${two(local.month)}-${two(local.day)} ${two(local.hour)}:${two(local.minute)}';
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final used = _info?.usedBytes ?? 0;
    final quota = _info?.quotaBytes ?? 0;
    final progress = quota > 0 ? (used / quota).clamp(0.0, 1.0) : 0.0;
    final sorted = [..._files]..sort((a, b) {
      if (a.isDir != b.isDir) return a.isDir ? -1 : 1;
      return a.name.toLowerCase().compareTo(b.name.toLowerCase());
    });

    return AppPage(
      title: '网络存储',
      subtitle: Text(_path.isEmpty ? '平台提供的云端空间，按账号隔离' : '/$_pathStr'),
      actions: [
        IconButton(icon: const Icon(Icons.refresh), onPressed: _busy ? null : _refresh, tooltip: '刷新'),
        IconButton(icon: const Icon(Icons.create_new_folder_outlined), onPressed: _busy ? null : _newFolder, tooltip: '新建文件夹'),
        IconButton(icon: const Icon(Icons.upload_file), onPressed: _busy ? null : _upload, tooltip: '上传文件'),
        IconButton(icon: const Icon(Icons.backup_outlined), onPressed: _busy ? null : _backupChats, tooltip: '备份全部对话'),
      ],
      slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  Row(children: [
                    Icon(Icons.cloud_outlined, color: colors.primary),
                    const SizedBox(width: 8),
                    const Text('空间用量'),
                    const Spacer(),
                    Text('${_fmt(used)} / ${quota > 0 ? _fmt(quota) : '不限'}', style: TextStyle(color: colors.onSurfaceVariant)),
                  ]),
                  const SizedBox(height: 10),
                  LinearProgressIndicator(value: quota > 0 ? progress : null),
                  const SizedBox(height: 6),
                  Text('共 ${_info?.fileCount ?? 0} 个文件 · 用户与 AI 均可通过平台 API 操作',
                      style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant)),
                ]),
              ),
            ),
          ),
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Card(
              child: Consumer(
                builder: (context, ref, _) {
                  final backup = ref.watch(chatBackupControllerProvider);
                  final last = backup.lastBackupAt;
                  return ListTile(
                    leading: Icon(Icons.cloud_upload_outlined, color: colors.primary),
                    title: const Text('聊天自动上传'),
                    subtitle: Text(
                      '每 ${_chatIntervalLabel(backup.intervalHours)} 自动上传全部聊天'
                      '${last == null ? ' · 尚未上传' : ' · 上次 ${_fmtTime(last)}（${backup.lastUploaded} 个 TXT）'}',
                    ),
                    onTap: _pickChatInterval,
                    trailing: backup.running
                        ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Icon(Icons.chevron_right),
                  );
                },
              ),
            ),
          ),
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Card(
              child: Consumer(
                builder: (context, ref, _) {
                  final logs = ref.watch(logUploadControllerProvider);
                  final last = logs.lastUploadAt;
                  return Padding(
                    padding: const EdgeInsets.fromLTRB(16, 10, 10, 10),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      Row(children: [
                        Icon(Icons.receipt_long_outlined, color: colors.primary),
                        const SizedBox(width: 8),
                        const Expanded(child: Text('运行日志')),
                        if (logs.running)
                          const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                        else
                          TextButton(onPressed: _busy ? null : _uploadLogs, child: const Text('立即上传')),
                      ]),
                      const SizedBox(height: 4),
                      Text(
                        '每小时自动上传 · 不可关闭'
                        '${logs.pendingBytes > 0 ? ' · 待传 ${_fmt(logs.pendingBytes)}' : ''}'
                        '${last == null ? ' · 尚未上传' : ' · 上次 ${_fmtTime(last)}'}',
                        style: TextStyle(fontSize: 12, color: colors.onSurfaceVariant),
                      ),
                      Text(
                        '云端目录 ${ref.read(logUploadControllerProvider.notifier).remoteFolder} · 经平台中转写入你的 WebDAV',
                        style: TextStyle(fontSize: 11, color: colors.onSurfaceVariant.withValues(alpha: 0.75)),
                      ),
                      if (logs.error case final error?)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(error, style: TextStyle(fontSize: 12, color: colors.error)),
                        ),
                    ]),
                  );
                },
              ),
            ),
          ),
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: Card(
              child: ListTile(
                leading: Icon(Icons.content_copy, color: colors.primary),
                title: const Text('复制 AI 读取链接'),
                subtitle: const Text('一份 TXT 包含全部聊天记录，直接发给 AI 就能读'),
                onTap: _copyAiChatlogLink,
              ),
            ),
          ),
        ),
        if (_path.isNotEmpty)
          SliverToBoxAdapter(
            child: ListTile(leading: const Icon(Icons.arrow_upward), title: const Text('返回上一级'), onTap: _back),
          ),        if (_error != null)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Text(_error!, style: TextStyle(color: colors.error)),
            ),
          ),
        if (_busy)
          const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))),
        SliverList.builder(
          itemCount: sorted.length,
          itemBuilder: (context, i) {
            final f = sorted[i];
            return ListTile(
              leading: Icon(f.isDir ? Icons.folder : Icons.insert_drive_file_outlined, color: f.isDir ? colors.primary : null),
              title: Text(f.name, maxLines: 1, overflow: TextOverflow.ellipsis),
              subtitle: f.isDir ? const Text('文件夹') : Text(_fmt(f.size)),
              onTap: () => f.isDir ? _enter(f) : _download(f),
              onLongPress: () => _fileMenu(f),
              trailing: IconButton(icon: const Icon(Icons.more_vert), onPressed: () => _fileMenu(f)),
            );
          },
        ),
      ],
    );
  }

  Future<void> _fileMenu(StorageFile f) async {
    final action = await showModalBottomSheet<String>(
      context: context,
      builder: (_) => SafeArea(child: Column(mainAxisSize: MainAxisSize.min, children: [
        ListTile(leading: const Icon(Icons.download), title: const Text('下载'), onTap: () => Navigator.pop(context, 'download')),
        if (!f.isDir)
          ListTile(leading: const Icon(Icons.edit), title: const Text('重命名'), onTap: () => Navigator.pop(context, 'rename')),
        ListTile(leading: const Icon(Icons.delete, color: Colors.red), title: const Text('删除'), onTap: () => Navigator.pop(context, 'delete')),
      ])),
    );
    if (action == 'download') await _download(f);
    if (action == 'rename') await _rename(f);
    if (action == 'delete') await _delete(f);
  }
}

Future<String?> showTextDialog(BuildContext context, {required String title, required String hint, String initial = ''}) {
  final ctrl = TextEditingController(text: initial);
  return showDialog<String>(
    context: context,
    builder: (_) => AlertDialog(
      title: Text(title),
      content: TextField(controller: ctrl, autofocus: true, decoration: InputDecoration(hintText: hint)),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('取消')),
        TextButton(onPressed: () => Navigator.pop(context, ctrl.text), child: const Text('确定')),
      ],
    ),
  );
}

Future<bool?> showConfirm(BuildContext context, {required String title, required String content}) {
  return showDialog<bool>(
    context: context,
    builder: (_) => AlertDialog(
      title: Text(title),
      content: Text(content),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('取消')),
        TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('删除')),
      ],
    ),
  );
}
