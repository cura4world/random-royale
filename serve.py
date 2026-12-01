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

    def do_GET(self):
        # sw.js 는 GitHub Pages(Jekyll)가 배포 때 버전과 파일 목록을 채운다. 로컬에서는 여기서 같은 자리를 채운다.
        if self.path.split("?")[0] == "/sw.js":
            body = render_sw().encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()


SKIP_DIRS = {".git", ".claude", "tools", "__pycache__", "raw", "icon"}


def site_files():
    """배포될 파일 목록 (Jekyll 의 site.static_files 처럼 '/js/main.js' 모양)."""
    out = []
    for root, dirs, files in os.walk("."):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not d.startswith("."))
        for f in sorted(files):
            out.append("/" + os.path.relpath(os.path.join(root, f), ".").replace(os.sep, "/"))
    return out


def render_sw():
    """sw.js 의 Jekyll 자리 채우기. 버전 = 파일들의 크기·고친 시각으로 만든 값 → 파일을 고치면 버전이 바뀐다."""
    import hashlib
    import json
    import re
    files = site_files()
    h = hashlib.sha1()
    for p in files:
        st = os.stat("." + p)
        h.update(f"{p}:{st.st_size}:{st.st_mtime_ns};".encode())
    version = "local-" + h.hexdigest()[:10]
    src = open("sw.js", encoding="utf-8").read()
    src = re.sub(r"\A---\r?\n.*?\r?\n---\r?\n", "", src, flags=re.S)  # 머리말(front matter) 빼기
    src = re.sub(r"'\{\{ site\.github\.build_revision.*?\}\}'", "'" + version + "'", src)
    listing = "".join(f"  {json.dumps(p)},\n" for p in files)
    src = re.sub(r"\{% for f in site\.static_files %\}.*?\{% endfor %\}", lambda m: listing, src, flags=re.S)
    return src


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
