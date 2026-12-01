"""Serve the role-based WAFERS preview and its synthetic fleet data."""
import json
import os
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from secrets import compare_digest, token_urlsafe
from typing import Annotated, Literal

from fastapi import FastAPI, Form, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pwdlib import PasswordHash
from pydantic import BaseModel, Field
from starlette.middleware.sessions import SessionMiddleware

from .work_orders import WorkOrderError, WorkOrders


APP_DIR = Path(__file__).resolve().parent
DEMO_DIR = APP_DIR / "ion-mill-dashboard"
FLEET = json.loads((APP_DIR / "demo_fleet.json").read_text(encoding="utf-8"))
Role = Literal["operations", "maintenance"]
HOME = {"operations": "/dashboard", "maintenance": "/maintenance"}
NO_STORE = {"Cache-Control": "no-store"}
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
DEMO_LOGIN_ENABLED = os.getenv("WAFERS_WORKSPACE_DEMO_LOGIN") == "1"
DEMO_ACCOUNTS: dict[Role, str] = {"operations": operations_id, "maintenance": maintenance_id}

WORKSPACE_PAGES = {"operations": "aegisops_theme.html", "maintenance": "maintenance.html"}
DB_PATH = Path(os.environ.get("WAFERS_WORKSPACE_DB", str(APP_DIR.parent / ".local" / "work-orders.sqlite3")))
work_orders = WorkOrders(DB_PATH)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    work_orders.initialize(FLEET["cases"], maintenance_id)
    yield


app = FastAPI(title="WAFERS Team Workspace", lifespan=lifespan)
app.add_middleware(
    SessionMiddleware,
    secret_key=os.environ["WAFERS_ROLE_SESSION_SECRET"],
    session_cookie="wafers_team_workspace_session",
    max_age=3600,
)
app.mount("/assets", StaticFiles(directory=DEMO_DIR / "assets"), name="assets")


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


@app.get("/api/demo-status")
def demo_status() -> JSONResponse:
    return JSONResponse(demo_summary(), headers=NO_STORE)


def current_account(request: Request) -> Account | None:
    return accounts.get(request.session.get("user_id"))


def can_use_demo_login(request: Request) -> bool:
    loopback = {"127.0.0.1", "::1"}
    return (
        DEMO_LOGIN_ENABLED
        and request.client is not None
        and request.client.host in loopback
        and request.url.hostname in loopback | {"localhost"}
    )


def fleet_layout(request: Request, role: Role) -> JSONResponse:
    account = current_account(request)
    if account is None:
        return JSONResponse({"detail": "Sign in required"}, status_code=401, headers=NO_STORE)
    if account.role != role:
        return JSONResponse({"detail": "Team access required"}, status_code=403, headers=NO_STORE)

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
def operations_layout(request: Request) -> JSONResponse:
    return fleet_layout(request, "operations")


@app.get("/api/maintenance-layout")
def maintenance_layout(request: Request) -> JSONResponse:
    return fleet_layout(request, "maintenance")


class WorkChange(BaseModel):
    action: Literal["submit", "approve", "reject", "complete", "restore"]
    version: Annotated[int, Field(ge=0)]
    note: Annotated[str, Field(max_length=600)] = ""
    scheduled_on: date | None = None


def workspace_data(request: Request, account: Account) -> JSONResponse:
    return JSONResponse({
        **work_orders.snapshot(FLEET),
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
    token = request.headers.get("X-Workflow-Token", "")
    expected_token = request.session.get("workflow_token", "")
    if not expected_token or not compare_digest(token.encode(), expected_token.encode()):
        return JSONResponse({"detail": "invalid_token"}, status_code=403, headers=NO_STORE)
    try:
        work_orders.transition(
            module_id, change.action, request.session["user_id"], account.role,
            change.version, change.note, change.scheduled_on,
        )
    except WorkOrderError as error:
        return JSONResponse({"detail": str(error)}, status_code=error.status_code, headers=NO_STORE)
    return workspace_data(request, account)


@app.get("/")
@app.get("/login")
def login_page(request: Request) -> Response:
    account = current_account(request)
    if account is not None:
        return RedirectResponse(HOME[account.role], status_code=303, headers=NO_STORE)

    page = DEMO_DIR / "wafers_sign_in.html"
    if can_use_demo_login(request):
        demo_token = request.session.get("demo_login_token")
        if not demo_token:
            demo_token = token_urlsafe(24)
            request.session["demo_login_token"] = demo_token
        markup = page.read_text(encoding="utf-8")
        markup = markup.replace("data-demo-sign-in hidden", "data-demo-sign-in", 1)
        return HTMLResponse(markup.replace("%%DEMO_LOGIN_TOKEN%%", demo_token, 1), headers=NO_STORE)
    return FileResponse(page, media_type="text/html", headers=NO_STORE)


def begin_session(request: Request, user_id: str) -> RedirectResponse:
    request.session.clear()
    request.session["user_id"] = user_id
    request.session["workflow_token"] = token_urlsafe(24)
    return RedirectResponse(HOME[accounts[user_id].role], status_code=303, headers=NO_STORE)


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

    return begin_session(request, user_id)


@app.post("/demo-login")
def demo_sign_in(
    request: Request,
    role: Annotated[Role, Form()],
    demo_token: Annotated[str, Form(alias="demo-token")],
) -> Response:
    if not can_use_demo_login(request):
        return Response(status_code=404, headers=NO_STORE)
    expected_token = request.session.get("demo_login_token", "")
    if not expected_token or not compare_digest(expected_token.encode(), demo_token.encode()):
        return RedirectResponse("/login?demo=expired", status_code=303, headers=NO_STORE)
    return begin_session(request, DEMO_ACCOUNTS[role])


def private_page(request: Request, filename: str, role: Role) -> Response:
    account = current_account(request)
    if account is None:
        return RedirectResponse("/login", status_code=303, headers=NO_STORE)
    if account.role != role:
        return RedirectResponse(HOME[account.role], status_code=303, headers=NO_STORE)
    return FileResponse(
        DEMO_DIR / filename,
        media_type="text/html",
        headers=NO_STORE,
    )


@app.get("/dashboard")
@app.get("/aegisops_theme.html", include_in_schema=False)
def dashboard(request: Request) -> Response:
    return private_page(request, "aegisops_theme.html", "operations")


@app.get("/maintenance")
def maintenance_dashboard(request: Request) -> Response:
    return private_page(request, "maintenance.html", "maintenance")


@app.get("/overview")
def overview(request: Request) -> Response:
    account = current_account(request)
    return RedirectResponse(HOME[account.role] if account else "/login", status_code=303, headers=NO_STORE)


@app.get("/equipment")
@app.get("/maintenance-work")
def workspace(request: Request) -> Response:
    account = current_account(request)
    if account is None:
        return RedirectResponse("/login", status_code=303, headers=NO_STORE)
    return private_page(request, WORKSPACE_PAGES[account.role], account.role)


@app.get("/ion-mill.html")
def cutaway(request: Request) -> Response:
    return private_page(request, "ion-mill.html", "maintenance")


@app.post("/logout")
def logout(request: Request) -> RedirectResponse:
    request.session.clear()
    return RedirectResponse("/login", status_code=303, headers=NO_STORE)
