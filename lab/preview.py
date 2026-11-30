"""Start the isolated preview on loopback with an ephemeral test account."""
import argparse
import os
from secrets import token_urlsafe

import uvicorn
from pwdlib import PasswordHash


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8772)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535")

    login_id = "asdf"
    password = token_urlsafe(12)
    os.environ["WAFERS_LOGIN_ID"] = login_id
    os.environ["WAFERS_LOGIN_PASSWORD_HASH"] = PasswordHash.recommended().hash(password)
    os.environ["WAFERS_SESSION_SECRET"] = token_urlsafe(32)

    print(f"WAFERS preview: http://127.0.0.1:{args.port}/login", flush=True)
    print(f"ID: {login_id}", flush=True)
    print(f"Password: {password}", flush=True)
    uvicorn.run("app.dashboard_server:app", host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
