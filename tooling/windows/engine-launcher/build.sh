#!/bin/sh
# 重新生成 app/assets/engine/desktop/dsh-engine.exe（Windows 无控制台启动器）。
# 需要 x86_64-w64-mingw32-gcc：apt install gcc-mingw-w64-x86-64
set -eu
cd "$(dirname "$0")"
x86_64-w64-mingw32-gcc -O2 -s -municode -mwindows -o dsh-engine.exe launcher.c
cp dsh-engine.exe ../../../app/assets/engine/desktop/dsh-engine.exe
echo "built $(wc -c < dsh-engine.exe) bytes"
