# Build phases

## Phase I (completed)
Working Android UI with test data in `src/data/*.json`, branch-issued Login + MPIN every launch, and 30-day session.

## Phase II (completed)
- On-device **Expo SQLite** (`src/db/localDb.js`) that auto-migrates `src/data/*.json` into relational tables (`cases`, `payments`, `visits`, `promises`, `notifications`, `pending_ops`).
- **Python FastAPI + SQLite** backend (`backend/`) with JSON migration (`backend/migrate_json.py`), REST endpoints, and offline sync queue.
- **Add & Edit Cases** (`src/screens/CaseFormScreen.js`) with live priority score recalculation.
- **2-Day Pre-Due WhatsApp Recovery Alerts** (`src/screens/AlertsScreen.js`, `backend/whatsapp_service.py`) with WhatsApp deep-link launch + Meta Cloud API integration support.
- Enhanced Navy/Gold mobile UI with custom MPIN keypad, GPS visit check-ins, promise-to-pay/dispute tracking, and visual DPD ageing reports.

## Phase III (later)
Host the FastAPI backend & PostgreSQL database in the cloud, wire live Razorpay payment links/webhooks, and schedule automated daily WhatsApp Cloud API nudges.
