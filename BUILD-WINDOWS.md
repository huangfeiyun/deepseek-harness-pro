# 构建 Windows exe

本项目是 Flutter 移动端 App（内置 proot + Linux Node 运行时），**Windows 桌面支持处于实验阶段**。
Windows 原生 exe 必须在 Windows + Visual Studio（MSVC）环境编译，Linux/macOS 无法产出。

## 前置条件（Windows 10/11）
1. 安装 [Flutter SDK](https://docs.flutter.dev/get-started/install/windows)（版本见 `.github/workflows/ci.yml` 的 `FLUTTER_VERSION`）
2. 安装 **Visual Studio 2022**（勾选「使用 C++ 的桌面开发」+ Windows 11 SDK）
3. Flutter 配置：`flutter config --enable-windows-desktop`

## 一键构建
在项目根目录（`app/`）打开 PowerShell：

```powershell
flutter build windows --release `
  --dart-define=DSH_APP_CONFIG_URL=https://deepseek-harness-pro.huangfeiyun.cn/app-config.json `
  --dart-define=DSH_UPDATE_MIRROR=https://deepseek-harness-pro.huangfeiyun.cn `
  --dart-define=DSH_UPDATE_FEED=https://deepseek-harness-pro.huangfeiyun.cn/update.json `
  --dart-define=DSH_USAGE_ENDPOINT=https://deepseek-harness-pro.huangfeiyun.cn/api/usage/v1 `
  --dart-define=DSH_WORKSHOP_ORIGIN=https://deepseek-harness-pro.huangfeiyun.cn `
  --dart-define=DSH_COMMUNITY_FEED=https://deepseek-harness-pro.huangfeiyun.cn/community.json
```

产物：`app/build/windows/x64/runner/Release/`

## 图标
Windows 图标已配置为新版鲸鱼少女图：`app/windows/runner/resources/app_icon.ico`（多尺寸 16~256px）。

## 已知限制
- 运行时（Node/proot）是为 Android Linux 构建的，Windows 上无法复用；桌面端的引擎执行能力需单独适配。
- 部分移动端插件（通知、分享面板、账号桥接）在 Windows 上不可用或行为不同。
- 本项目默认交付物是 Android APK；Windows exe 为实验性附加项，未经 CI 验证。

## 免费 CI 方案（可选）
把仓库镜像到 GitHub，用 `windows-latest` runner + GitHub Actions 自动构建（公开仓库免费），
工作流可复用现有 `.github/workflows/ci.yml` 的 Flutter 步骤，仅把 runner 换成 windows 并加 MSVC 安装。
