#!/bin/bash
# 双击本文件：启动服务并在 Mac 上打开二维码页面，用 iPhone 相机扫码。
cd "$(dirname "$0")" || exit 1
exec python3 server.py --open qr
