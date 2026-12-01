"""Rule-based risk scoring and 2-day due alert helpers for B2A Agents (Phase II)."""
from datetime import date, datetime


def risk_score(dpd: int, missed_emi: int, broken_promises: int, status: str = "Active"):
    """Calculate deterministic priority score, risk level, and reasons."""
    if status in ("Completed", "Closed"):
        return 0, "low", ["Case marked completed"]

    score = 0
    reasons = []

    if dpd >= 60:
        score += 40
        reasons.append("60+ days overdue")
    elif dpd >= 30:
        score += 20
        reasons.append("30+ days overdue")
    elif dpd > 0:
        score += 10
        reasons.append("1-29 days overdue")

    if missed_emi >= 3:
        score += 30
        reasons.append("3 or more missed EMIs")
    elif missed_emi > 0:
        score += 10
        reasons.append("Missed EMI history")

    if broken_promises > 0:
        score += 30
        reasons.append("Previous broken promise")

    level = "high" if score >= 60 else ("medium" if score >= 30 else "low")
    return score, level, reasons


def recommend_channel(score: int, status: str, has_dispute: bool = False) -> str:
    """Suggest follow-up channel per RecoverIQ rules."""
    if status in ("Completed", "Closed"):
        return "completed"
    if has_dispute:
        return "manager_review"
    if score >= 60:
        return "field_visit"
    return "digital_nudge"


def days_until_due(next_due_str: str, today: date | None = None) -> int | None:
    """Return signed day difference (next_due - today). 0..2 means due within 2 days."""
    if not next_due_str:
        return None
    try:
        due = datetime.strptime(next_due_str[:10], "%Y-%m-%d").date()
    except ValueError:
        return None
    ref = today or date.today()
    return (due - ref).days
