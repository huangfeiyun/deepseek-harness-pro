import 'package:flutter/material.dart';

import '../../state/platform_state.dart';
import '../shell/brand_mark.dart';

/// 启动公告弹窗。内容来自后台「软件配置」，纯展示，点确认关闭。
/// 不使用 context.mounted 之外的状态；关闭即完成，不做任何副作用。
Future<void> showAnnouncementDialog(BuildContext context, PlatformAnnouncement ann) {
  return showDialog<void>(
    context: context,
    barrierDismissible: false,
    builder: (dialogContext) => AlertDialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      title: Row(
        children: [
          const BrandMark(size: 26),
          const SizedBox(width: 10),
          Expanded(child: Text(ann.displayTitle)),
        ],
      ),
      content: SingleChildScrollView(
        child: Text(
          ann.body,
          style: const TextStyle(fontSize: 14, height: 1.5),
        ),
      ),
      actions: [
        FilledButton(
          onPressed: () => Navigator.of(dialogContext).pop(),
          child: Text(ann.displayConfirm),
        ),
      ],
    ),
  );
}
