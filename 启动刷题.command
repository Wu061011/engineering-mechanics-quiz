#!/bin/bash
# 双击启动刷题软件（Mac 本机使用，同时允许同一 Wi-Fi 下的手机访问）。
cd "$(dirname "$0")" || exit 1
exec python3 server.py --open app
