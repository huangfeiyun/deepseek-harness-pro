// 启动公告解析的纯逻辑测试：启用状态、内容判定、版本与频率字段。

import 'package:flutter_test/flutter_test.dart';
import 'package:deepseek_harness/state/platform_state.dart';

void main() {
  group('PlatformAnnouncement.fromJson', () {
    test('解析完整公告', () {
      final ann = PlatformAnnouncement.fromJson({
        'enabled': true,
        'title': '版本更新',
        'body': '新功能上线',
        'version': 'v2',
        'oncePerVersion': true,
        'confirmText': '好的',
      });
      expect(ann, isNotNull);
      expect(ann!.enabled, isTrue);
      expect(ann.title, '版本更新');
      expect(ann.body, '新功能上线');
      expect(ann.version, 'v2');
      expect(ann.oncePerVersion, isTrue);
      expect(ann.confirmText, '好的');
      expect(ann.hasContent, isTrue);
    });

    test('空版本回退为 1', () {
      final ann = PlatformAnnouncement.fromJson({'enabled': true, 'body': 'x', 'version': ''});
      expect(ann!.version, '1');
    });

    test('非 Map 返回 null', () {
      expect(PlatformAnnouncement.fromJson('not a map'), isNull);
      expect(PlatformAnnouncement.fromJson(null), isNull);
    });

    test('无内容时 hasContent 为 false', () {
      final ann = PlatformAnnouncement.fromJson({'enabled': true, 'body': '', 'title': ''});
      expect(ann!.hasContent, isFalse);
    });

    test('oncePerVersion 缺省视为 true', () {
      final ann = PlatformAnnouncement.fromJson({'enabled': true, 'body': 'hi'});
      expect(ann!.oncePerVersion, isTrue);
      final explicit = PlatformAnnouncement.fromJson({'enabled': true, 'body': 'hi', 'oncePerVersion': false});
      expect(explicit!.oncePerVersion, isFalse);
    });

    test('类型错误的字段安全回退', () {
      final ann = PlatformAnnouncement.fromJson({'enabled': 1, 'title': 42, 'body': 'ok'});
      expect(ann!.enabled, isFalse); // 只有 == true 才启用
      expect(ann.title, '');
      expect(ann.body, 'ok');
    });
  });
}
