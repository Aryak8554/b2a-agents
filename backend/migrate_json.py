"""Migrate Phase I JSON test data (src/data/*.json) into Phase II SQLite tables."""
import json
from datetime import datetime, timezone
from pathlib import Path

from db import get_conn, hash_secret, init_db
from scoring import recommend_channel, risk_scorenpm

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "src" / "data"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def migrate(force_if_empty: bool = False):
    """Idempotently load agents, customers, and payments JSON into SQLite."""
    init_db()
    conn = get_conn()
    try:
        if force_if_empty:
            existing = conn.execute("SELECT COUNT(*) FROM cases").fetchone()[0]
            if existing > 0:
                return {"skipped": True, "cases": existing}

        agents = json.loads((DATA_DIR / "agents.json").read_text(encoding="utf-8"))
        customers = json.loads((DATA_DIR / "customers.json").read_text(encoding="utf-8"))
        payments = json.loads((DATA_DIR / "payments.json").read_text(encoding="utf-8"))

        for a in agents:
            conn.execute(
                """
                INSERT OR REPLACE INTO users (id, name, password_hash, mpin_hash, role, branch, pincode)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    a["id"],
                    a["name"],
                    hash_secret(a["password"]),
                    hash_secret(a["mpin"]),
                    a["role"],
                    a["branch"],
                    a["pincode"],
                ),
            )

        ts = now_iso()
        for c in customers:
            score, level, reasons = risk_score(c["dpd"], c["missedEmi"], c["brokenPromises"])
            channel = recommend_channel(score, c["status"])
            conn.execute(
                """
                INSERT OR IGNORE INTO cases (
                    id, name, phone, address, pincode, city, state,
                    loan_account, loan_type, sanctioned, interest_rate,
                    emi, outstanding, next_due, status, dpd, missed_emi,
                    broken_promises, agent_id, score, level, reasons_json,
                    channel, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    c["id"],
                    c["name"],
                    c["phone"],
                    c["address"],
                    c["pincode"],
                    c["city"],
                    c["state"],
                    c["loanAccount"],
                    c["loanType"],
                    c["sanctioned"],
                    c["interestRate"],
                    c["emi"],
                    c["outstanding"],
                    c["nextDue"],
                    c["status"],
                    c["dpd"],
                    c["missedEmi"],
                    c["brokenPromises"],
                    c["agentId"],
                    score,
                    level,
                    json.dumps(reasons),
                    channel,
                    ts,
                ),
            )

        for p in payments:
            conn.execute(
                """
                INSERT OR IGNORE INTO payments (id, case_id, date, description, amount, status, mode, ref, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    p["id"],
                    p["customerId"],
                    p["date"],
                    p["description"],
                    p["amount"],
                    p["status"],
                    p.get("mode", ""),
                    p.get("ref", ""),
                    ts,
                ),
            )

        conn.commit()
        return {"skipped": False, "agents": len(agents), "cases": len(customers), "payments": len(payments)}
    finally:
        conn.close()


if __name__ == "__main__":
    result = migrate(force_if_empty=False)
    print("Migration complete:", result)
