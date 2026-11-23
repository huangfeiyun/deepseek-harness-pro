// The platform account and the configuration backup behind 设置 › 账号与同步.
//
// Signing in uploads this phone's provider profiles, their API keys and the
// DeepSeek platform key to services/harness-pro-sync-worker, so a reset or a new
// phone can restore them. The token lives in secure storage; the engine is the
// source of truth for what is uploaded.

import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../l10n/l10n.dart';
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
    this.error,
    this.notice,
  });

  final String baseUrl;
  final SyncAccount? account;
  final DateTime? lastSyncAt;
  final int remoteVersion;
  final bool busy;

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

  final AppSecureStorage _storage = const AppSecureStorage();
  Timer? _debounce;
  StreamSubscription<void>? _changes;
  bool _applying = false;

  @override
  SyncState build() {
    ref.onDispose(() {
      _debounce?.cancel();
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
    try {
      token = await _storage.read(key: tokenKey);
      email = await _storage.read(key: emailKey);
      baseUrl = await _storage.read(key: baseUrlKey);
      lastSync = await _storage.read(key: lastSyncKey);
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
      loaded: true,
    );
    if (account != null) unawaited(_refreshRemoteVersion());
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
    state = state.copyWith(busy: true, clearError: true, clearNotice: true);
    final api = _api();
    try {
      final session = create
          ? await api.register(email.trim(), password)
          : await api.login(email.trim(), password);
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
      );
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
      final snapshot = await SyncSnapshot.collect(
        backend,
        ref.read(providerKeyVaultProvider),
        deepseekKey: ref.read(settingsProvider).apiKey,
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
      if (result.deepseekApiKey case final key?) {
        await ref.read(settingsProvider.notifier).setApiKey(key);
      }
      await ref.read(settingsProvider.notifier).reloadCredentials();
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

  String _message(SyncApiException error) => switch (error.code) {
    'network' => appL10n.syncErrorNetwork,
    'email_taken' => appL10n.syncErrorEmailTaken,
    'invalid_credentials' => appL10n.syncErrorInvalidCredentials,
    'invalid_token' || 'missing_token' => appL10n.syncErrorExpired,
    'conflict' => appL10n.syncErrorConflict,
    'snapshot_too_large' => appL10n.syncErrorTooLarge,
    _ => appL10n.syncErrorServer,
  };
}
