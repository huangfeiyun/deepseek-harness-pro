// DeepSeek Harness Pro — 模型「Auto（自动）」模式辅助。
//
// Auto 不是一个真实模型，而是一段编排：选中后发消息时把当前目录里的模型随机
// 打乱成候选队列，逐个尝试；某一轮以 error 结束就换下一个候选重发同一条消息，
// 直到成功，或全部候选都失败才停止 —— 以此尽最大可能让这次调用成功。
//
// 哨兵 selection 只用于 UI / 状态表达，绝不下发给引擎（引擎没有对应 adapter）；
// ChatController 在投递前把它解析成一个真实模型，并在失败时轮换下一个。

import 'dart:async';
import 'dart:math';

import 'package:dsh_client/dsh_client.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'attachments.dart';
import 'models_state.dart';

/// Persisted on/off switch for Auto mode. Shared by every session: once on, a
/// new chat starts in Auto too. Each [ChatController] keeps its own mirror
/// (see chat_state.dart) so a stream rebuild does not flip it mid-turn.
final autoModeProvider = NotifierProvider<AutoModeController, bool>(AutoModeController.new);

class AutoModeController extends Notifier<bool> {
  static const _key = 'auto_model_mode_enabled';

  @override
  bool build() {
    unawaited(_load());
    return false;
  }

  Future<void> _load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final value = prefs.getBool(_key) ?? false;
      if (value) state = true;
    } catch (_) {
      // No preferences yet (first launch): stay off.
    }
  }

  Future<void> set(bool enabled) async {
    if (state == enabled) return;
    state = enabled;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_key, enabled);
    } catch (_) {
      // In-memory switch still applies for this run.
    }
  }
}

/// 用户在模型弹层点 Auto 时写入的哨兵路由。绝不下发给引擎。
const autoModelProviderId = '__dshp_auto__';
const autoModelId = '__auto__';
const ModelSelection autoSelection = ModelSelection(provider: autoModelProviderId, model: autoModelId);

bool isAutoSelection(ModelSelection? selection) =>
    selection != null && (selection.provider == autoModelProviderId || selection.model == autoModelId);

/// 一次 Auto 发送的运行时状态：随机打乱的候选真实模型 + 当前尝试到第几个。
/// 属于单次发送的运行时状态，不跨重启保留。
class AutoRun {
  AutoRun(this.text, this.attachments, this.candidates);

  final String text;
  final List<DraftAttachment> attachments;
  final List<ModelSelection> candidates;
  int index = 0;

  /// Newest transcript seq when the current attempt was sent. Used to ignore
  /// older turn/end events replayed from a snapshot when deciding to retry.
  int? drivenAtSeq;

  ModelSelection get current => candidates[index];
  int get total => candidates.length;
  bool get hasNext => index + 1 < candidates.length;

  /// 前进到下一个候选；已到末尾返回 false（全部试完，停止）。
  bool advance() {
    if (!hasNext) return false;
    index++;
    return true;
  }
}

/// 从当前目录把可用模型随机打乱成候选队列。目录为空（无可用模型）返回 null。
AutoRun? startAutoRun(ModelCatalog? catalog, String text, List<DraftAttachment> attachments, {Random? random}) {
  // 哨兵绝不能成为候选：一旦引擎目录里混入 __dshp_auto__/__auto__（例如被污染的默认
  // 模型），把它当真实线路下发会让引擎报 NO_ADAPTER。这里做第一道防御，只保留真实模型。
  final candidates = <ModelSelection>[
    for (final model in catalog?.models ?? const <ModelInfo>[])
      if (!isAutoSelection(ModelSelection(provider: model.provider, model: model.id)))
        ModelSelection(provider: model.provider, model: model.id, reasoningEffort: startingEffort(model)),
  ];
  if (candidates.isEmpty) return null;
  candidates.shuffle(random ?? Random());
  return AutoRun(text, attachments, candidates);
}
