"""읽기 전용 중계 서버 (2안 화면 → 메인 API 서버).

- 브라우저가 메인 서버(8000)를 직접 부르면 CORS에 막히므로, 이 PC에서 중계한다.
- GET 요청만 메인 서버로 그대로 전달하고, 응답에 CORS 허용 헤더를 붙인다.
- POST·PUT·PATCH·DELETE 등 쓰기 요청은 405로 거부한다. 메인 서버에는 절대 전달하지 않는다.
- 메인 서버 설정은 전혀 바꾸지 않는다. 파이썬 기본 라이브러리만 쓴다 (설치 필요 없음).

실행:  python readonly_proxy.py            (기본: http://127.0.0.1:8001 → http://3.38.6.8:8000)
옵션:  python readonly_proxy.py --port 8001 --upstream http://3.38.6.8:8000
중지:  실행한 창에서 Ctrl + C
"""
import argparse
import json
import sys
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

DEFAULT_UPSTREAM = "http://3.38.6.8:8000"   # 메인 API 서버 (읽기만 함)
DEFAULT_PORT = 8001                          # 이 PC에서 열 중계 포트
TIMEOUT_SECONDS = 10                         # 메인 서버 응답 대기 시간
ALLOWED_PREFIXES = ("/health", "/api/")      # 전달을 허용할 경로 (그 밖은 404)
# 메인 서버 응답 중 그대로 넘길 헤더 (나머지는 버림)
PASS_HEADERS = ("Content-Type", "Cache-Control", "ETag", "Last-Modified")


class ReadOnlyProxy(BaseHTTPRequestHandler):
    upstream = DEFAULT_UPSTREAM
    server_version = "ReadOnlyProxy/1.0"

    # ----- 공통: CORS 허용 헤더 -----
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")          # 파일로 연 화면(origin null)도 허용
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")  # 쓰기 메서드는 안내조차 안 함
        self.send_header("Access-Control-Allow-Headers", "Accept, Content-Type")
        self.send_header("Access-Control-Max-Age", "600")

    def _json(self, status, body, extra_headers=()):
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self._cors()
        for name, value in extra_headers:
            self.send_header(name, value)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    # ----- GET: 메인 서버로 그대로 전달 -----
    def do_GET(self):
        path = urlsplit(self.path).path
        if not path.startswith(ALLOWED_PREFIXES):                 # 허용 경로가 아니면 전달하지 않음
            self._json(404, {"detail": "중계하지 않는 경로입니다", "path": path})
            return
        target = self.upstream.rstrip("/") + self.path             # 경로와 조회 조건(?…) 그대로
        request = urllib.request.Request(target, method="GET", headers={"Accept": "application/json"})
        try:
            with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
                self._relay(response.status, response.headers, response.read())
        except urllib.error.HTTPError as error:                    # 메인 서버가 4xx·5xx 로 답한 경우 그대로 전달
            self._relay(error.code, error.headers, error.read())
        except (urllib.error.URLError, TimeoutError, OSError) as error:  # 메인 서버에 닿지 못한 경우
            self._json(502, {"detail": "메인 서버에 연결하지 못했습니다", "upstream": self.upstream, "reason": str(error)})

    def _relay(self, status, headers, body):
        self.send_response(status)
        self._cors()
        for name in PASS_HEADERS:
            if headers.get(name):
                self.send_header(name, headers[name])
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # ----- OPTIONS: 브라우저 사전 확인에만 답함 (메인 서버로 보내지 않음) -----
    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    # ----- 쓰기 요청: 모두 405 거부 (메인 서버로 보내지 않음) -----
    def _reject(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length:
            self.rfile.read(length)                                # 본문은 읽고 버림 (연결 정리용)
        self._json(405, {"detail": "읽기 전용 중계입니다. GET만 허용합니다.", "method": self.command},
                   extra_headers=[("Allow", "GET, OPTIONS")])

    do_POST = do_PUT = do_PATCH = do_DELETE = do_HEAD = _reject

    def log_message(self, fmt, *args):                             # 요청 기록을 창에 한 줄씩 표시
        sys.stderr.write("[중계] %s %s\n" % (self.address_string(), fmt % args))


def main():
    parser = argparse.ArgumentParser(description="읽기 전용 중계 서버 (GET만 전달)")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--upstream", default=DEFAULT_UPSTREAM, help="메인 API 서버 주소")
    args = parser.parse_args()
    ReadOnlyProxy.upstream = args.upstream
    try:
        server = ThreadingHTTPServer(("127.0.0.1", args.port), ReadOnlyProxy)  # 이 PC 안에서만 접속 가능
    except OSError as error:
        # 포트를 이미 쓰고 있으면 보통 중계가 벌써 켜져 있는 것
        print(f"{args.port} 포트를 열 수 없습니다 ({error}). 중계가 이미 실행 중일 수 있습니다.")
        sys.exit(1)
    print(f"읽기 전용 중계 시작: http://127.0.0.1:{args.port}  →  {args.upstream}")
    print("GET만 전달하고 쓰기 요청은 405로 거부합니다. 중지: Ctrl + C")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n중계를 멈췄습니다.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
