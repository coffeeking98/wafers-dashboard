"""Local demo work orders for the role-based workspace."""
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import sqlite3


KST = timezone(timedelta(hours=9))
TRANSITIONS = {
    "submit": ("maintenance", {"review", "rejected"}, "pending"),
    "approve": ("operations", {"pending"}, "approved"),
    "reject": ("operations", {"pending"}, "rejected"),
    "complete": ("maintenance", {"approved"}, "completed"),
    "restore": ("operations", {"completed"}, "returned"),
}
DEMO_SCHEDULE = {
    "progress": ("approved", 1, 1),
    "waiting": ("review", -1, None),
}


def today() -> date:
    return datetime.now(KST).date()


class WorkOrderError(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code


class WorkOrders:
    def __init__(self, path: Path):
        self.path = path

    def connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.path, timeout=5)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    def initialize(self, cases: dict, owner: str) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self.connect()) as connection, connection:
            connection.executescript("""
                CREATE TABLE IF NOT EXISTS work_orders (
                    module_id TEXT PRIMARY KEY,
                    owner TEXT NOT NULL,
                    due_on TEXT NOT NULL,
                    scheduled_on TEXT,
                    status TEXT NOT NULL,
                    version INTEGER NOT NULL DEFAULT 0
                );
                CREATE TABLE IF NOT EXISTS work_history (
                    id INTEGER PRIMARY KEY,
                    module_id TEXT NOT NULL REFERENCES work_orders(module_id),
                    action TEXT NOT NULL,
                    actor TEXT NOT NULL,
                    role TEXT NOT NULL,
                    note TEXT NOT NULL,
                    at TEXT NOT NULL
                );
            """)
            # Preserve demo work when the configured maintenance account ID changes.
            if owner != "lab-maintenance":
                connection.execute(
                    """UPDATE work_orders SET owner = ?, version = version + 1
                       WHERE owner = 'lab-maintenance'""",
                    (owner,),
                )
            base_date = today()
            for module_id, case in cases.items():
                if not case.get("fault"):
                    continue
                status, due_offset, schedule_offset = DEMO_SCHEDULE.get(case.get("work"), ("review", 0, None))
                if case["fault"] == "high-pressure":
                    status, due_offset, schedule_offset = "pending", 2, 2
                due_on = base_date + timedelta(days=due_offset)
                scheduled_on = (base_date + timedelta(days=schedule_offset)).isoformat() if schedule_offset is not None else None
                connection.execute(
                    """INSERT OR IGNORE INTO work_orders (module_id, owner, due_on, scheduled_on, status)
                       VALUES (?, ?, ?, ?, ?)""",
                    (module_id, owner, due_on.isoformat(), scheduled_on, status),
                )

    def snapshot(self, fleet: dict) -> dict:
        with closing(self.connect()) as connection, connection:
            connection.execute("BEGIN")
            orders = [dict(row) for row in connection.execute(
                "SELECT * FROM work_orders ORDER BY due_on, module_id"
            )]
            history = [dict(row) for row in connection.execute(
                "SELECT * FROM work_history ORDER BY id DESC"
            )]
        cases = fleet["cases"]
        alerts = [
            {"module_id": module_id, "fault": case["fault"], "severity": case["status"], "time": case["detectedAt"]}
            for module_id, case in cases.items() if case.get("fault") and case.get("detectedAt")
        ]
        return {
            "today": today().isoformat(),
            "module_total": fleet["toolCount"] * fleet["modulesPerTool"],
            "orders": [
                {
                    **order,
                    "fault": cases[order["module_id"]]["fault"],
                    "severity": cases[order["module_id"]]["status"],
                    "pressure": cases[order["module_id"]]["pressure"],
                }
                for order in orders
            ],
            "history": history,
            "alerts": sorted(alerts, key=lambda alert: alert["time"], reverse=True),
        }

    def transition(
        self, module_id: str, action: str, actor: str, role: str,
        version: int, note: str, schedule: date | None,
    ) -> None:
        required_role, allowed_statuses, destination = TRANSITIONS[action]
        if role != required_role:
            raise WorkOrderError(403, "invalid_role")
        note = note.strip()
        if action in {"submit", "reject", "complete"} and not note:
            raise WorkOrderError(422, "note_required")
        if action == "submit" and (schedule is None or schedule < today()):
            raise WorkOrderError(422, "schedule_required")

        with closing(self.connect()) as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            order = connection.execute(
                "SELECT * FROM work_orders WHERE module_id = ?", (module_id,)
            ).fetchone()
            if order is None:
                raise WorkOrderError(404, "order_missing")
            if role == "maintenance" and order["owner"] != actor:
                raise WorkOrderError(403, "not_assigned")
            if order["version"] != version or order["status"] not in allowed_statuses:
                raise WorkOrderError(409, "state_changed")
            scheduled_on = schedule.isoformat() if action == "submit" and schedule else order["scheduled_on"]
            connection.execute(
                """UPDATE work_orders SET status = ?, scheduled_on = ?, version = version + 1
                   WHERE module_id = ?""",
                (destination, scheduled_on, module_id),
            )
            connection.execute(
                """INSERT INTO work_history (module_id, action, actor, role, note, at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (module_id, action, actor, role, note, datetime.now(KST).isoformat(timespec="seconds")),
            )
