import http.server
import socket
import socketserver
import webbrowser
import os
import urllib.parse

PORT = 8080
WEB_DIR = os.path.dirname(os.path.abspath(__file__))


def get_lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
    except Exception:
        try:
            ip = socket.gethostbyname(socket.gethostname())
        except Exception:
            ip = "127.0.0.1"
    finally:
        s.close()
    return ip


class ReusableThreadingTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


LAN_IP = get_lan_ip()
ACTIVE_PORT = PORT
IPHONE_URL = f"http://{LAN_IP}:{ACTIVE_PORT}/"


class MobileGuideHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_DIR, **kwargs)

    def do_GET(self):
        if self.path.startswith("/ket-noi-iphone"):
            iphone_url = f"http://{LAN_IP}:{ACTIVE_PORT}/"
            qr_api = "https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=" + urllib.parse.quote(iphone_url)
            html = f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Kết nối iPhone - Vocabulaire B2</title>
  <style>
    body {{
      margin: 0; font-family: system-ui, -apple-system, sans-serif;
      background: #0a0e17; color: #f8fafc; min-height: 100vh;
      display: flex; align-items: center; justify-content: center; padding: 20px;
    }}
    .card {{
      max-width: 480px; width: 100%; background: #151d30;
      border: 1px solid rgba(148,163,184,0.2); border-radius: 24px;
      padding: 28px; text-align: center; box-shadow: 0 16px 40px rgba(0,0,0,0.5);
    }}
    h1 {{ font-size: 1.4rem; margin: 0 0 8px; }}
    p {{ color: #94a3b8; font-size: 0.92rem; line-height: 1.5; margin: 0 0 18px; }}
    .qr-wrap {{
      background: #fff; display: inline-block; padding: 12px;
      border-radius: 16px; margin-bottom: 16px;
    }}
    .qr-wrap img {{ display: block; width: 220px; height: 220px; }}
    .url-box {{
      background: #0d1424; border: 1.5px dashed #3b82f6; color: #60a5fa;
      font-size: 1.25rem; font-weight: 800; padding: 12px 16px;
      border-radius: 12px; margin-bottom: 18px; word-break: break-all;
    }}
    .steps {{
      text-align: left; background: #0f1626; border-radius: 14px;
      padding: 14px 18px; font-size: 0.86rem; color: #cbd5e1; line-height: 1.65;
    }}
    .btn {{
      display: inline-block; margin-top: 18px; padding: 10px 20px;
      background: linear-gradient(135deg, #2563eb, #4f46e5); color: #fff;
      text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 0.9rem;
    }}
  </style>
</head>
<body>
  <div class="card">
    <h1>📱 Mở trên iPhone của bạn</h1>
    <p>Đảm bảo <strong>iPhone và máy tính bắt chung Wi-Fi</strong>, sau đó mở Camera iPhone quét mã QR bên dưới:</p>
    <div class="qr-wrap" id="qrWrap">
      <img src="{qr_api}" alt="QR Code" onerror="document.getElementById('qrWrap').style.display='none'">
    </div>
    <div class="url-box">{iphone_url}</div>
    <div class="steps">
      <strong>💡 Mẹo dùng như App thật trên iPhone:</strong><br>
      1. Mở đường dẫn trên bằng trình duyệt <strong>Safari</strong>.<br>
      2. Bấm nút <strong>Chia sẻ (Share)</strong> ở cạnh dưới màn hình.<br>
      3. Chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong> để mở toàn màn hình!<br>
      <em>(Nếu Windows hỏi quyền mạng, hãy tích chọn Private/Public và bấm <strong>Allow access</strong>).</em>
    </div>
    <a class="btn" href="/">Mở ứng dụng ngay trên máy tính ➔</a>
  </div>
</body>
</html>"""
            encoded = html.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(encoded)))
            self.end_headers()
            self.wfile.write(encoded)
            return
        return super().do_GET()


if __name__ == "__main__":
    import sys

    httpd = None
    for candidate_port in range(PORT, PORT + 11):
        try:
            httpd = ReusableThreadingTCPServer(("0.0.0.0", candidate_port), MobileGuideHandler)
            ACTIVE_PORT = candidate_port
            break
        except OSError:
            continue

    if httpd is None:
        print(f"Khong the mo cong tu {PORT} den {PORT + 10}.", flush=True)
        sys.exit(1)

    IPHONE_URL = f"http://{LAN_IP}:{ACTIVE_PORT}/"
    print("=" * 60, flush=True)
    print("  VOCABULAIRE B2 - MAY CHU KET NOI IPHONE QUA WI-FI", flush=True)
    print("=" * 60, flush=True)
    print("\n  -> Nhap dia chi nay vao Safari tren iPhone:\n", flush=True)
    print(f"     {IPHONE_URL}\n", flush=True)
    print(f"  -> Hoac mo tren may tinh: http://localhost:{ACTIVE_PORT}/\n", flush=True)
    print("  (Giu tien trinh nay chay trong khi hoc. Nhan Ctrl+C de tat)", flush=True)
    print("=" * 60, flush=True)

    if "--no-browser" not in sys.argv:
        webbrowser.open(f"http://localhost:{ACTIVE_PORT}/ket-noi-iphone")

    with httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nDa tat may chu.", flush=True)
