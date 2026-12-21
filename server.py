#!/usr/bin/env python3
"""Local server for the physical-chemistry quiz app.

Serves the app on the local network so an iPhone on the same Wi-Fi can open it.
Also generates a phone-access page with a QR code.
"""
from __future__ import annotations

import argparse
import base64
import io
import os
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def run(cmd):
    try:
        return subprocess.check_output(cmd, stderr=subprocess.DEVNULL, text=True).strip()
    except Exception:
        return ""


def lan_ipv4():
    """Best-effort LAN IPv4 list, Wi-Fi (en0) first."""
    ips = []
    for iface in ("en0", "en1", "en2"):
        ip = run(["ipconfig", "getifaddr", iface])
        if ip and ip not in ips and not ip.startswith("127."):
            ips.append(ip)
    # fallback: parse ifconfig for inet addresses
    if not ips:
        out = run(["ifconfig"])
        for line in out.splitlines():
            line = line.strip()
            if line.startswith("inet ") and "127.0.0.1" not in line:
                ip = line.split()[1]
                if ip not in ips:
                    ips.append(ip)
    # fallback: UDP route lookup (does not send packets)
    if not ips:
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.connect(("8.8.8.8", 80))
            ip = s.getsockname()[0]
            s.close()
            if not ip.startswith("127."):
                ips.append(ip)
        except Exception:
            pass
    return ips


def mdns_hostname():
    host = run(["scutil", "--get", "LocalHostName"])
    if host:
        return f"{host}.local"
    name = socket.gethostname()
    return name if name.endswith(".local") else f"{name}.local"


def make_qr_data_uri(text: str) -> str:
    try:
        import qrcode  # type: ignore
        qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=12, border=3)
        qr.add_data(text)
        qr.make(fit=True)
        img = qr.make_image(fill_color="#143f35", back_color="#fffefa").convert("RGB")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    except Exception:
        return ""


def write_phone_page(primary_url: str, alt_url: str | None, primary_qr: str, alt_qr: str):
    alt_block = ""
    if alt_url and alt_qr:
        alt_block = f"""
    <div class="qr-grid">
      <div class="qr-card">
        <div class="qr-label">推荐 · 当前 Wi-Fi</div>
        <div class="qr-box"><img class="qr" src="{primary_qr}" alt="手机访问二维码"></div>
        <code>{primary_url}</code>
      </div>
      <div class="qr-card">
        <div class="qr-label">固定地址 · IP 变化时备用</div>
        <div class="qr-box"><img class="qr" src="{alt_qr}" alt="固定地址二维码"></div>
        <code>{alt_url}</code>
      </div>
    </div>"""
    else:
        alt_block = f'<div class="qr-box single"><img class="qr" src="{primary_qr}" alt="手机访问二维码"></div><div class="url">{primary_url}</div>'
    html = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f4f6f1">
<title>手机访问 · 工程力学刷题</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0; min-height: 100vh; display: grid; place-items: center;
    color: #17231e; font-family: "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
    background: radial-gradient(900px 600px at 10% -10%, #e8f2ea, transparent 65%), #f4f6f1;
    padding: 32px 20px;
  }}
  .card {{
    width: min(94vw, 760px); background: #fffefa; border: 1px solid #e1e7df;
    border-radius: 30px; padding: 32px; text-align: center;
    box-shadow: 0 24px 70px rgba(27,53,42,.10);
  }}
  .mark {{
    width: 52px; height: 52px; margin: 0 auto 16px; border-radius: 17px;
    display: grid; place-items: center; color: #fff; font: 26px "Songti SC",serif;
    background: linear-gradient(145deg,#1a8b73,#0b5d4e); box-shadow: 0 12px 24px rgba(13,103,84,.2);
  }}
  .kicker {{ color: #117d68; font-size: 10px; font-weight: 700; letter-spacing: .22em; }}
  h1 {{ margin: 12px 0 8px; font: 600 34px/1.2 "Songti SC","STSong",serif; letter-spacing: -.02em; }}
  p {{ margin: 0; color: #728078; font-size: 13px; line-height: 1.8; }}
  .qr-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 24px 0 8px; }}
  .qr-card {{ background: #f7f8f4; border: 1px solid #e6ebe3; border-radius: 22px; padding: 14px 12px 12px; }}
  .qr-label {{ font-size: 10px; font-weight: 700; color: #117d68; letter-spacing: .08em; margin-bottom: 8px; }}
  .qr-box {{ width: 100%; aspect-ratio: 1; background: #fff; border: 1px solid #e1e7df; border-radius: 16px; padding: 7px; display: grid; place-items: center; }}
  .qr-box.single {{ width: min(74vw, 300px); margin: 24px auto 12px; }}
  .qr {{ width: 100%; height: 100%; display: block; }}
  .qr-card code {{ display: block; margin-top: 8px; color: #0b6554; font: 600 10px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace; word-break: break-all; }}
  .url {{
    display: inline-block; margin: 4px 0 14px; padding: 10px 14px; border-radius: 12px;
    background: #e6f3ee; color: #0b6554; font: 600 15px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;
    word-break: break-all;
  }}
  .steps {{ text-align: left; background: #f7f8f4; border-radius: 16px; padding: 16px 18px; margin-top: 16px; }}
  .steps b {{ color: #17231e; }}
  .steps ol {{ margin: 0; padding-left: 20px; color: #4d5c53; font-size: 13px; line-height: 1.9; }}
  .note {{ margin-top: 12px; color: #8b978e; font-size: 11px; line-height: 1.7; }}
  .actions {{ display: flex; gap: 10px; justify-content: center; margin-top: 22px; flex-wrap: wrap; }}
  a.btn {{
    display: inline-flex; align-items: center; justify-content: center; text-decoration: none;
    border-radius: 13px; padding: 12px 18px; font-size: 13px; font-weight: 600;
  }}
  .btn-primary {{ background: #117d68; color: #fff; }}
  .btn-light {{ background: #fff; color: #17231e; border: 1px solid #cfd8ce; }}
  .foot {{ margin-top: 20px; color: #a1aba3; font-size: 10px; letter-spacing: .06em; }}
  @media (max-width: 560px) {{
    .card {{ padding: 26px 18px; }} h1 {{ font-size: 29px; }}
    .qr-grid {{ grid-template-columns: 1fr; }}
  }}
</style>
</head>
<body>
  <main class="card">
    <div class="mark">化</div>
    <div class="kicker">IPHONE · SAFARI</div>
    <h1>用 iPhone 扫码刷题</h1>
    <p>让 iPhone 和这台 Mac 连同一个 Wi‑Fi，然后用 iPhone 相机扫码。先扫左边「当前 Wi-Fi」；如果之后打不开，再扫右边固定地址。</p>
    {alt_block}
    <div class="steps">
      <ol>
        <li>打开 iPhone 的<b>相机</b>，对准二维码。</li>
        <li>点弹出的链接，用 <b>Safari</b> 打开。</li>
        <li>点 Safari 底部的<b>分享</b> → <b>添加到主屏幕</b>，以后就像 App 一样打开。</li>
      </ol>
    </div>
    <div class="note">进度保存在 iPhone 浏览器里，并且和访问地址绑定。固定地址（.local）在 Mac 的 IP 变化后仍能保留同一份进度，但个别路由器会拦截 .local，此时用当前 Wi‑Fi 的 IP 地址即可。</div>
    <div class="actions">
      <a class="btn btn-primary" href="./">在 Mac 上开始刷题</a>
      <a class="btn btn-light" href="{primary_url}" target="_blank" rel="noreferrer">本机打开手机地址</a>
    </div>
    <div class="foot">Mac 终端窗口保持打开时手机才能访问；关闭终端即停止服务。</div>
  </main>
</body>
</html>"""
    (ROOT / "phone-access.html").write_text(html, encoding="utf-8")


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Always serve fresh shell files while developing / updating.
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Keep the terminal readable; only log non-200s and page loads.
        if args and str(args[1]) not in ("200", "304"):
            super().log_message(fmt, *args)


def find_port(start: int) -> int:
    port = start
    while port < start + 40:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(("0.0.0.0", port))
                return port
            except OSError:
                port += 1
    raise RuntimeError("no free port")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8787)
    parser.add_argument("--open", choices=["qr", "app", "none"], default="qr")
    args = parser.parse_args()

    os.chdir(ROOT)
    port = find_port(args.port)
    ips = lan_ipv4()
    primary_ip = ips[0] if ips else None
    mdns = mdns_hostname()
    ip_url = f"http://{primary_ip}:{port}/" if primary_ip else None
    mdns_url = f"http://{mdns}:{port}/" if mdns else None
    primary = ip_url or mdns_url or f"http://127.0.0.1:{port}/"
    alt = mdns_url if (primary_ip and mdns_url and mdns_url != primary) else None

    primary_qr = make_qr_data_uri(primary)
    alt_qr = make_qr_data_uri(alt) if alt else ""
    write_phone_page(primary, alt, primary_qr, alt_qr)

    server = ThreadingHTTPServer(("0.0.0.0", port), partial(Handler, directory=str(ROOT)))
    print("")
    print("  工程力学 · 随身刷题")
    print("  ───────────────────────────────")
    print(f"  Mac 本机   http://127.0.0.1:{port}/")
    print(f"  iPhone     {primary}")
    if alt:
        print(f"  固定地址   {alt}")
    print("")
    print("  手机与 Mac 需要连接同一个 Wi-Fi。")
    print("  如果 macOS 弹出防火墙提示，请选择“允许”。")
    print("  Mac 浏览器会打开二维码页面，用 iPhone 相机扫码即可。")
    print("  关闭这个终端窗口就会停止服务。")
    print("")

    if args.open in ("qr", "app"):
        target = f"http://127.0.0.1:{port}/phone-access.html" if args.open == "qr" else f"http://127.0.0.1:{port}/"
        threading.Thread(target=lambda: (time.sleep(0.8), webbrowser.open(target)), daemon=True).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")
        server.shutdown()


if __name__ == "__main__":
    main()
