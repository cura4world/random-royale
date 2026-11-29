"""랜덤 로얄 로컬 서버.

  python serve.py          → http://localhost:8765
  python serve.py 9000     → 포트 바꾸기

python -m http.server 와 같지만, 브라우저가 옛 파일을 기억(캐시)하지 않게 해서
코드나 그림을 고친 뒤 새로고침만 하면 바로 반영된다.
같은 와이파이의 폰에서 열려면 화면에 나오는 "폰에서" 주소를 쓰면 된다.
"""
import http.server
import os
import socket
import sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
os.chdir(os.path.dirname(os.path.abspath(__file__)))


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    # Windows 설정에 따라 파일 종류를 잘못 알려 주는 일이 있어 게임이 쓰는 형식은 직접 정해 둔다
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".json": "application/json",
        ".webp": "image/webp",
        ".png": "image/png",
        ".ico": "image/x-icon",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))  # 실제로 보내지는 않음, 내 IP 확인용
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return None


class Server(http.server.ThreadingHTTPServer):
    # 폰 두 대(친구 대결 시험)가 한꺼번에 파일을 받아도 연결이 밀려나지 않게 대기 줄을 넉넉히 (기본 5)
    request_queue_size = 64
    daemon_threads = True


if __name__ == "__main__":
    server = Server(("0.0.0.0", PORT), NoCacheHandler)
    print(f"랜덤 로얄 서버 실행 중 (끄려면 Ctrl+C)")
    print(f"  PC에서:  http://localhost:{PORT}")
    ip = lan_ip()
    if ip:
        print(f"  폰에서:  http://{ip}:{PORT}  (같은 와이파이)")
    print(f"  테스트 도우미: http://localhost:{PORT}/?debug=1")
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
