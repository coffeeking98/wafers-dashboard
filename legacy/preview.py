"""Run the team dashboard prototype on the local computer."""
import argparse
import os
import socket
from secrets import token_urlsafe

import uvicorn
from pwdlib import PasswordHash

from src.config import DEFAULT_HOST, DEFAULT_PORT


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument(
        "--host", default=DEFAULT_HOST,
        help="0.0.0.0 이면 같은 네트워크의 다른 PC에서 접속 가능",
    )
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535")

    hasher = PasswordHash.recommended()
    operations_password = os.getenv("WAFERS_DEMO_OPERATIONS_PASSWORD") or token_urlsafe(9)
    maintenance_password = os.getenv("WAFERS_DEMO_MAINTENANCE_PASSWORD") or token_urlsafe(9)
    admin_password = os.getenv("WAFERS_DEMO_ADMIN_PASSWORD") or token_urlsafe(9)
    os.environ.update(
        WAFERS_ROLE_OPERATIONS_ID="운영 책임자",
        WAFERS_ROLE_OPERATIONS_HASH=hasher.hash(operations_password),
        WAFERS_ROLE_MAINTENANCE_ID="설비 책임자",
        WAFERS_ROLE_MAINTENANCE_HASH=hasher.hash(maintenance_password),
        WAFERS_ROLE_ADMIN_ID="관리자",
        WAFERS_ROLE_ADMIN_HASH=hasher.hash(admin_password),
        WAFERS_ROLE_SESSION_SECRET=token_urlsafe(32),
        WAFERS_ROLE_QUICK_LOGIN="1",
        # if args.host in {"127.0.0.1", "::1", "localhost"} else "0"
    )
    print(f"WAFERS team workspace: http://{DEFAULT_HOST}:{args.port}/login", flush=True)
    if args.host == "0.0.0.0":
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
                probe.connect(("10.255.255.255", 1))  # 패킷 전송 없음: 기본 경로의 내 IP만 확인
                lan_ip = probe.getsockname()[0]
            print(f"LAN access: http://{lan_ip}:{args.port}/login", flush=True)
        except OSError:
            pass
    print(f"Operations ID: 운영 책임자 / Password: {operations_password}", flush=True)
    print(f"Maintenance ID: 설비 책임자 / Password: {maintenance_password}", flush=True)
    print(f"Admin ID: 관리자 / Password: {admin_password}", flush=True)
    uvicorn.run("app.dashboard_server:app", host=args.host, port=args.port)


if __name__ == "__main__":
    main()
