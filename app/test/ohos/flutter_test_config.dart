// Non-visual platform-channel and file-consumer tests. These do not load or
// render product fonts/assets. Visual tests keep test/flutter_test_config.dart.
import 'dart:async';

import 'package:deepseek_harness/l10n/l10n.dart';
import 'package:deepseek_harness/performance/performance_state.dart';
import 'package:deepseek_harness/state/locale_state.dart';

import '../support/quiet_performance.dart';

Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  PerformanceChannel.create = QuietPerformanceChannel.new;
  AppLanguageController.initial = AppLanguage.zh;
  AppLocale.use(AppLocale.zhCN);
  await testMain();
}
