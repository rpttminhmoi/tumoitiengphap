import http.server
import os
import shutil
import socket
import socketserver
import ssl
import subprocess
import sys
import urllib.parse
import webbrowser

PORT = 8080
HTTPS_PORT = 8443
WEB_DIR = os.path.dirname(os.path.abspath(__file__))
GITHUB_PAGES_URL = "https://rpttminhmoi.github.io/tumoitiengphap/"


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


def ensure_self_signed_cert(lan_ip):
    """Create local self-signed cert.pem & key.pem for HTTPS (required for iPhone Safari Mic over LAN)."""
    cert_path = os.path.join(WEB_DIR, "cert.pem")
    key_path = os.path.join(WEB_DIR, "key.pem")
    if os.path.exists(cert_path) and os.path.exists(key_path):
        return cert_path, key_path

    # Method 1: openssl CLI if installed
    openssl_bin = shutil.which("openssl")
    if openssl_bin:
        cmd = [
            openssl_bin, "req", "-x509", "-newkey", "rsa:2048",
            "-keyout", key_path, "-out", cert_path,
            "-days", "365", "-nodes",
            "-subj", f"/CN={lan_ip}",
            "-addext", f"subjectAltName=IP:{lan_ip},DNS:localhost,IP:127.0.0.1",
        ]
        try:
            subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return cert_path, key_path
        except Exception:
            pass

    # Method 2: Python cryptography package if installed
    try:
        import datetime
        import ipaddress
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import rsa
        from cryptography.x509.oid import NameOID

        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        subject = issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, lan_ip)])
        san_entries = [
            x509.DNSName("localhost"),
            x509.IPAddress(ipaddress.ip_address("127.0.0.1")),
        ]
        try:
            san_entries.append(x509.IPAddress(ipaddress.ip_address(lan_ip)))
        except ValueError:
            pass

        now = datetime.datetime.now(datetime.timezone.utc)
        cert = (
            x509.CertificateBuilder()
            .subject_name(subject)
            .issuer_name(issuer)
            .public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - datetime.timedelta(days=1))
            .not_valid_after(now + datetime.timedelta(days=365))
            .add_extension(x509.SubjectAlternativeName(san_entries), critical=False)
            .sign(key, hashes.SHA256())
        )
        with open(key_path, "wb") as f:
            f.write(
                key.private_bytes(
                    encoding=serialization.Encoding.PEM,
                    format=serialization.PrivateFormat.TraditionalOpenSSL,
                    encryption_algorithm=serialization.NoEncryption(),
                )
            )
        with open(cert_path, "wb") as f:
            f.write(cert.public_bytes(serialization.Encoding.PEM))
        return cert_path, key_path
    except Exception:
        return None, None


class ReusableThreadingTCPServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


LAN_IP = get_lan_ip()
ACTIVE_PORT = PORT
ACTIVE_SCHEME = "http"
IPHONE_URL = f"{ACTIVE_SCHEME}://{LAN_IP}:{ACTIVE_PORT}/"


class MobileGuideHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_DIR, **kwargs)

    def do_GET(self):
        if self.path.startswith("/ket-noi-iphone"):
            iphone_url = f"{ACTIVE_SCHEME}://{LAN_IP}:{ACTIVE_PORT}/"
            qr_api = "https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=" + urllib.parse.quote(iphone_url)
            mic_note = (
                "<div class='mic-ok'>🎤 <strong>HTTPS đang bật:</strong> Safari iPhone có thể cấp quyền Micro để dùng tính năng <em>Bắt lỗi phát âm (fr-FR)</em> và <em>Ghi âm đối chiếu</em> trực tiếp qua Wi-Fi! (Nếu Safari báo chứng chỉ tự ký, bấm <em>Hiển thị chi tiết ➔ truy cập trang web này</em>).</div>"
                if ACTIVE_SCHEME == "https"
                else f"<div class='mic-tip'>🎤 <strong>Muốn dùng Micro Bắt lỗi phát âm trên iPhone?</strong><br>Safari yêu cầu <strong>HTTPS</strong> để mở Micro. Bạn có 2 cách:<br>• <strong>Cách nhanh nhất:</strong> Mở link HTTPS GitHub Pages: <a href='{GITHUB_PAGES_URL}' target='_blank' style='color:#60a5fa;'>{GITHUB_PAGES_URL}</a><br>• <strong>Qua Wi-Fi nội bộ:</strong> Chạy <code>python mo_tren_iphone.py --https</code></div>"
            )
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
      max-width: 500px; width: 100%; background: #151d30;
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
      font-size: 1.2rem; font-weight: 800; padding: 12px 16px;
      border-radius: 12px; margin-bottom: 14px; word-break: break-all;
    }}
    .mic-ok, .mic-tip {{
      text-align: left; border-radius: 12px; padding: 12px 14px;
      font-size: 0.84rem; line-height: 1.55; margin-bottom: 14px;
    }}
    .mic-ok {{
      background: rgba(16,185,129,0.12); border: 1px solid rgba(16,185,129,0.35); color: #a7f3d0;
    }}
    .mic-tip {{
      background: rgba(59,130,246,0.12); border: 1px solid rgba(59,130,246,0.3); color: #cbd5e1;
    }}
    code {{ background: rgba(0,0,0,0.35); padding: 2px 6px; border-radius: 5px; font-size: 0.8rem; }}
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
    {mic_note}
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
    use_https = "--https" in sys.argv
    base_port = HTTPS_PORT if use_https else PORT

    cert_path, key_path = (None, None)
    if use_https:
        cert_path, key_path = ensure_self_signed_cert(LAN_IP)
        if not cert_path or not key_path:
            print("Khong tim thay openssl hoac thu vien cryptography de tao chung chi HTTPS.", flush=True)
            print("-> Chuyen ve HTTP thuong. De dung Micro tren iPhone, hay mo qua GitHub Pages HTTPS:", flush=True)
            print(f"   {GITHUB_PAGES_URL}", flush=True)
            use_https = False
            base_port = PORT

    httpd = None
    for candidate_port in range(base_port, base_port + 11):
        try:
            httpd = ReusableThreadingTCPServer(("0.0.0.0", candidate_port), MobileGuideHandler)
            ACTIVE_PORT = candidate_port
            break
        except OSError:
            continue

    if httpd is None:
        print(f"Khong the mo cong tu {base_port} den {base_port + 10}.", flush=True)
        sys.exit(1)

    if use_https:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(certfile=cert_path, keyfile=key_path)
        httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
        ACTIVE_SCHEME = "https"
    else:
        ACTIVE_SCHEME = "http"

    IPHONE_URL = f"{ACTIVE_SCHEME}://{LAN_IP}:{ACTIVE_PORT}/"
    print("=" * 64, flush=True)
    print(f"  VOCABULAIRE B2 - MAY CHU KET NOI IPHONE ({ACTIVE_SCHEME.upper()})", flush=True)
    print("=" * 64, flush=True)
    print("\n  -> Nhap dia chi nay vao Safari tren iPhone:\n", flush=True)
    print(f"     {IPHONE_URL}\n", flush=True)
    print(f"  -> Hoac mo tren may tinh: {ACTIVE_SCHEME}://localhost:{ACTIVE_PORT}/\n", flush=True)
    if not use_https:
        print("  -> De bat Micro Bat loi phat am tren iPhone qua Wi-Fi, chay them co --https:", flush=True)
        print("     python mo_tren_iphone.py --https", flush=True)
        print(f"  -> Hoac dung truc tiep HTTPS tren GitHub Pages: {GITHUB_PAGES_URL}\n", flush=True)
    print("  (Giu tien trinh nay chay trong khi hoc. Nhan Ctrl+C de tat)", flush=True)
    print("=" * 64, flush=True)

    if "--no-browser" not in sys.argv:
        webbrowser.open(f"{ACTIVE_SCHEME}://localhost:{ACTIVE_PORT}/ket-noi-iphone")

    with httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nDa tat may chu.", flush=True)
