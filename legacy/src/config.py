"""Paths and defaults shared by the WAFERS dashboard and its launcher."""

import os
from pathlib import Path


WORKSPACE_DIR = Path(__file__).resolve().parent.parent
WEB_DIR = WORKSPACE_DIR / "app" / "web"
ASSETS_DIR = WEB_DIR / "assets"
DEMO_FLEET_PATH = WORKSPACE_DIR.parent / "data" / "demo" / "demo_fleet.json"
DEFAULT_WORKSPACE_DB = WORKSPACE_DIR / ".local" / "work-orders.sqlite3"

DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8774
DEFAULT_CORE_API = "http://127.0.0.1:8000"
DEFAULT_DATA_SOURCE = "core"


# 서버가 설정을 가져가는 시점에 실행 환경의 값을 읽는다.
def core_api_url() -> str:
    return os.environ.get("WAFERS_CORE_API", DEFAULT_CORE_API).rstrip("/")


def data_source() -> str:
    return os.environ.get("WAFERS_DATA_SOURCE", DEFAULT_DATA_SOURCE)


def workspace_db_path() -> Path:
    return Path(os.environ.get("WAFERS_WORKSPACE_DB", str(DEFAULT_WORKSPACE_DB)))
