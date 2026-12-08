"""FastAPI backend for D2A (Phase II: SQLite + Migration + WhatsApp 2-day alerts)."""
import json
import secrets
import time
from datetime import datetime, timezone
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from db import get_conn, hash_secret
from migrate_json import migrate
from scoring import days_until_due, recommend_channel, risk_score
from whatsapp_service import (
    build_pre_due_message,
    build_wa_me_link,
    is_within_permitted_hours,
    send_via_whatsapp_cloud_api,
)

MONTH_MS = 30 * 24 * 60 * 60 * 1000

app = FastAPI(title="D2A API (Phase II)", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    migrate(force_if_empty=True)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def row_to_case(row) -> dict:
    d = dict(row)
    return {
        "id": d["id"],
        "name": d["name"],
        "phone": d["phone"],
        "address": d["address"],
        "pincode": d["pincode"],
        "city": d["city"],
        "state": d["state"],
        "loanAccount": d["loan_account"],
        "loanType": d["loan_type"],
        "sanctioned": d["sanctioned"],
        "interestRate": d["interest_rate"],
        "emi": d["emi"],
        "outstanding": d["outstanding"],
        "nextDue": d["next_due"],
        "status": d["status"],
        "dpd": d["dpd"],
        "missedEmi": d["missed_emi"],
        "brokenPromises": d["broken_promises"],
        "agentId": d["agent_id"],
        "score": d["score"],
        "level": d["level"],
        "reasons": json.loads(d["reasons_json"] or "[]"),
        "channel": d["channel"],
        "completedAt": d.get("completed_at"),
        "certificateId": d.get("certificate_id"),
        "certificateIssuedAt": d.get("certificate_issued_at"),
        "updatedAt": d["updated_at"],
        "daysUntilDue": days_until_due(d["next_due"]),
    }


def get_current_user(
    x_agent_id: Optional[str] = Header(default=None),
    authorization: Optional[str] = Header(default=None),
):
    conn = get_conn()
    try:
        if authorization and authorization.startswith("Bearer "):
            token = authorization.replace("Bearer ", "", 1).strip()
            sess = conn.execute(
                "SELECT agent_id, expires_at FROM sessions WHERE token = ?", (token,)
            ).fetchone()
            if sess and sess["expires_at"] >= int(time.time() * 1000):
                user = conn.execute("SELECT * FROM users WHERE id = ?", (sess["agent_id"],)).fetchone()
                if user:
                    return dict(user)

        if x_agent_id:
            user = conn.execute("SELECT * FROM users WHERE id = ?", (x_agent_id,)).fetchone()
            if user:
                return dict(user)

        raise HTTPException(status_code=401, detail="Valid session or X-Agent-Id header required")
    finally:
        conn.close()


class LoginIn(BaseModel):
    agentId: str
    password: str


class MpinIn(BaseModel):
    agentId: str
    mpin: str


class CaseIn(BaseModel):
    id: Optional[str] = None
    name: str
    phone: str
    address: str
    pincode: str = "411001"
    city: str = "Pune"
    state: str = "Maharashtra"
    loanAccount: str
    loanType: str = "Personal"
    sanctioned: int = Field(ge=0)
    interestRate: float = Field(ge=0, default=12.0)
    emi: int = Field(ge=0)
    outstanding: int = Field(ge=0)
    nextDue: str
    status: str = "Active"
    dpd: int = Field(ge=0, default=0)
    missedEmi: int = Field(ge=0, default=0)
    brokenPromises: int = Field(ge=0, default=0)
    agentId: Optional[str] = None
    completedAt: Optional[str] = None
    certificateId: Optional[str] = None
    certificateIssuedAt: Optional[str] = None


class CertificateIn(BaseModel):
    certificateId: Optional[str] = None
    issuedAt: Optional[str] = None


class VisitIn(BaseModel):
    visitType: str = "Field Visit"
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    locationStatus: str = "Unavailable"
    note: str
    sentiment: str = "neutral"


class PromiseIn(BaseModel):
    promisedDate: str
    amount: int = Field(ge=0)
    disputeFlag: bool = False
    disputeReason: str = ""


class PaymentIn(BaseModel):
    date: str
    amount: int = Field(gt=0)
    mode: str = "UPI"
    ref: str = "DEMO-REF"
    description: str = "Payment received"


class WhatsAppSendIn(BaseModel):
    caseId: str
    message: Optional[str] = None
    mode: str = "deep_link"


@app.get("/health")
def health():
    return {"status": "ok", "service": "d2a-api"}


@app.post("/login")
def login(payload: LoginIn):
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM users WHERE lower(id) = lower(?)", (payload.agentId.strip(),)
        ).fetchone()
        if not row or row["password_hash"] != hash_secret(payload.password):
            raise HTTPException(status_code=401, detail="Invalid agent ID or password")

        token = secrets.token_urlsafe(24)
        expires_at = int(time.time() * 1000) + MONTH_MS
        conn.execute(
            "INSERT INTO sessions (token, agent_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (token, row["id"], expires_at, now_iso()),
        )
        conn.commit()
        return {
            "token": token,
            "agentId": row["id"],
            "name": row["name"],
            "role": row["role"],
            "branch": row["branch"],
            "pincode": row["pincode"],
            "expiresAt": expires_at,
        }
    finally:
        conn.close()


@app.post("/mpin/verify")
def verify_mpin(payload: MpinIn):
    conn = get_conn()
    try:
        row = conn.execute("SELECT mpin_hash FROM users WHERE id = ?", (payload.agentId,)).fetchone()
        if not row or row["mpin_hash"] != hash_secret(payload.mpin):
            raise HTTPException(status_code=401, detail="Incorrect MPIN")
        return {"verified": True}
    finally:
        conn.close()


@app.get("/cases")
def list_cases(user: dict = Depends(get_current_user)):
    conn = get_conn()
    try:
        if user["role"] == "manager":
            rows = conn.execute("SELECT * FROM cases ORDER BY score DESC, dpd DESC").fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM cases WHERE agent_id = ? ORDER BY score DESC, dpd DESC",
                (user["id"],),
            ).fetchall()
        return [row_to_case(r) for r in rows]
    finally:
        conn.close()


@app.post("/cases")
def create_case(payload: CaseIn, user: dict = Depends(get_current_user)):
    conn = get_conn()
    try:
        case_id = payload.id or f"B2A-{int(time.time() * 1000) % 1000000}"
        assigned_agent = payload.agentId if (user["role"] == "manager" and payload.agentId) else user["id"]
        is_completed = payload.status in ("Completed", "Closed")
        score, level, reasons = risk_score(payload.dpd, payload.missedEmi, payload.brokenPromises, payload.status)
        channel = recommend_channel(score, payload.status)
        ts = now_iso()
        completed_at = (payload.completedAt or ts) if is_completed else None
        cert_id = payload.certificateId if is_completed else None
        cert_issued_at = payload.certificateIssuedAt if is_completed else None

        dup = conn.execute(
            "SELECT id FROM cases WHERE id = ? OR loan_account = ?",
            (case_id, payload.loanAccount),
        ).fetchone()
        if dup:
            raise HTTPException(status_code=409, detail="Case ID or Loan Account already exists")

        conn.execute(
            """
            INSERT INTO cases (
                id, name, phone, address, pincode, city, state,
                loan_account, loan_type, sanctioned, interest_rate,
                emi, outstanding, next_due, status, dpd, missed_emi,
                broken_promises, agent_id, score, level, reasons_json,
                channel, completed_at, certificate_id, certificate_issued_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                case_id,
                payload.name.strip(),
                payload.phone.strip(),
                payload.address.strip(),
                payload.pincode.strip(),
                payload.city.strip(),
                payload.state.strip(),
                payload.loanAccount.strip(),
                payload.loanType.strip(),
                payload.sanctioned,
                payload.interestRate,
                payload.emi,
                0 if is_completed else payload.outstanding,
                payload.nextDue.strip(),
                payload.status,
                0 if is_completed else payload.dpd,
                0 if is_completed else payload.missedEmi,
                0 if is_completed else payload.brokenPromises,
                assigned_agent,
                score,
                level,
                json.dumps(reasons),
                channel,
                completed_at,
                cert_id,
                cert_issued_at,
                ts,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM cases WHERE id = ?", (case_id,)).fetchone()
        return row_to_case(row)
    finally:
        conn.close()


@app.put("/cases/{case_id}")
def update_case(case_id: str, payload: CaseIn, user: dict = Depends(get_current_user)):
    conn = get_conn()
    try:
        existing = conn.execute("SELECT * FROM cases WHERE id = ?", (case_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Case not found")
        if user["role"] != "manager" and existing["agent_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Cannot edit unassigned case")

        assigned_agent = (
            payload.agentId
            if (user["role"] == "manager" and payload.agentId)
            else existing["agent_id"]
        )
        is_completed = payload.status in ("Completed", "Closed")
        score, level, reasons = risk_score(payload.dpd, payload.missedEmi, payload.brokenPromises, payload.status)
        channel = recommend_channel(score, payload.status)
        ts = now_iso()
        completed_at = (payload.completedAt or existing["completed_at"] or ts) if is_completed else None
        cert_id = (payload.certificateId or existing["certificate_id"]) if is_completed else None
        cert_issued_at = (
            (payload.certificateIssuedAt or existing["certificate_issued_at"]) if is_completed else None
        )

        conn.execute(
            """
            UPDATE cases SET
                name = ?, phone = ?, address = ?, pincode = ?, city = ?, state = ?,
                loan_account = ?, loan_type = ?, sanctioned = ?, interest_rate = ?,
                emi = ?, outstanding = ?, next_due = ?, status = ?, dpd = ?,
                missed_emi = ?, broken_promises = ?, agent_id = ?, score = ?,
                level = ?, reasons_json = ?, channel = ?, completed_at = ?,
                certificate_id = ?, certificate_issued_at = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                payload.name.strip(),
                payload.phone.strip(),
                payload.address.strip(),
                payload.pincode.strip(),
                payload.city.strip(),
                payload.state.strip(),
                payload.loanAccount.strip(),
                payload.loanType.strip(),
                payload.sanctioned,
                payload.interestRate,
                payload.emi,
                0 if is_completed else payload.outstanding,
                payload.nextDue.strip(),
                payload.status,
                0 if is_completed else payload.dpd,
                0 if is_completed else payload.missedEmi,
                0 if is_completed else payload.brokenPromises,
                assigned_agent,
                score,
                level,
                json.dumps(reasons),
                channel,
                completed_at,
                cert_id,
                cert_issued_at,
                ts,
                case_id,
            ),
        )
        if existing["score"] != score:
            conn.execute(
                """
                INSERT INTO score_history (case_id, old_score, new_score, reasons_json, changed_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (case_id, existing["score"], score, json.dumps(reasons), user["id"], ts),
            )
        conn.commit()
        row = conn.execute("SELECT * FROM cases WHERE id = ?", (case_id,)).fetchone()
        return row_to_case(row)
    finally:
        conn.close()


@app.get("/cases/{case_id}/timeline")
def case_timeline(case_id: str, user: dict = Depends(get_current_user)):
    conn = get_conn()
    try:
        payments = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM payments WHERE case_id = ? ORDER BY date DESC", (case_id,)
            ).fetchall()
        ]
        visits = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM visits WHERE case_id = ? ORDER BY created_at DESC", (case_id,)
            ).fetchall()
        ]
        promises = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM promises WHERE case_id = ? ORDER BY created_at DESC", (case_id,)
            ).fetchall()
        ]
        notifications = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM notifications WHERE case_id = ? ORDER BY created_at DESC", (case_id,)
            ).fetchall()
        ]
        return {
            "payments": payments,
            "visits": visits,
            "promises": promises,
            "notifications": notifications,
        }
    finally:
        conn.close()


@app.post("/cases/{case_id}/visit")
def add_visit(case_id: str, payload: VisitIn, user: dict = Depends(get_current_user)):
    conn = get_conn()
    try:
        vid = f"VIS-{int(time.time() * 1000)}"
        ts = now_iso()
        conn.execute(
            """
            INSERT INTO visits (id, case_id, agent_id, visit_type, latitude, longitude, location_status, note, sentiment, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                vid,
                case_id,
                user["id"],
                payload.visitType,
                payload.latitude,
                payload.longitude,
                payload.locationStatus,
                payload.note.strip(),
                payload.sentiment,
                ts,
            ),
        )
        conn.commit()
        return {"id": vid, "caseId": case_id, "createdAt": ts}
    finally:
        conn.close()


@app.post("/cases/{case_id}/promise")
def add_promise(case_id: str, payload: PromiseIn, user: dict = Depends(get_current_user)):
    conn = get_conn()
    try:
        pid = f"PRM-{int(time.time() * 1000)}"
        ts = now_iso()
        conn.execute(
            """
            INSERT INTO promises (id, case_id, agent_id, promised_date, amount, status, dispute_flag, dispute_reason, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                pid,
                case_id,
                user["id"],
                payload.promisedDate,
                payload.amount,
                "Disputed" if payload.disputeFlag else "Open",
                1 if payload.disputeFlag else 0,
                payload.disputeReason.strip(),
                ts,
            ),
        )
        if payload.disputeFlag:
            conn.execute(
                "UPDATE cases SET channel = 'manager_review', updated_at = ? WHERE id = ?",
                (ts, case_id),
            )
        conn.commit()
        return {"id": pid, "caseId": case_id, "createdAt": ts}
    finally:
        conn.close()


@app.post("/cases/{case_id}/payment")
def add_payment(case_id: str, payload: PaymentIn, user: dict = Depends(get_current_user)):
    conn = get_conn()
    try:
        existing = conn.execute("SELECT * FROM cases WHERE id = ?", (case_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Case not found")

        pay_id = f"PAY-{int(time.time() * 1000)}"
        ts = now_iso()
        new_outstanding = max(0, existing["outstanding"] - payload.amount)
        new_status = "Completed" if new_outstanding == 0 else ("Active" if existing["dpd"] == 0 else existing["status"])

        conn.execute(
            """
            INSERT INTO payments (id, case_id, date, description, amount, status, mode, ref, created_at)
            VALUES (?, ?, ?, ?, ?, 'Paid', ?, ?, ?)
            """,
            (pay_id, case_id, payload.date, payload.description, payload.amount, payload.mode, payload.ref, ts),
        )
        conn.execute(
            "UPDATE cases SET outstanding = ?, status = ?, completed_at = COALESCE(completed_at, ?), updated_at = ? WHERE id = ?",
            (new_outstanding, new_status, ts if new_status == "Completed" else None, ts, case_id),
        )
        conn.commit()
        return {"id": pay_id, "outstanding": new_outstanding, "status": new_status}
    finally:
        conn.close()


@app.post("/cases/{case_id}/certificate")
def issue_certificate(
    case_id: str,
    payload: CertificateIn = CertificateIn(),
    user: dict = Depends(get_current_user),
):
    conn = get_conn()
    try:
        existing = conn.execute("SELECT * FROM cases WHERE id = ?", (case_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Case not found")
        if existing["status"] not in ("Completed", "Closed"):
            raise HTTPException(status_code=400, detail="Loan case must be Completed first")

        ts = now_iso()
        cert_id = payload.certificateId or existing["certificate_id"] or f"CERT-{case_id}-{datetime.now(timezone.utc).year}"
        issued_at = payload.issuedAt or existing["certificate_issued_at"] or ts
        completed_at = existing["completed_at"] or issued_at

        conn.execute(
            """
            UPDATE cases
            SET completed_at = ?, certificate_id = ?, certificate_issued_at = ?, updated_at = ?
            WHERE id = ?
            """,
            (completed_at, cert_id, issued_at, ts, case_id),
        )
        conn.commit()
        return {
            "caseId": case_id,
            "certificateId": cert_id,
            "issuedAt": issued_at,
            "completedAt": completed_at,
        }
    finally:
        conn.close()


@app.get("/alerts/whatsapp-due")
def whatsapp_due_alerts(user: dict = Depends(get_current_user)):
    """Return loans due within 2 days (0..2 days) plus overdue alerts and WhatsApp links."""
    conn = get_conn()
    try:
        if user["role"] == "manager":
            rows = conn.execute("SELECT * FROM cases WHERE status NOT IN ('Completed', 'Closed')").fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM cases WHERE agent_id = ? AND status NOT IN ('Completed', 'Closed')", (user["id"],)
            ).fetchall()

        alerts = []
        for r in rows:
            case = row_to_case(r)
            d_left = case["daysUntilDue"]
            if d_left is not None and (0 <= d_left <= 2 or case["status"] == "Overdue"):
                msg = build_pre_due_message(dict(r), d_left)
                alerts.append(
                    {
                        "caseId": case["id"],
                        "name": case["name"],
                        "loanAccount": case["loanAccount"],
                        "emi": case["emi"],
                        "nextDue": case["nextDue"],
                        "daysUntilDue": d_left,
                        "alertType": "pre_due_2d" if (d_left is not None and 0 <= d_left <= 2) else "overdue",
                        "message": msg,
                        "waLink": build_wa_me_link(case["phone"], msg),
                    }
                )
        return {
            "withinPermittedHours": is_within_permitted_hours(),
            "count": len(alerts),
            "alerts": alerts,
        }
    finally:
        conn.close()


@app.post("/alerts/whatsapp-send")
def send_whatsapp_alert(payload: WhatsAppSendIn, user: dict = Depends(get_current_user)):
    """Log and optionally dispatch a WhatsApp loan recovery reminder."""
    if not is_within_permitted_hours():
        raise HTTPException(
            status_code=400,
            detail="Outside permitted contact hours (08:00 - 19:00). Reminder blocked for compliance.",
        )

    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM cases WHERE id = ?", (payload.caseId,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Case not found")

        d_left = days_until_due(row["next_due"])
        message = payload.message or build_pre_due_message(dict(row), d_left)
        nid = f"NTF-{int(time.time() * 1000)}"
        ts = now_iso()

        if payload.mode == "cloud_api":
            res = send_via_whatsapp_cloud_api(row["phone"], message)
            status = res["status"]
        else:
            status = "Opened WhatsApp Deep Link (Logged)"

        conn.execute(
            """
            INSERT INTO notifications (id, case_id, actor_id, channel, recipient_phone, message, template_type, status, created_at)
            VALUES (?, ?, ?, 'whatsapp', ?, ?, ?, ?, ?)
            """,
            (
                nid,
                row["id"],
                user["id"],
                row["phone"],
                message,
                "pre_due_2d" if (d_left is not None and 0 <= d_left <= 2) else "recovery_nudge",
                status,
                ts,
            ),
        )
        conn.commit()
        return {
            "id": nid,
            "status": status,
            "waLink": build_wa_me_link(row["phone"], message),
            "createdAt": ts,
        }
    finally:
        conn.close()


@app.get("/dashboard")
def dashboard_summary(user: dict = Depends(get_current_user)):
    conn = get_conn()
    try:
        where = "" if user["role"] == "manager" else "WHERE agent_id = ?"
        params = () if user["role"] == "manager" else (user["id"],)
        cases = [row_to_case(r) for r in conn.execute(f"SELECT * FROM cases {where}", params).fetchall()]
        case_ids = {c["id"] for c in cases}

        payments = [dict(r) for r in conn.execute("SELECT * FROM payments").fetchall()]
        collected = sum(
            p["amount"] for p in payments if p["status"] == "Paid" and p["case_id"] in case_ids
        )
        open_cases = [c for c in cases if c["status"] not in ("Completed", "Closed")]
        outstanding = sum(c["outstanding"] for c in open_cases)
        due_2d = sum(
            1 for c in open_cases if c["daysUntilDue"] is not None and 0 <= c["daysUntilDue"] <= 2
        )

        return {
            "totalCases": len(cases),
            "activeLoans": sum(1 for c in cases if c["status"] == "Active"),
            "pendingLoans": sum(1 for c in cases if c["status"] == "Pending"),
            "overdueLoans": sum(1 for c in cases if c["status"] == "Overdue"),
            "completedLoans": sum(1 for c in cases if c["status"] in ("Completed", "Closed")),
            "outstanding": outstanding,
            "collected": collected,
            "dueWithin2Days": due_2d,
            "ageing": {
                "dpd_1_30": sum(1 for c in open_cases if 1 <= c["dpd"] <= 30),
                "dpd_31_60": sum(1 for c in open_cases if 31 <= c["dpd"] <= 60),
                "dpd_61_plus": sum(1 for c in open_cases if c["dpd"] >= 61),
            },
        }
    finally:
        conn.close()
