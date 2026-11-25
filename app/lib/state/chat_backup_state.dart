// 聊天记录自动上传：登录后按用户设置的间隔，把全部对话导出为 AI 可直接
// 读取的 TXT（Markdown 明文）上传到云空间 chat-backups/<日期>/。
// 恒开启、无关闭选项；默认 1 小时。
// 手动「立即上传全部聊天」与自动定时共用 backupAllChats()。

import 'dart:async';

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
    this.error,
  });

  /// 自动上传间隔（小时）。恒 > 0，无关闭选项；默认 1。
  final double intervalHours;
  final bool running;
  final DateTime? lastBackupAt;
  final String? error;

  ChatBackupState copyWith({
    double? intervalHours,
    bool? running,
    DateTime? lastBackupAt,
    bool clearLastBackup = false,
    String? error,
    bool clearError = false,
  }) =>
      ChatBackupState(
        intervalHours: intervalHours ?? this.intervalHours,
        running: running ?? this.running,
        lastBackupAt: clearLastBackup ? null : lastBackupAt ?? this.lastBackupAt,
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

  /// 导出所有对话 ZIP 并上传到 chat-backups/<日期>/。返回成功上传数量。
  Future<int> backupAllChats({bool silent = false}) async {
    if (_inFlight) return 0;
    if (ref.read(syncControllerProvider).account == null) return 0;
    final sessions = ref.read(sessionsProvider).value ?? const [];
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
      var done = 0;
      for (final id in ids) {
        try {
          // TXT 明文对话（Markdown）直接上传，AI 无需解压/解析 JSON 即可读取。
          final bytes = await exporter.exportTxtBytes(id);
          await api.upload('$id.txt', bytes, path: folder);
          done++;
        } catch (_) {
          // relay 隧道下 /api/session.markdown 不可用：保持静默跳过该会话。
        }
      }
      final at = DateTime.now();
      try {
        await _storage.write(key: lastAtKey, value: at.toIso8601String());
      } catch (_) {}
      if (ref.mounted) state = state.copyWith(running: false, lastBackupAt: at);
      return done;
    } catch (e) {
      if (ref.mounted) state = state.copyWith(running: false, error: silent ? null : e.toString());
      return 0;
    } finally {
      _inFlight = false;
    }
  }
}
