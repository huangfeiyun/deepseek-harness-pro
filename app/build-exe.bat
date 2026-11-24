@echo off
REM 一键构建 Windows exe（需先装 Flutter + Visual Studio 2022 C++ 桌面开发）
cd /d "%~dp0"
flutter config --enable-windows-desktop
flutter build windows --release ^
  --dart-define=DSH_APP_CONFIG_URL=https://deepseek-harness-pro.huangfeiyun.cn/app-config.json ^
  --dart-define=DSH_UPDATE_MIRROR=https://deepseek-harness-pro.huangfeiyun.cn ^
  --dart-define=DSH_UPDATE_FEED=https://deepseek-harness-pro.huangfeiyun.cn/update.json ^
  --dart-define=DSH_USAGE_ENDPOINT=https://deepseek-harness-pro.huangfeiyun.cn/api/usage/v1 ^
  --dart-define=DSH_WORKSHOP_ORIGIN=https://deepseek-harness-pro.huangfeiyun.cn ^
  --dart-define=DSH_COMMUNITY_FEED=https://deepseek-harness-pro.huangfeiyun.cn/community.json
echo.
echo 产物目录: build\windows\x64\runner\Release\
pause
