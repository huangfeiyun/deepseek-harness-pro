// The platform account and the configuration backup behind 设置 › 账号与同步.
//
// Signing in uploads this phone's provider profiles, their API keys and the
// DeepSeek platform key to services/harness-pro-sync-worker, so a reset or a new
// phone can restore them. The token lives in secure storage; the engine is the
// source of truth for what is uploaded.

import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../l10n/l10n.dart';
import '../diagnostics/runtime_event_log.dart' show RtLog;
import '../secrets/secure_storage.dart';
import '../sync/snapshot.dart';
import 'app_info.dart';
import 'provider_backend.dart';
import 'provider_keys.dart';
import 'providers_state.dart' show providerBackendProvider;
import 'settings_state.dart' show settingsProvider;
import 'sync_api.dart';

class SyncAccount {
  const SyncAccount({required this.email, required this.token});

  final String email;
  final String token;
}

class SyncState {
  const SyncState({
    required this.baseUrl,
    this.account,
    this.lastSyncAt,
    this.remoteVersion = 0,
    this.busy = false,
    this.loaded = false,
    this.backupIntervalHours = 24,
    this.error,
    this.notice,
  });

  final String baseUrl;
  final SyncAccount? account;
  final DateTime? lastSyncAt;
  final int remoteVersion;
  final bool busy;

  /// 自动备份间隔（小时）。恒 > 0，无关闭选项；每 N 小时把本地配置与设置同步到云端。默认 24（1 天）。
  final double backupIntervalHours;

  /// False until the saved session has been read.
  final bool loaded;
  final String? error;
  final String? notice;

  bool get signedIn => account != null;

  SyncState copyWith({
    String? baseUrl,
    SyncAccount? account,
    bool clearAccount = false,
    DateTime? lastSyncAt,
    bool clearLastSync = false,
    int? remoteVersion,
    bool? busy,
    bool? loaded,
    double? backupIntervalHours,
    String? error,
    bool clearError = false,
    String? notice,
    bool clearNotice = false,
  }) => SyncState(
    baseUrl: baseUrl ?? this.baseUrl,
    account: clearAccount ? null : account ?? this.account,
    lastSyncAt: clearLastSync ? null : lastSyncAt ?? this.lastSyncAt,
    remoteVersion: remoteVersion ?? this.remoteVersion,
    busy: busy ?? this.busy,
    loaded: loaded ?? this.loaded,
    backupIntervalHours: backupIntervalHours ?? this.backupIntervalHours,
    error: clearError ? null : error ?? this.error,
    notice: clearNotice ? null : notice ?? this.notice,
  );
}

final syncControllerProvider = NotifierProvider<SyncController, SyncState>(SyncController.new);

class SyncController extends Notifier<SyncState> {
  static const tokenKey = 'harness_sync_token';
  static const emailKey = 'harness_sync_email';
  static const baseUrlKey = 'harness_sync_base_url';
  static const lastSyncKey = 'harness_sync_last_at';
  static const backupIntervalKey = 'harness_sync_backup_interval_hours';

  final AppSecureStorage _storage = const AppSecureStorage();
  Timer? _debounce;
  Timer? _autoBackupTimer;
  Timer? _autoBackupStartDelay;
  StreamSubscription<void>? _changes;
  bool _applying = false;

  @override
  SyncState build() {
    ref.onDispose(() {
      _debounce?.cancel();
      _autoBackupTimer?.cancel();
      _autoBackupStartDelay?.cancel();
      unawaited(_changes?.cancel());
    });
    ref.listen<ProviderBackend?>(providerBackendProvider, (_, next) => _bind(next), fireImmediately: true);
    unawaited(_load());
    return const SyncState(baseUrl: AppInfo.syncBaseUrl);
  }

  SyncApi _api() => SyncApi(baseUrl: state.baseUrl);

  Future<void> _load() async {
    String? token;
    String? email;
    String? baseUrl;
    String? lastSync;
    String? intervalRaw;
    try {
      token = await _storage.read(key: tokenKey);
      email = await _storage.read(key: emailKey);
      baseUrl = await _storage.read(key: baseUrlKey);
      lastSync = await _storage.read(key: lastSyncKey);
      intervalRaw = await _storage.read(key: backupIntervalKey);
    } catch (_) {
      // Secure storage unavailable: stay signed out; the user can sign in.
    }
    if (!ref.mounted) return;
    final account = token != null && token.isNotEmpty && email != null && email.isNotEmpty
        ? SyncAccount(email: email, token: token)
        : null;
    state = state.copyWith(
      baseUrl: baseUrl != null && SyncApi.validBaseUrl(baseUrl) ? SyncApi.normalizeBaseUrl(baseUrl) : AppInfo.syncBaseUrl,
      account: account,
      clearAccount: account == null,
      lastSyncAt: lastSync == null ? null : DateTime.tryParse(lastSync),
      backupIntervalHours: _validInterval(double.tryParse(intervalRaw ?? '')),
      loaded: true,
    );
    if (account != null) {
      unawaited(_refreshRemoteVersion());
      _scheduleAutoBackup();
    }
  }

  /// 非法/关闭值一律回退到默认 24 小时（1 天）。无关闭选项。
  static double _validInterval(double? hours) =>
      hours != null && hours.isFinite && hours > 0 ? hours : 24.0;

  /// 根据当前间隔安排周期性自动备份（配置与设置同步到云端）。恒开启，无关闭选项。
  void _scheduleAutoBackup() {
    _autoBackupTimer?.cancel();
    _autoBackupStartDelay?.cancel();
    final hours = _validInterval(state.backupIntervalHours);
    if (state.account == null) return;
    final duration = Duration(milliseconds: (hours * 3600 * 1000).round());
    // 抖动：首轮延迟打散到间隔的前 25%，避免多用户同时启动 App 时
    // 集体触发自动备份冲击免费版 Worker/D1 额度。
    final seed = (DateTime.now().microsecondsSinceEpoch % 1000000) / 1000000.0;
    final jitterMs = (duration.inMilliseconds * 0.25 * seed).round();
    _autoBackupStartDelay = Timer(Duration(milliseconds: jitterMs), () {
      if (!ref.mounted || state.account == null) return;
      _autoBackupTimer = Timer.periodic(duration, (_) {
        if (ref.mounted && state.account != null && !state.busy && !_applying) {
          unawaited(pushNow(silent: true));
        }
      });
    });
  }

  /// 设置自动备份间隔（小时）：1/2/5/12/24/48/168/336/720 等，恒 > 0。
  Future<void> setBackupInterval(double hours) async {
    final v = _validInterval(hours);
    state = state.copyWith(backupIntervalHours: v);
    _scheduleAutoBackup();
    try {
      await _storage.write(key: backupIntervalKey, value: v.toString());
    } catch (_) {}
  }

  Future<void> _refreshRemoteVersion() async {
    final account = state.account;
    if (account == null) return;
    try {
      final info = await _api().me(account.token);
      if (!ref.mounted) return;
      state = state.copyWith(remoteVersion: info.version);
    } on SyncApiException catch (error) {
      if (error.status == 401) await _forgetSession();
    } catch (_) {
      // Offline at launch: keep the session; syncing will report the error.
    }
  }

  void _bind(ProviderBackend? backend) {
    unawaited(_changes?.cancel());
    _changes = null;
    if (backend == null) return;
    _changes = backend.changes.listen((_) => _schedulePush());
  }

  void _schedulePush() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(seconds: 3), () => unawaited(_autoPush()));
  }

  Future<void> _autoPush() async {
    if (!ref.mounted || state.account == null || state.busy || _applying) return;
    await pushNow(silent: true);
  }

  Future<void> signIn(String email, String password, {bool create = false}) async {
    if (state.busy) return;
    if (!SyncApi.validBaseUrl(state.baseUrl)) {
      state = state.copyWith(error: appL10n.syncServerInvalid, clearNotice: true);
      return;
    }
    // 本地先拦一道：邮箱空/格式不对、密码太短，都在这里说清楚，
    // 不要等服务端 422 再显示成含糊的「服务器出错」。
    final trimmed = email.trim();
    if (trimmed.isEmpty) {
      state = state.copyWith(error: '请先填写邮箱地址。', clearNotice: true);
      return;
    }
    if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(trimmed)) {
      state = state.copyWith(error: '邮箱格式不正确，请填完整地址，例如 name@qq.com。', clearNotice: true);
      return;
    }
    if (password.isEmpty) {
      state = state.copyWith(error: '请填写密码。', clearNotice: true);
      return;
    }
    if (create && password.length < 8) {
      state = state.copyWith(error: '密码至少 8 位。', clearNotice: true);
      return;
    }
    state = state.copyWith(busy: true, clearError: true, clearNotice: true);
    final api = _api();
    try {
      final session = create
          ? await api.register(trimmed, password)
          : await api.login(trimmed, password);
      try {
        await _storage.write(key: tokenKey, value: session.token);
        await _storage.write(key: emailKey, value: session.user.email);
      } catch (_) {
        // The session still works for this run; it just won't survive a restart.
      }
      if (!ref.mounted) return;
      state = state.copyWith(
        account: SyncAccount(email: session.user.email, token: session.token),
        busy: false,
        loaded: true,
        remoteVersion: 0,
        clearError: true,
        clearNotice: true,
      );
      _scheduleAutoBackup();
      final info = await api.me(session.token);
      if (!ref.mounted) return;
      state = state.copyWith(remoteVersion: info.version);
      if (info.version == 0) {
        await pushNow();
      } else {
        state = state.copyWith(notice: appL10n.syncRemoteVersion(info.version));
      }
    } on SyncApiException catch (error) {
      if (!ref.mounted) return;
      state = state.copyWith(busy: false, error: _message(error));
    } catch (_) {
      if (!ref.mounted) return;
      state = state.copyWith(busy: false, error: appL10n.syncErrorServer);
    }
  }

  Future<void> signOut() async {
    _debounce?.cancel();
    await _forgetSession();
  }

  Future<void> _forgetSession() async {
    _autoBackupTimer?.cancel();
    _autoBackupStartDelay?.cancel();
    try {
      await _storage.delete(key: tokenKey);
      await _storage.delete(key: emailKey);
      await _storage.delete(key: lastSyncKey);
    } catch (_) {
      // Nothing else to clear.
    }
    if (!ref.mounted) return;
    state = state.copyWith(
      clearAccount: true,
      clearLastSync: true,
      remoteVersion: 0,
      busy: false,
      clearError: true,
      clearNotice: true,
    );
  }

  Future<void> pushNow({bool silent = false}) async {
    final account = state.account;
    if (account == null || state.busy) return;
    final backend = ref.read(providerBackendProvider);
    if (backend == null) {
      if (!silent && ref.mounted) state = state.copyWith(error: appL10n.syncEngineOffline, clearNotice: true);
      return;
    }
    state = state.copyWith(busy: true, clearError: true, clearNotice: true);
    try {
      final settingsNotifier = ref.read(settingsProvider.notifier);
      final snapshot = await SyncSnapshot.collect(
        backend,
        ref.read(providerKeyVaultProvider),
        deepseekKey: ref.read(settingsProvider).apiKey,
        appSettings: settingsNotifier.exportSyncSettings(),
      );
      final result = await _api().push(account.token, baseVersion: state.remoteVersion, snapshot: snapshot);
      final now = DateTime.now();
      try {
        await _storage.write(key: lastSyncKey, value: now.toIso8601String());
      } catch (_) {
        // Remembering the time is cosmetic.
      }
      if (!ref.mounted) return;
      state = state.copyWith(
        busy: false,
        remoteVersion: result.version,
        lastSyncAt: now,
        notice: silent ? null : appL10n.syncPushed,
      );
    } on SyncApiException catch (error) {
      if (!ref.mounted) return;
      if (error.status == 401) {
        await _forgetSession();
        if (ref.mounted) state = state.copyWith(error: appL10n.syncErrorExpired);
        return;
      }
      state = state.copyWith(
        busy: false,
        error: _message(error),
        remoteVersion: error.code == 'conflict' ? error.version ?? state.remoteVersion : state.remoteVersion,
      );
    } catch (_) {
      if (!ref.mounted) return;
      state = state.copyWith(busy: false, error: appL10n.syncErrorServer);
    }
  }

  Future<void> restoreNow() async {
    final account = state.account;
    if (account == null || state.busy) return;
    final backend = ref.read(providerBackendProvider);
    if (backend == null) {
      state = state.copyWith(error: appL10n.syncEngineOffline, clearNotice: true);
      return;
    }
    state = state.copyWith(busy: true, clearError: true, clearNotice: true);
    try {
      final remote = await _api().pull(account.token);
      if (remote.snapshot == null) {
        if (!ref.mounted) return;
        state = state.copyWith(busy: false, remoteVersion: remote.version, notice: appL10n.syncRemoteEmpty);
        return;
      }
      _applying = true;
      final result = await SyncSnapshot.apply(remote.snapshot!, backend, ref.read(providerKeyVaultProvider));
      final settingsNotifier = ref.read(settingsProvider.notifier);
      if (result.deepseekApiKey case final key?) {
        await settingsNotifier.setApiKey(key);
      }
      if (result.settings case final synced?) {
        await settingsNotifier.applySyncSettings(synced);
      }
      await settingsNotifier.reloadCredentials();
      final now = DateTime.now();
      try {
        await _storage.write(key: lastSyncKey, value: now.toIso8601String());
      } catch (_) {
        // Cosmetic, as above.
      }
      _debounce?.cancel();
      if (!ref.mounted) return;
      final restored = appL10n.syncRestored(result.providers, result.keys);
      state = state.copyWith(
        busy: false,
        remoteVersion: remote.version,
        lastSyncAt: now,
        notice: result.failures == 0
            ? restored
            : '$restored · ${appL10n.syncRestorePartial(result.failures)}',
      );
    } on SyncApiException catch (error) {
      if (!ref.mounted) return;
      if (error.status == 401) {
        await _forgetSession();
        if (ref.mounted) state = state.copyWith(error: appL10n.syncErrorExpired);
        return;
      }
      state = state.copyWith(busy: false, error: _message(error));
    } catch (_) {
      if (!ref.mounted) return;
      state = state.copyWith(busy: false, error: appL10n.syncErrorServer);
    } finally {
      _applying = false;
    }
  }

  Future<void> deleteRemote() async {
    final account = state.account;
    if (account == null || state.busy) return;
    state = state.copyWith(busy: true, clearError: true, clearNotice: true);
    try {
      await _api().deleteAll(account.token);
      if (!ref.mounted) return;
      state = state.copyWith(busy: false, remoteVersion: 0, notice: appL10n.syncCleared);
    } on SyncApiException catch (error) {
      if (!ref.mounted) return;
      if (error.status == 401) {
        await _forgetSession();
        if (ref.mounted) state = state.copyWith(error: appL10n.syncErrorExpired);
        return;
      }
      state = state.copyWith(busy: false, error: _message(error));
    } catch (_) {
      if (!ref.mounted) return;
      state = state.copyWith(busy: false, error: appL10n.syncErrorServer);
    }
  }

  Future<bool> setBaseUrl(String value) async {
    if (state.signedIn) return false;
    final url = SyncApi.normalizeBaseUrl(value);
    if (!SyncApi.validBaseUrl(url)) {
      state = state.copyWith(error: appL10n.syncServerInvalid, clearNotice: true);
      return false;
    }
    try {
      await _storage.write(key: baseUrlKey, value: url);
    } catch (_) {
      // Still used for this run.
    }
    if (!ref.mounted) return false;
    state = state.copyWith(baseUrl: url, clearError: true, notice: appL10n.syncServerSaved);
    return true;
  }

  String _message(SyncApiException error) {
    // 登录/同步失败是"手机上出问题"的高频原因，先把服务端原始错误落进运行日志。
    RtLog.w('sync', '${error.code} status=${error.status} ${error.message}');
    return switch (error.code) {
      'network' => appL10n.syncErrorNetwork,
      'email_taken' => appL10n.syncErrorEmailTaken,
      'invalid_credentials' => appL10n.syncErrorInvalidCredentials,
      'invalid_token' || 'missing_token' => appL10n.syncErrorExpired,
      'conflict' => appL10n.syncErrorConflict,
      'snapshot_too_large' => appL10n.syncErrorTooLarge,
      'invalid_email' => '邮箱格式不正确，请填完整地址，例如 name@qq.com。',
      'invalid_password' => '密码长度需为 8–64 位。',
      'account_disabled' => '该账号已被禁用，请联系管理员。',
      'not_found' => '服务器上找不到这个接口（HTTP 404），请把服务器地址改成 https://deepseek-harness-pro.huangfeiyun.cn。',
      _ => error.status != null && error.status! >= 400
          ? '同步服务器返回 HTTP ${error.status}（${error.code}），请稍后再试。'
          : appL10n.syncErrorServer,
    };
  }
}
