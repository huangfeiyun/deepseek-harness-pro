// Runs around every test file under test/: real fonts first (strict: a
// missing font fails the run), so no test measures or draws the test
// engine's box font. No binding here: tests that never pump keep real
// sockets and HTTP.

import 'dart:async';
import 'dart:io' show Platform;

import 'package:deepseek_harness/l10n/l10n.dart';
import 'package:deepseek_harness/performance/performance_state.dart';
import 'package:deepseek_harness/pets/pet_sheets.dart';
import 'package:deepseek_harness/state/locale_state.dart';
import 'package:deepseek_harness/ui/chat/empty_actions.dart' show tipStart;
import 'package:deepseek_harness/ui_config/ui_config_state.dart';

import 'support/english_preview.dart';
import 'support/quiet_performance.dart';
import 'support/test_fonts.dart';

Future<void> testExecutable(FutureOr<void> Function() testMain) async {
  // 引擎宿主 e2e 不画任何像素，也不该为了字体去装 Noto CJK；它自带开关。
  final engineE2e = Platform.environment['DSH_ENGINE_E2E'] == '1';
  if (!engineE2e) await loadTestFonts();
  // The chat page's pet is drawn only where a test asks for it
  // (test/pets/): elsewhere a sheet decoding in a stray real-async window
  // would make screens flicker between with and without a pet.
  PetSheets.enabled = false;
  // The new-chat tip line starts on a random tip in the app; tests (and the
  // goldens that show the new-chat page) start on the first one.
  tipStart = (_) => 0;
  // No device facts in tests: the app reads "unavailable" at once.
  PerformanceChannel.create = QuietPerformanceChannel.new;
  defaultUiConfigSourceBuilder = (_, _) => null;
  // Tests run in Chinese (goldens and finders were made in it); English
  // tests opt in with AppLocale.use(AppLocale.en) + an English MaterialApp.
  AppLanguageController.initial = AppLanguage.zh;
  AppLocale.use(AppLocale.zhCN);
  setUpEnglishPreview();
  await testMain();
}
