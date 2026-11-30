"""Serve the isolated WAFERS demo and its synthetic fleet data."""
import json
import os
from pathlib import Path
from secrets import compare_digest
from typing import Annotated

from fastapi import FastAPI, Form, Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pwdlib import PasswordHash
from starlette.middleware.sessions import SessionMiddleware


APP_DIR = Path(__file__).resolve().parent
DEMO_DIR = APP_DIR / "ion-mill-dashboard"
FLEET = json.loads((APP_DIR / "demo_fleet.json").read_text(encoding="utf-8"))
LOGIN_ID = os.environ["WAFERS_LOGIN_ID"]
LOGIN_PASSWORD_HASH = os.environ["WAFERS_LOGIN_PASSWORD_HASH"]
password_hasher = PasswordHash.recommended()

app = FastAPI(title="WAFERS Dashboard Lab")
app.add_middleware(
    SessionMiddleware,
    secret_key=os.environ["WAFERS_SESSION_SECRET"],
    session_cookie="wafers_lab_session",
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
    return JSONResponse(demo_summary(), headers={"Cache-Control": "no-store"})


@app.get("/api/demo-layout")
def demo_layout(request: Request) -> JSONResponse:
    headers = {"Cache-Control": "no-store"}
    if request.session.get("user_id") != LOGIN_ID:
        return JSONResponse({"detail": "Sign in required"}, status_code=401, headers=headers)
    return JSONResponse(
        {
            **demo_summary(),
            "modulesPerTool": FLEET["modulesPerTool"],
            "cases": FLEET["cases"],
        },
        headers=headers,
    )


@app.get("/")
@app.get("/login")
def login_page(request: Request) -> Response:
    headers = {"Cache-Control": "no-store"}

    if request.session.get("user_id") == LOGIN_ID:
        return RedirectResponse("/dashboard", status_code=303, headers=headers)

    return FileResponse(
        DEMO_DIR / "wafers_sign_in.html",
        media_type="text/html",
        headers=headers,
    )

@app.post("/login")
def sign_in(
    request: Request,
    employee_id: Annotated[str, Form(alias="employee-id")],
    password: Annotated[str, Form()],
) -> RedirectResponse:
    id_ok = compare_digest(employee_id.strip().encode(), LOGIN_ID.encode())
    password_ok = password_hasher.verify(password, LOGIN_PASSWORD_HASH)

    if not (id_ok and password_ok):
        return RedirectResponse("/login?error=1", status_code=303)

    request.session.clear()
    request.session["user_id"] = LOGIN_ID
    return RedirectResponse("/dashboard", status_code=303)


def private_page(request: Request, filename: str) -> Response:
    if request.session.get("user_id") != LOGIN_ID:
        return RedirectResponse("/login", status_code=303)
    return FileResponse(
        DEMO_DIR / filename,
        media_type="text/html",
        headers={"Cache-Control": "no-store"},
    )


@app.get("/dashboard")
@app.get("/aegisops_theme.html", include_in_schema=False)
def dashboard(request: Request) -> Response:
    return private_page(request, "aegisops_theme.html")


@app.get("/maintenance")
def maintenance_dashboard(request: Request) -> Response:
    return private_page(request, "maintenance.html")


@app.get("/ion-mill.html")
def cutaway(request: Request) -> Response:
    return private_page(request, "ion-mill.html")


@app.post("/logout")
def logout(request: Request) -> RedirectResponse:
    request.session.clear()
    return RedirectResponse("/login", status_code=303)
