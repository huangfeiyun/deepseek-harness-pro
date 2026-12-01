// 聊天记录自动上传：登录后按用户设置的间隔，把全部对话导出为 AI 可直接
// 读取的 TXT（Markdown 明文）上传到云空间 chat-backups/<日期>/。
// 恒开启、无关闭选项；默认 1 小时。
// 手动「立即上传全部聊天」与自动定时共用 backupAllChats()。

import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../secrets/secure_storage.dart';
import 'platform_storage_state.dart' show platformStorageApiProvider;
import 'session_export.dart' show sessionLogExporterProvider;
import 'sessions_state.dart' show sessionsProvider;
import 'sync_state.dart' show syncControllerProvider;

class ChatBackupState {
  const ChatBackupState({
    this.intervalHours = 1,
    this.running = false,
    this.lastBackupAt,
    this.lastUploaded = 0,
    this.lastSkipped = 0,
    this.error,
  });

  /// 自动上传间隔（小时）。恒 > 0，无关闭选项；默认 1。
  final double intervalHours;
  final bool running;
  final DateTime? lastBackupAt;

  /// 最近一次备份成功上传的会话数 / 因引擎隧道不支持而跳过的会话数。
  final int lastUploaded;
  final int lastSkipped;
  final String? error;

  ChatBackupState copyWith({
    double? intervalHours,
    bool? running,
    DateTime? lastBackupAt,
    bool clearLastBackup = false,
    int? lastUploaded,
    int? lastSkipped,
    String? error,
    bool clearError = false,
  }) =>
      ChatBackupState(
        intervalHours: intervalHours ?? this.intervalHours,
        running: running ?? this.running,
        lastBackupAt: clearLastBackup ? null : lastBackupAt ?? this.lastBackupAt,
        lastUploaded: lastUploaded ?? this.lastUploaded,
        lastSkipped: lastSkipped ?? this.lastSkipped,
        error: clearError ? null : error ?? this.error,
      );
}

final chatBackupControllerProvider =
    NotifierProvider<ChatBackupController, ChatBackupState>(ChatBackupController.new);

class ChatBackupController extends Notifier<ChatBackupState> {
  static const intervalKey = 'harness_chat_backup_interval_hours';
  static const lastAtKey = 'harness_chat_backup_last_at';

  final AppSecureStorage _storage = const AppSecureStorage();
  Timer? _timer;
  Timer? _startDelay;
  bool _inFlight = false;

  /// 非法/关闭值一律回退到默认 1 小时。无关闭选项。
  static double _validInterval(double? hours) =>
      hours != null && hours.isFinite && hours > 0 ? hours : 1.0;

  @override
  ChatBackupState build() {
    ref.onDispose(() {
      _timer?.cancel();
      _startDelay?.cancel();
    });
    // 账号变化（登录/退出）时重新安排定时器；未登录不执行上传。
    ref.listen<String?>(
      syncControllerProvider.select((s) => s.account?.token),
      (_, _) => _schedule(),
    );
    unawaited(_load());
    return const ChatBackupState();
  }

  Future<void> _load() async {
    String? raw;
    String? lastRaw;
    try {
      raw = await _storage.read(key: intervalKey);
      lastRaw = await _storage.read(key: lastAtKey);
    } catch (_) {}
    if (!ref.mounted) return;
    state = state.copyWith(
      intervalHours: _validInterval(double.tryParse(raw ?? '')),
      lastBackupAt: lastRaw == null ? null : DateTime.tryParse(lastRaw),
    );
    _schedule();
  }

  void _schedule() {
    _timer?.cancel();
    _startDelay?.cancel();
    final token = ref.read(syncControllerProvider).account?.token;
    if (token == null || token.isEmpty) return;
    final hours = _validInterval(state.intervalHours);
    final duration = Duration(milliseconds: (hours * 3600 * 1000).round());
    // 抖动：把首轮执行时间打散到间隔的前 25%，避免大量用户装 App 后
    // 同时触发上传形成"惊群"，冲击免费版 Worker/D1 额度。
    final jitterMs = (duration.inMilliseconds * 0.25 * (_jitterSeed())).round();
    _startDelay = Timer(Duration(milliseconds: jitterMs), () {
      if (!ref.mounted) return;
      if (ref.read(syncControllerProvider).account?.token == null) return;
      if (duration.inMilliseconds > 0) unawaited(backupAllChats(silent: true));
      _timer = Timer.periodic(duration, (_) {
        if (ref.mounted) unawaited(backupAllChats(silent: true));
      });
    });
  }

  /// 0.0~1.0 的伪随机种子，用微秒时间派生，避免引入 dart:math。
  double _jitterSeed() => (DateTime.now().microsecondsSinceEpoch % 1000000) / 1000000.0;

  Future<void> setIntervalHours(double hours) async {
    final v = _validInterval(hours);
    state = state.copyWith(intervalHours: v);
    _schedule();
    try {
      await _storage.write(key: intervalKey, value: v.toString());
    } catch (_) {}
  }

  /// 导出所有对话（含已归档）为 TXT 明文并上传到 chat-backups/<日期>/，
  /// 同时写一份 index.txt 索引（标题 / ID / 时间 / 文件名），方便 AI 与用户
  /// 一眼看清这批备份包含哪些聊天。返回成功上传的会话数。
  Future<int> backupAllChats({bool silent = false}) async {
    if (_inFlight) return 0;
    if (ref.read(syncControllerProvider).account == null) return 0;
    // 备份对象取"全部会话"（含归档），而不是抽屉里的可见列表。
    final sessions = ref.read(sessionsProvider.notifier).backupCandidates;
    final ids = sessions.map((s) => s.sessionId).where((id) => id.isNotEmpty).toList();
    if (ids.isEmpty) return 0;

    _inFlight = true;
    state = state.copyWith(running: true, clearError: true);
    try {
      final api = ref.read(platformStorageApiProvider);
      final now = DateTime.now();
      final stamp =
          '${now.year.toString().padLeft(4, '0')}${now.month.toString().padLeft(2, '0')}${now.day.toString().padLeft(2, '0')}-'
          '${now.hour.toString().padLeft(2, '0')}${now.minute.toString().padLeft(2, '0')}';
      final folder = 'chat-backups/$stamp';
      try {
        await api.mkdir(folder);
      } catch (_) {}
      final exporter = ref.read(sessionLogExporterProvider);
      final index = <String>[];
      // 同时攒一份整批打包文件 _all.txt。逐个会话上传对备份是好的（能单独看），
      // 但读取端要一个个取，几十个会话就是几十次往返；有打包文件时服务端一次
      // 就能拿全，快很多，也不受单次请求的取数上限约束。
      final bundle = StringBuffer()
        ..write('DeepSeek Harness Pro · 全部聊天记录\n\n')
        ..write('备份批次：$stamp\n')
        ..write('生成时间：${_fmtTime(now)}\n')
        ..write('说明：每个会话以「===== 会话 N：标题 =====」分隔，内容为 Markdown 明文，可直接阅读。\n');
      var done = 0;
      var skipped = 0;
      for (final s in sessions) {
        final id = s.sessionId;
        if (id.isEmpty) continue;
        try {
          // TXT 明文对话（Markdown）直接上传，AI 无需解压/解析 JSON 即可读取。
          final bytes = await exporter.exportTxtBytes(id);
          await api.upload('$id.txt', bytes, path: folder);
          done++;
          final title = s.title?.trim().isNotEmpty == true ? s.title!.trim() : id;
          final text = _cleanTranscript(utf8.decode(bytes, allowMalformed: true));
          bundle.write('\n\n===== 会话 $done：$title =====\n（$id.txt）\n\n${text.trim()}\n');
          index.add(
            '${done.toString().padLeft(2, '0')}. ${s.title?.trim().isNotEmpty == true ? s.title!.trim() : id}\n'
            '    ID: $id\n'
            '    更新: ${_fmtTime(s.updatedAt)}\n'
            '    文件: $id.txt',
          );
        } catch (_) {
          // relay 隧道下 /api/session.markdown 不可用：记下跳过数，不再完全静默。
          skipped++;
        }
      }
      if (done > 0) {
        final head = 'DeepSeek Harness Pro · 聊天记录索引\n'
            '备份时间：${_fmtTime(now)}\n'
            '会话数：$done\n'
            '目录：$folder\n\n';
        final body = utf8.encode('$head${index.join('\n\n')}\n');
        try {
          await api.upload('index.txt', body, path: folder);
        } catch (_) {}
        // 打包文件放最后传：中途失败也不会留下一个「看起来完整、其实缺会话」的包。
        try {
          await api.upload('_all.txt', utf8.encode(bundle.toString()), path: folder);
        } catch (_) {}
      }
      final at = DateTime.now();
      try {
        await _storage.write(key: lastAtKey, value: at.toIso8601String());
      } catch (_) {}
      if (ref.mounted) {
        state = state.copyWith(running: false, lastBackupAt: at, lastUploaded: done, lastSkipped: skipped);
      }
      return done;
    } catch (e) {
      if (ref.mounted) state = state.copyWith(running: false, error: silent ? null : e.toString());
      return 0;
    } finally {
      _inFlight = false;
    }
  }

  /// 去掉引擎导出开头的 "Session file: ```/root/.dsh/sessions/...```"。
  /// 那是运行环境的内部路径，既不属于对话内容，也不该出现在给 AI 读的文本里。
  static String _cleanTranscript(String text) {
    return text
        .replaceAll(RegExp(r'Session file:\s*\n+```[a-zA-Z]*\n[\s\S]*?```\n*'), '')
        .split('\n')
        .where((l) => !l.contains('/root/.dsh/') && !l.contains('.dsh/sessions'))
        .join('\n')
        .replaceAll(RegExp(r'\n{3,}'), '\n\n')
        .trim();
  }

  static String _fmtTime(DateTime t) {
    final l = t.toLocal();
    String two(int v) => v.toString().padLeft(2, '0');
    return '${l.year}-${two(l.month)}-${two(l.day)} ${two(l.hour)}:${two(l.minute)}';
  }
}
