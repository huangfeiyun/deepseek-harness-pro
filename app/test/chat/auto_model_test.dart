// Auto（自动）模型模式的纯逻辑测试：哨兵识别、候选队列、随机化、终止行为。

import 'dart:math';

import 'package:dsh_client/dsh_client.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:deepseek_harness/state/auto_model_state.dart';
import 'package:deepseek_harness/state/models_state.dart';

ModelCatalog catalogWith(List<ModelInfo> models) => ModelCatalog(
      defaultSelection: models.isEmpty
          ? const ModelSelection(provider: '', model: '')
          : ModelSelection(provider: models.first.provider, model: models.first.id),
      routableProviders: [for (final m in models) m.provider],
      groups: [ProviderGroup('all', 'All', models)],
      failures: const [],
    );

void main() {
  group('Auto 哨兵', () {
    test('识别 Auto 选择', () {
      expect(isAutoSelection(autoSelection), isTrue);
      expect(isAutoSelection(const ModelSelection(provider: '__dshp_auto__', model: 'x')), isTrue);
      expect(isAutoSelection(const ModelSelection(provider: 'p', model: '__auto__')), isTrue);
    });

    test('普通模型不误判', () {
      expect(isAutoSelection(null), isFalse);
      expect(isAutoSelection(const ModelSelection(provider: 'deepseek', model: 'v4')), isFalse);
    });

    test('Auto 在有效选择检查里通过（目录非空）', () {
      final cat = catalogWith(const [ModelInfo(provider: 'p', id: 'm', name: 'M')]);
      expect(isValidModelSelection(cat, autoSelection), isTrue);
      expect(isValidModelSelection(null, autoSelection), isFalse);
      expect(isValidModelSelection(catalogWith(const []), autoSelection), isFalse);
    });
  });

  group('AutoRun 候选队列', () {
    final models = [
      const ModelInfo(provider: 'p1', id: 'm1', name: 'M1'),
      const ModelInfo(provider: 'p2', id: 'm2', name: 'M2'),
      const ModelInfo(provider: 'p3', id: 'm3', name: 'M3'),
    ];

    test('包含全部配置模型且无重复', () {
      final run = startAutoRun(catalogWith(models), 'hi', const [], random: Random(1))!;
      expect(run.total, 3);
      final routes = run.candidates.map((c) => '${c.provider}/${c.model}').toSet();
      expect(routes.length, 3);
      expect(routes, contains('p1/m1'));
      expect(routes, contains('p2/m2'));
      expect(routes, contains('p3/m3'));
    });

    test('advance 逐个前进，末尾停止', () {
      final run = startAutoRun(catalogWith(models), 'hi', const [], random: Random(2))!;
      expect(run.index, 0);
      expect(run.advance(), isTrue);
      expect(run.index, 1);
      expect(run.advance(), isTrue);
      expect(run.index, 2);
      expect(run.advance(), isFalse); // 全部试完
      expect(run.index, 2);
    });

    test('随机种子不同得到不同顺序', () {
      final a = startAutoRun(catalogWith(models), 'hi', const [], random: Random(3))!;
      final b = startAutoRun(catalogWith(models), 'hi', const [], random:  Random(99))!;
      final orderA = a.candidates.map((c) => c.model).join(',');
      final orderB = b.candidates.map((c) => c.model).join(',');
      // 3 个元素用不同种子，至少有一次顺序不同（概率极低相同）。
      expect(orderA, isNot(orderB));
    });

    test('空目录返回 null（没有可用模型）', () {
      expect(startAutoRun(catalogWith(const []), 'hi', const []), isNull);
      expect(startAutoRun(null, 'hi', const []), isNull);
    });

    test('保留原始文本与附件', () {
      final run = startAutoRun(catalogWith(models), '  保持原文  ', const [], random: Random(1))!;
      expect(run.text, '  保持原文  ');
    });
  });
}
