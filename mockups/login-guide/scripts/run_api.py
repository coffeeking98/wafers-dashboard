"""컨테이너용 로컬 시험 API 실행: 이미 켜 둔 PostgreSQL(55440)에 시드를 넣고 API를 8100에 띄운다."""
import os, sys
from pathlib import Path

REPO = Path("/home/user/work/wafers-core")
sys.path.insert(0, str(REPO / "db" / "local"))
from init_local_db import ensure_local, init_db   # 저장소의 DB 초기화 함수 그대로 사용
import psycopg

ADMIN = "postgresql://postgres@127.0.0.1:55440/postgres"
DB = "postgresql://postgres@127.0.0.1:55440/wafers_local"

# DB가 없으면 만든다 (CREATE DATABASE는 autocommit 필요)
with psycopg.connect(ADMIN, autocommit=True) as conn:
    if not conn.execute("SELECT 1 FROM pg_database WHERE datname='wafers_local'").fetchone():
        conn.execute('CREATE DATABASE "wafers_local"')
ensure_local(DB)      # 로컬 주소인지 확인
init_db(DB)           # 테이블 + 로컬 시드 적재

# API 실행 (run_local.py 와 같은 환경변수)
os.environ["DATABASE_URL"] = DB.replace("postgresql://", "postgresql+psycopg://", 1)
os.environ["WAFERS_CORS_ORIGINS"] = "*"
sys.path.insert(0, str(REPO / "api"))
import uvicorn
uvicorn.run("app.main:app", host="127.0.0.1", port=8100, log_level="warning")
