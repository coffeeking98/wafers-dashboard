"""Run the team dashboard prototype on the local computer."""
import argparse
import os
from secrets import token_urlsafe

import uvicorn
from pwdlib import PasswordHash


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8774)
    parser.add_argument("--demo-login", action="store_true", help="Enable one-click sign-in for local demos")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535")

    hasher = PasswordHash.recommended()
    operations_password = os.getenv("WAFERS_DEMO_OPERATIONS_PASSWORD") or token_urlsafe(9)
    maintenance_password = os.getenv("WAFERS_DEMO_MAINTENANCE_PASSWORD") or token_urlsafe(9)
    os.environ.update(
        WAFERS_ROLE_OPERATIONS_ID="asdf",
        WAFERS_ROLE_OPERATIONS_HASH=hasher.hash(operations_password),
        WAFERS_ROLE_MAINTENANCE_ID="qwer",
        WAFERS_ROLE_MAINTENANCE_HASH=hasher.hash(maintenance_password),
        WAFERS_ROLE_SESSION_SECRET=token_urlsafe(32),
        WAFERS_WORKSPACE_DEMO_LOGIN="1" if args.demo_login else "0",
    )
    print(f"WAFERS team workspace: http://127.0.0.1:{args.port}/login", flush=True)
    if args.demo_login:
        print("One-click demo login enabled for localhost.", flush=True)
    print(f"Operations ID: asdf / Password: {operations_password}", flush=True)
    print(f"Maintenance ID: qwer / Password: {maintenance_password}", flush=True)
    uvicorn.run("app.dashboard_server:app", host="127.0.0.1", port=args.port, proxy_headers=False)


if __name__ == "__main__":
    main()
