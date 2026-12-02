"""Serve the role-based WAFERS preview and its synthetic fleet data."""
import json
import os
import re
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from secrets import compare_digest, token_urlsafe
from typing import Annotated, Literal
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request as UrlRequest
from urllib.request import urlopen

from fastapi import FastAPI, Form, Query, Request
from fastapi import Path as PathParam
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pwdlib import PasswordHash
from pydantic import BaseModel, Field
from starlette.middleware.sessions import SessionMiddleware

from .work_orders import WorkOrderError, WorkOrders


APP_DIR = Path(__file__).resolve().parent
DEMO_DIR = APP_DIR / "ion-mill-dashboard"
FLEET = json.loads((APP_DIR / "demo_fleet.json").read_text(encoding="utf-8"))
Role = Literal["operations", "maintenance", "admin"]
HOME = "/equipment"
NO_STORE = {"Cache-Control": "no-store"}
ROLE_LABELS = {"operations": "운영 계정", "maintenance": "설비 계정", "admin": "관리자 계정"}
LOCAL_PREVIEW_HOSTS = {"127.0.0.1", "::1", "localhost"}
QUICK_LOGIN = os.environ.get("WAFERS_ROLE_QUICK_LOGIN") == "1"
password_hasher = PasswordHash.recommended()


@dataclass(frozen=True)
class Account:
    role: Role
    password_hash: str


operations_id = os.environ["WAFERS_ROLE_OPERATIONS_ID"]
maintenance_id = os.environ["WAFERS_ROLE_MAINTENANCE_ID"]
if operations_id == maintenance_id:
    raise ValueError("The preview roles must use different IDs")
accounts = {
    operations_id: Account("operations", os.environ["WAFERS_ROLE_OPERATIONS_HASH"]),
    maintenance_id: Account("maintenance", os.environ["WAFERS_ROLE_MAINTENANCE_HASH"]),
}

admin_id = os.environ.get("WAFERS_ROLE_ADMIN_ID")
admin_hash = os.environ.get("WAFERS_ROLE_ADMIN_HASH")
if bool(admin_id) != bool(admin_hash):
    raise ValueError("Configure both WAFERS_ROLE_ADMIN_ID and WAFERS_ROLE_ADMIN_HASH")
if admin_id and admin_hash:
    if admin_id in accounts:
        raise ValueError("The admin account must use a distinct ID")
    accounts[admin_id] = Account("admin", admin_hash)

role_user_ids = {account.role: user_id for user_id, account in accounts.items()}
DB_PATH = Path(os.environ.get("WAFERS_WORKSPACE_DB", str(APP_DIR.parent / ".local" / "work-orders.sqlite3")))
work_orders = WorkOrders(DB_PATH)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if DATA_SOURCE == "demo":
        work_orders.initialize(FLEET["cases"], maintenance_id)
    else:
        # 메인 DB: 진행 중 작업지시가 없는 장비마다 최근 경보로 작업지시 생성 (멱등)
        try:
            core_post("/api/work-orders/sync", {"owner": maintenance_id})
        except CoreApiError as error:
            print(f"[warn] work order sync skipped: {error}", flush=True)
    yield


app = FastAPI(title="WAFERS Team Workspace", lifespan=lifespan)
app.add_middleware(
    SessionMiddleware,
    secret_key=os.environ["WAFERS_ROLE_SESSION_SECRET"],
    session_cookie="wafers_team_workspace_session",
    max_age=3600,
)
app.mount("/assets", StaticFiles(directory=DEMO_DIR / "assets"), name="assets")


# 실제 데이터: wafers-core API (docs/API_DASHBOARD.md). WAFERS_DATA_SOURCE=demo 이면 demo_fleet.json 사용.
CORE_API = os.environ.get("WAFERS_CORE_API", "http://127.0.0.1:8000").rstrip("/")
DATA_SOURCE = os.environ.get("WAFERS_DATA_SOURCE", "core")


class CoreApiError(RuntimeError):
    pass


def core_get(path: str, timeout: int = 10) -> dict:
    try:
        with urlopen(f"{CORE_API}{path}", timeout=timeout) as response:
            return json.load(response)
    except (URLError, TimeoutError, ValueError) as error:
        raise CoreApiError(f"core API unavailable: {path}") from error


class CoreApiRejected(RuntimeError):
    """core API가 4xx로 거절 (detail을 화면에 그대로 전달)."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def core_post(path: str, payload: dict) -> dict:
    return core_send("POST", path, payload)


def core_send(method: str, path: str, payload: dict | None = None) -> dict:
    request = UrlRequest(
        f"{CORE_API}{path}",
        data=None if payload is None else json.dumps(payload, default=str).encode(),
        headers={"Content-Type": "application/json"},
        method=method,
    )
    try:
        with urlopen(request, timeout=10) as response:
            return json.load(response)
    except HTTPError as error:
        if 400 <= error.code < 500:
            try:
                detail = json.load(error).get("detail", "saveError")
            except ValueError:
                detail = "saveError"
            raise CoreApiRejected(error.code, detail if isinstance(detail, str) else "saveError") from error
        raise CoreApiError(f"core API error: {path}") from error
    except (URLError, TimeoutError, ValueError) as error:
        raise CoreApiError(f"core API unavailable: {path}") from error


def live_fleet(replay_minutes: int | None = None) -> dict:
    """core API의 /api/fleet/summary + /api/tools 를 기존 데모 응답 형태로 변환."""
    query = "" if replay_minutes is None else "?" + urlencode({"replay_minutes": replay_minutes})
    summary = core_get("/api/fleet/summary" + query)
    tools = core_get("/api/tools" + query)["tools"]
    cases = {}
    for tool in tools:
        alarm = tool["active_alarm"]
        cases[tool["tool_id"]] = {
            "status": tool["status"],
            "fault": tool["fault"],
            "score": tool["score"] or 0.0,
            "pressure": None,  # 냉각압력 값은 화면에서 제거 (API_DASHBOARD.md §4)
            "p1_prob": tool["p1_prob"],
            "p2_prob": tool["p2_prob"],
            "detectedAt": alarm["fired_ts"][11:16] if alarm else None,
            "alarm": alarm,
            "asOf": tool["as_of"],
        }
    return {
        "mode": "live",
        "modelVersion": summary["model_version"],
        "replayMinutes": summary.get("replayMinutes"),
        "replayMaxMinutes": summary.get("replayMaxMinutes"),
        "toolCount": len(tools) // FLEET["modulesPerTool"],
        "modulesPerTool": FLEET["modulesPerTool"],
        "total": summary["total"],
        "monitored": summary["monitored"],
        "counts": summary["counts"],
        "activeAlarms": summary["activeAlarms"],
        "alarmsLast24h": summary["alarmsLast24h"],
        "cases": cases,
    }


def core_unavailable() -> JSONResponse:
    return JSONResponse({"detail": "core_api_unavailable"}, status_code=502, headers=NO_STORE)


def demo_summary() -> dict:
    total = FLEET["toolCount"] * FLEET["modulesPerTool"]
    counts = dict.fromkeys(("normal", "watch", "priority", "hold"), 0)
    counts["normal"] = total
    for case in FLEET["cases"].values():
        status = case.get("status", "normal")
        if status != "normal":
            counts["normal"] -= 1
            counts[status] += 1
    return {
        "mode": "demo",
        "toolCount": FLEET["toolCount"],
        "total": total,
        "monitored": total - counts["hold"],
        "counts": counts,
        "deliveryPercent": FLEET["deliveryPercent"],
        "latencyMs": FLEET["latencyMs"],
    }


@app.get("/api/db-status")
def db_status() -> JSONResponse:
    try:
        health = core_get("/health/db", timeout=3)
        connected = isinstance(health, dict) and health.get("database") == "connected"
    except CoreApiError:
        connected = False
    return JSONResponse(
        {"connected": connected},
        status_code=200 if connected else 503,
        headers=NO_STORE,
    )


@app.get("/api/demo-status")
def demo_status(request: Request) -> JSONResponse:
    if current_account(request) is None:
        return JSONResponse({"detail": "sign_in"}, status_code=401, headers=NO_STORE)
    if DATA_SOURCE == "demo":
        return JSONResponse(demo_summary(), headers=NO_STORE)
    try:
        fleet = live_fleet()
    except CoreApiError:
        return core_unavailable()
    fleet.pop("cases")
    return JSONResponse(fleet, headers=NO_STORE)


def current_account(request: Request) -> Account | None:
    return accounts.get(request.session.get("user_id"))


def fleet_layout(request: Request, role: Role, replay_minutes: int | None = None) -> JSONResponse:
    account = current_account(request)
    if account is None:
        return JSONResponse({"detail": "Sign in required"}, status_code=401, headers=NO_STORE)
    if role == "maintenance" and account.role != role:
        return JSONResponse({"detail": "Team access required"}, status_code=403, headers=NO_STORE)

    # 운영·정비 설비 화면 모두 실데이터 (WAFERS_DATA_SOURCE=demo 일 때만 demo_fleet.json)
    if DATA_SOURCE != "demo":
        try:
            return JSONResponse(live_fleet(replay_minutes), headers=NO_STORE)
        except CoreApiError:
            return core_unavailable()

    cases = FLEET["cases"]
    if role == "operations":
        shared_fields = ("status", "fault", "score", "pressure")
        cases = {
            module_id: {field: case[field] for field in shared_fields if field in case}
            for module_id, case in cases.items()
        }
    return JSONResponse(
        {
            **demo_summary(),
            "modulesPerTool": FLEET["modulesPerTool"],
            "cases": cases,
        },
        headers=NO_STORE,
    )


@app.get("/api/operations-layout")
def operations_layout(
    request: Request, replay_minutes: Annotated[int | None, Query(ge=0, le=10_000_000)] = None
) -> JSONResponse:
    return fleet_layout(request, "operations", replay_minutes)


@app.get("/api/maintenance-layout")
def maintenance_layout(
    request: Request, replay_minutes: Annotated[int | None, Query(ge=0, le=10_000_000)] = None
) -> JSONResponse:
    return fleet_layout(request, "maintenance", replay_minutes)


@app.get("/api/fleet/trend")
def fleet_trend(
    request: Request,
    hours: Annotated[int, Query(ge=1, le=720)] = 24,
    step_minutes: Annotated[int, Query(ge=10, le=1440)] = 60,
    replay_minutes: Annotated[int | None, Query(ge=0, le=10_000_000)] = None,
) -> JSONResponse:
    if current_account(request) is None:
        return JSONResponse({"detail": "Sign in required"}, status_code=401, headers=NO_STORE)
    params = {"hours": hours, "step_minutes": step_minutes}
    if replay_minutes is not None:
        params["replay_minutes"] = replay_minutes
    try:
        return JSONResponse(core_get(f"/api/fleet/trend?{urlencode(params)}"), headers=NO_STORE)
    except CoreApiError:
        return core_unavailable()


@app.get("/api/tools/{tool_id}/predictions")
def tool_predictions(
    tool_id: Annotated[str, PathParam(pattern=r"^\d{2}M\d{2}$")],
    request: Request,
    hours: Annotated[float, Query(gt=0, le=720)] = 24,
    step_minutes: Annotated[int, Query(ge=10, le=1440)] = 10,
    replay_minutes: Annotated[int | None, Query(ge=0, le=10_000_000)] = None,
) -> JSONResponse:
    if current_account(request) is None:
        return JSONResponse({"detail": "Sign in required"}, status_code=401, headers=NO_STORE)
    params = {"hours": hours, "step_minutes": step_minutes}
    if replay_minutes is not None:
        params["replay_minutes"] = replay_minutes
    query = urlencode(params)
    try:
        return JSONResponse(core_get(f"/api/tools/{tool_id}/predictions?{query}"), headers=NO_STORE)
    except CoreApiError:
        return core_unavailable()


@app.get("/api/alarms/{alarm_id}")
def alarm_detail(alarm_id: Annotated[int, PathParam(ge=1)], request: Request) -> JSONResponse:
    if current_account(request) is None:
        return JSONResponse({"detail": "Sign in required"}, status_code=401, headers=NO_STORE)
    try:
        return JSONResponse(core_get(f"/api/alarms/{alarm_id}"), headers=NO_STORE)
    except CoreApiError:
        return core_unavailable()


# ── 정비 기록 (설비 화면): 저장·수정·삭제. 작성자는 로그인 세션 사용자, 변경 요청은 X-Workflow-Token 확인 ──
class MaintenanceLogIn(BaseModel):
    tool_id: Annotated[str, Field(pattern=r"^\d{2}M\d{2}$")]
    alarm_id: Annotated[int | None, Field(ge=1)] = None
    logged_at: datetime
    log_type: Literal["depart", "arrive", "inspect", "done", "other"]
    content: Annotated[str, Field(max_length=1000)] = ""


def _log_guard(request: Request) -> JSONResponse | None:
    account = current_account(request)
    if account is None:
        return JSONResponse({"detail": "sign_in"}, status_code=401, headers=NO_STORE)
    if account.role == "admin":
        return JSONResponse({"detail": "invalid_role"}, status_code=403, headers=NO_STORE)
    token = request.headers.get("X-Workflow-Token", "")
    expected = request.session.get("workflow_token", "")
    if not expected or not compare_digest(token.encode(), expected.encode()):
        return JSONResponse({"detail": "invalid_token"}, status_code=403, headers=NO_STORE)
    return None


def _core_call(method: str, path: str, payload: dict | None = None, status_code: int = 200) -> JSONResponse:
    try:
        return JSONResponse(core_send(method, path, payload), status_code=status_code, headers=NO_STORE)
    except CoreApiRejected as error:
        return JSONResponse({"detail": error.detail}, status_code=error.status_code, headers=NO_STORE)
    except CoreApiError:
        return core_unavailable()


@app.get("/api/maintenance-logs")
def list_maintenance_logs(
    request: Request, tool_id: Annotated[str, Query(pattern=r"^\d{2}M\d{2}$")]
) -> JSONResponse:
    if current_account(request) is None:
        return JSONResponse({"detail": "sign_in"}, status_code=401, headers=NO_STORE)
    try:
        data = core_get(f"/api/maintenance-logs?{urlencode({'tool_id': tool_id})}")
    except CoreApiError:
        return core_unavailable()
    return JSONResponse(
        {**data, "account": request.session["user_id"], "token": request.session["workflow_token"]},
        headers=NO_STORE,
    )


@app.post("/api/maintenance-logs")
def create_maintenance_log(body: MaintenanceLogIn, request: Request) -> JSONResponse:
    if (denied := _log_guard(request)) is not None:
        return denied
    return _core_call("POST", "/api/maintenance-logs",
                      {**body.model_dump(), "author": request.session["user_id"]}, status_code=201)


@app.put("/api/maintenance-logs/{log_id}")
def update_maintenance_log(
    log_id: Annotated[int, PathParam(ge=1)], body: MaintenanceLogIn, request: Request
) -> JSONResponse:
    if (denied := _log_guard(request)) is not None:
        return denied
    payload = body.model_dump(include={"logged_at", "log_type", "content"})
    return _core_call("PUT", f"/api/maintenance-logs/{log_id}",
                      {**payload, "author": request.session["user_id"]})


@app.delete("/api/maintenance-logs/{log_id}")
def delete_maintenance_log(log_id: Annotated[int, PathParam(ge=1)], request: Request) -> JSONResponse:
    if (denied := _log_guard(request)) is not None:
        return denied
    return _core_call("DELETE", f"/api/maintenance-logs/{log_id}")


class WorkChange(BaseModel):
    action: Literal["submit", "approve", "reject", "complete", "restore"]
    version: Annotated[int, Field(ge=0)]
    note: Annotated[str, Field(max_length=600)] = ""
    scheduled_on: date | None = None


def live_work_snapshot() -> dict:
    """메인 DB 작업지시 + 현재 활성 경보(최근 이상 알림)."""
    snapshot = core_get("/api/work-orders")
    fleet = live_fleet()
    alerts = [
        {"module_id": module_id, "fault": case["fault"], "severity": case["status"], "time": case["detectedAt"]}
        for module_id, case in fleet["cases"].items() if case.get("fault") and case.get("detectedAt")
    ]
    for order in snapshot["orders"]:
        order["pressure"] = None
    return {
        **snapshot,
        "module_total": fleet["total"],
        "alerts": sorted(alerts, key=lambda alert: alert["time"], reverse=True),
    }


def workspace_data(request: Request, account: Account) -> JSONResponse:
    if DATA_SOURCE == "demo":
        snapshot = work_orders.snapshot(FLEET)
    else:
        try:
            snapshot = live_work_snapshot()
        except CoreApiError:
            return core_unavailable()
    return JSONResponse({
        **snapshot,
        "role": account.role,
        "account": request.session["user_id"],
        "token": request.session["workflow_token"],
    }, headers=NO_STORE)


@app.get("/api/work-orders")
def list_work_orders(request: Request) -> JSONResponse:
    account = current_account(request)
    if account is None:
        return JSONResponse({"detail": "sign_in"}, status_code=401, headers=NO_STORE)
    return workspace_data(request, account)


@app.post("/api/work-orders/{module_id}")
def change_work_order(module_id: str, change: WorkChange, request: Request) -> JSONResponse:
    account = current_account(request)
    if account is None:
        return JSONResponse({"detail": "sign_in"}, status_code=401, headers=NO_STORE)
    if account.role == "admin":
        return JSONResponse({"detail": "invalid_role"}, status_code=403, headers=NO_STORE)
    token = request.headers.get("X-Workflow-Token", "")
    expected_token = request.session.get("workflow_token", "")
    if not expected_token or not compare_digest(token.encode(), expected_token.encode()):
        return JSONResponse({"detail": "invalid_token"}, status_code=403, headers=NO_STORE)
    if DATA_SOURCE == "demo":
        try:
            work_orders.transition(
                module_id, change.action, request.session["user_id"], account.role,
                change.version, change.note, change.scheduled_on,
            )
        except WorkOrderError as error:
            return JSONResponse({"detail": str(error)}, status_code=error.status_code, headers=NO_STORE)
        return workspace_data(request, account)
    if not re.fullmatch(r"\d{2}M\d{2}", module_id):
        return JSONResponse({"detail": "order_missing"}, status_code=404, headers=NO_STORE)
    try:
        # actor/role은 브라우저 입력이 아니라 서버 세션 값으로 전달
        core_post(f"/api/work-orders/{module_id}/transition", {
            **change.model_dump(),
            "actor": request.session["user_id"],
            "role": account.role,
        })
    except CoreApiRejected as error:
        return JSONResponse({"detail": error.detail}, status_code=error.status_code, headers=NO_STORE)
    except CoreApiError:
        return core_unavailable()
    return workspace_data(request, account)


@app.get("/")
@app.get("/login")
def login_page(request: Request) -> Response:
    if current_account(request) is not None:
        return RedirectResponse(HOME, status_code=303, headers=NO_STORE)

    filename = DEMO_DIR / "wafers_sign_in.html"
    if not quick_login_allowed(request):
        return FileResponse(filename, media_type="text/html", headers=NO_STORE)

    page = filename.read_text(encoding="utf-8").replace('id="quick-login" hidden', 'id="quick-login"', 1)
    if "admin" in role_user_ids:
        page = page.replace('id="quick-login-admin" hidden', 'id="quick-login-admin"', 1)
    return HTMLResponse(page, headers=NO_STORE)


def quick_login_allowed(request: Request) -> bool:
    return (
        QUICK_LOGIN
        and request.client is not None
        and request.client.host in LOCAL_PREVIEW_HOSTS
        and request.url.hostname in LOCAL_PREVIEW_HOSTS
    )


def start_session(request: Request, user_id: str) -> RedirectResponse:
    request.session.clear()
    request.session["user_id"] = user_id
    request.session["workflow_token"] = token_urlsafe(24)
    return RedirectResponse(HOME, status_code=303, headers=NO_STORE)


@app.post("/login")
def sign_in(
    request: Request,
    employee_id: Annotated[str, Form(alias="employee-id")],
    password: Annotated[str, Form()],
) -> RedirectResponse:
    user_id = employee_id.strip()
    account = accounts.get(user_id)
    credential = account or accounts[operations_id]
    password_ok = password_hasher.verify(password, credential.password_hash)

    if account is None or not password_ok:
        return RedirectResponse("/login?error=1", status_code=303, headers=NO_STORE)

    return start_session(request, user_id)


@app.post("/login/quick", include_in_schema=False)
def quick_sign_in(request: Request, role: Annotated[Role, Form()]) -> Response:
    user_id = role_user_ids.get(role)
    if user_id is None or not quick_login_allowed(request):
        return Response(status_code=404, headers=NO_STORE)
    if request.headers.get("origin") != f"{request.url.scheme}://{request.url.netloc}":
        return Response(status_code=403, headers=NO_STORE)
    if current_account(request) is not None:
        return RedirectResponse(HOME, status_code=303, headers=NO_STORE)
    return start_session(request, user_id)


def private_page(request: Request, filename: str, role: Role | None = None) -> Response:
    account = current_account(request)
    if account is None:
        return RedirectResponse("/login", status_code=303, headers=NO_STORE)
    if role is not None and account.role != role:
        return RedirectResponse(HOME, status_code=303, headers=NO_STORE)
    return FileResponse(
        DEMO_DIR / filename,
        media_type="text/html",
        headers=NO_STORE,
    )


@app.get("/maintenance")
def maintenance_dashboard(request: Request) -> Response:
    return private_page(request, "maintenance.html", "maintenance")


@app.get("/overview")
def overview(request: Request) -> Response:
    target = HOME if current_account(request) else "/login"
    return RedirectResponse(target, status_code=303, headers=NO_STORE)


@app.get("/dashboard")
@app.get("/aegisops_theme.html", include_in_schema=False)
@app.get("/equipment")
@app.get("/maintenance-work")
def workspace(request: Request) -> Response:
    account = current_account(request)
    if account is None:
        return RedirectResponse("/login", status_code=303, headers=NO_STORE)
    page = (DEMO_DIR / "aegisops_theme.html").read_text(encoding="utf-8")
    page = page.replace('data-account-role=""', f'data-account-role="{account.role}"', 1)
    return HTMLResponse(page.replace("<!-- 로그인 역할 -->", ROLE_LABELS[account.role], 1), headers=NO_STORE)


@app.get("/ion-mill.html")
def cutaway(request: Request) -> Response:
    return private_page(request, "ion-mill.html")


@app.post("/logout")
def logout(request: Request) -> RedirectResponse:
    request.session.clear()
    return RedirectResponse("/login", status_code=303, headers=NO_STORE)
