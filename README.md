# B2A Agents (Phase II)

Android mobile application for **B2A Private Limited** field agents and managers. Track assigned loan cases, sort by deterministic priority score, add/edit cases, capture GPS field visits & promises, send 2-day pre-due WhatsApp recovery reminders, and record payments into SQLite.

## Demo login (issued by the bank — no self-registration)

| Agent ID | Password | MPIN | Role |
| --- | --- | --- | --- |
| AG-1001 | agent123 | 1234 | Field agent (Pune book) |
| AG-1002 | agent123 | 2580 | Field agent (Mumbai book) |
| AG-2001 | manager123 | 4321 | Manager (all customers) |

Session lasts **30 days**. **MPIN is required every time the app is opened.**

## Run the mobile app (Expo Go)

```bash
cd C:\Users\ASUS\b2a-agents
npx expo start
```

Scan the QR code with Expo Go on Android (works immediately offline with local device storage migrated from `src/data/*.json`).

## Run the Python FastAPI Backend (Phase II)

Install Python 3.11+ first if not already installed, then:

```bash
cd C:\Users\ASUS\b2a-agents\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python migrate_json.py
uvicorn main:app --host 0.0.0.0 --port 8000
```

Configure `DATABASE_URL` or `B2A_DB_PATH` on the backend (and `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_LOCAL_STORE` in the app via [src/config/appConfig.js](src/config/appConfig.js)) when scaling across environments. In the mobile app, open **Settings → Data & Branch Sync**, enter `http://<your-computer-lan-ip>:8000`, and tap **Save & Test** / **Sync Now**.

## WhatsApp 2-Day Pre-Due Alert Integration

1. **Instant mode (already active)**: In **2d Alerts**, any loan due within **0–2 days** (plus overdue cases) appears automatically with a pre-filled compliant reminder. Tapping **Open WhatsApp** launches `https://wa.me/91<phone>?text=...` and logs the alert in SQLite.
2. **Automated Cloud API mode**:
   - Create a Meta Developer app with WhatsApp Business Cloud API and an approved utility template (e.g. `loan_emi_due_2d`).
   - Set environment variables `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID` before running `uvicorn main:app`.
   - Schedule a daily 09:00 AM job (Windows Task Scheduler / cron) that queries `GET /alerts/whatsapp-due` and posts `POST /alerts/whatsapp-send` with `"mode": "cloud_api"`.

## Folders

- `backend/` — FastAPI app (`main.py`), SQLite schema (`db.py`), JSON migration (`migrate_json.py`), scoring (`scoring.py`), WhatsApp service (`whatsapp_service.py`)
- `src/db/` — On-device Expo SQLite schema, JSON migration, and offline queue (`localDb.js`)
- `src/screens/` — Login, MPIN keypad, Dashboard, Cases, Add/Edit Case, Case Detail (GPS visits + promises), 2d Alerts, Payments, Reports, Settings
- `src/lib/` — Scoring rules, WhatsApp link/message builder, API client, storage, formatting
- `src/context/` — Auth (30-day session + MPIN) and Data/Sync state
- `src/data/` — Initial JSON seed data (`agents.json`, `customers.json`, `payments.json`)
