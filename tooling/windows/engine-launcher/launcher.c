// dsh-engine.exe — Windows 上的无窗口启动器。
//
// 为什么需要它：Flutter 桌面程序是 GUI 子系统、没有控制台；直接 Process.start
// 一个控制台程序（node.exe）会让 Windows 给子进程分配一个新的黑色控制台窗口。
// 这个小程序本身是 GUI 子系统（-mwindows），用 CREATE_NO_WINDOW 起 node，并把
// Dart 交给它的 stdin/stdout/stderr 原样传给 node，于是既没有窗口、日志也照样
// 能通过管道回到 Dart。
//
// 用法：dsh-engine.exe <node.exe> <dsh 的参数...>

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <wchar.h>

static int need_quotes(const wchar_t *s) {
  if (!*s) return 1;
  for (const wchar_t *p = s; *p; ++p) {
    if (*p == L' ' || *p == L'\t' || *p == L'"') return 1;
  }
  return 0;
}

static void append_arg(wchar_t *out, size_t cap, const wchar_t *arg) {
  size_t n = wcslen(out);
  if (n && n + 1 < cap) out[n++] = L' ';
  const int quote = need_quotes(arg);
  if (quote && n + 1 < cap) out[n++] = L'"';
  for (const wchar_t *p = arg; *p && n + 2 < cap; ++p) {
    if (*p == L'"') out[n++] = L'\\';
    out[n++] = *p;
  }
  if (quote && n + 1 < cap) out[n++] = L'"';
  out[n] = 0;
}

int wmain(int argc, wchar_t **argv) {
  if (argc < 2) return 2;

  static wchar_t cmd[65536];
  cmd[0] = 0;
  for (int i = 1; i < argc; ++i) append_arg(cmd, sizeof(cmd) / sizeof(cmd[0]), argv[i]);

  STARTUPINFOW si;
  ZeroMemory(&si, sizeof(si));
  si.cb = sizeof(si);
  si.dwFlags = STARTF_USESTDHANDLES;
  si.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
  si.hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE);
  si.hStdError = GetStdHandle(STD_ERROR_HANDLE);

  PROCESS_INFORMATION pi;
  ZeroMemory(&pi, sizeof(pi));

  const DWORD flags = CREATE_NO_WINDOW | CREATE_UNICODE_ENVIRONMENT;
  if (!CreateProcessW(argv[1], cmd, NULL, NULL, TRUE, flags, NULL, NULL, &si, &pi)) return 3;

  WaitForSingleObject(pi.hProcess, INFINITE);
  DWORD code = 0;
  GetExitCodeProcess(pi.hProcess, &code);
  CloseHandle(pi.hThread);
  CloseHandle(pi.hProcess);
  return (int)code;
}
