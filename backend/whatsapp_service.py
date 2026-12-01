"""WhatsApp 2-day pre-due loan recovery reminder helper (Meta Cloud API + Deep Link)."""
import json
import os
import urllib.request
from datetime import datetime
from urllib.parse import quote

QUIET_START_HOUR = 8
QUIET_END_HOUR = 19


def is_within_permitted_hours(now: datetime | None = None) -> bool:
    """Enforce permitted contact window (08:00 to 19:00 local time)."""
    current = now or datetime.now()
    return QUIET_START_HOUR <= current.hour < QUIET_END_HOUR


def build_pre_due_message(case: dict, days_left: int | None) -> str:
    """Create polite, compliant EMI reminder message for WhatsApp."""
    if days_left is not None and days_left < 0:
        timing = f"is overdue by {abs(days_left)} day(s)"
    elif days_left == 0:
        timing = "is due today"
    elif days_left == 1:
        timing = "is due tomorrow"
    elif days_left == 2:
        timing = "is due in 2 days"
    else:
        timing = f"is scheduled on {case['next_due']}"

    return (
        f"Hello {case['name']}, this is a polite reminder from B2A Private Limited. "
        f"Your {case['loan_type']} loan EMI of Rs. {case['emi']:,} for account "
        f"{case['loan_account']} {timing} ({case['next_due']}). "
        f"Outstanding balance: Rs. {case['outstanding']:,}. "
        f"Please reply or contact your branch agent for a verified payment link."
    )


def build_wa_me_link(phone: str, message: str) -> str:
    """Generate Android/iOS WhatsApp deep link without external API keys."""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(digits) == 10:
        digits = "91" + digits
    return f"https://wa.me/{digits}?text={quote(message)}"


def send_via_whatsapp_cloud_api(phone: str, message: str) -> dict:
    """
    Send via Meta WhatsApp Business Cloud API when WHATSAPP_TOKEN and
    WHATSAPP_PHONE_ID are configured; otherwise returns a simulated test status.
    """
    token = os.environ.get("WHATSAPP_TOKEN", "").strip()
    phone_id = os.environ.get("WHATSAPP_PHONE_ID", "").strip()
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(digits) == 10:
        digits = "91" + digits

    if not token or not phone_id:
        return {
            "mode": "simulated",
            "status": "Simulated (configure WHATSAPP_TOKEN & WHATSAPP_PHONE_ID for live Cloud API)",
        }

    url = f"https://graph.facebook.com/v20.0/{phone_id}/messages"
    payload = json.dumps(
        {
            "messaging_product": "whatsapp",
            "to": digits,
            "type": "text",
            "text": {"body": message},
        }
    ).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        body = json.loads(resp.read().decode("utf-8"))
        return {"mode": "cloud_api", "status": "Sent", "response": body}
