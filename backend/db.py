"""Relational storage abstraction and password hashing for B2A Agents API."""
import hashlib
import os
import sqlite3
from pathlib import Path

# Configure via DATABASE_URL / B2A_DB_PATH when scaling across environments.
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
DB_PATH = Path(
    os.environ.get("B2A_DB_PATH", Path(__file__).resolve().parent / "app_store")
)
SALT = os.environ.get("B2A_AUTH_SALT", "b2a-local-salt")


def hash_secret(value: str) -> str:
    """Return salted SHA-256 hash for passwords and MPINs."""
    return hashlib.sha256(f"{SALT}:{value}".encode("utf-8")).hexdigest()


def get_conn() -> sqlite3.Connection:
    """Open relational connection with row factory and foreign keys enabled."""
    target = DATABASE_URL if DATABASE_URL else str(DB_PATH)
    conn = sqlite3.connect(target, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db():
    """Create Phase II relational tables if they do not exist."""
    conn = get_conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                mpin_hash TEXT NOT NULL,
                role TEXT NOT NULL,
                branch TEXT NOT NULL,
                pincode TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                agent_id TEXT NOT NULL,
                expires_at INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (agent_id) REFERENCES users(id)
            );

            CREATE TABLE IF NOT EXISTS cases (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                phone TEXT NOT NULL,
                address TEXT NOT NULL,
                pincode TEXT NOT NULL,
                city TEXT NOT NULL,
                state TEXT NOT NULL,
                loan_account TEXT NOT NULL UNIQUE,
                loan_type TEXT NOT NULL,
                sanctioned INTEGER NOT NULL,
                interest_rate REAL NOT NULL,
                emi INTEGER NOT NULL,
                outstanding INTEGER NOT NULL,
                next_due TEXT NOT NULL,
                status TEXT NOT NULL,
                dpd INTEGER NOT NULL DEFAULT 0,
                missed_emi INTEGER NOT NULL DEFAULT 0,
                broken_promises INTEGER NOT NULL DEFAULT 0,
                agent_id TEXT NOT NULL,
                score INTEGER NOT NULL DEFAULT 0,
                level TEXT NOT NULL DEFAULT 'low',
                reasons_json TEXT NOT NULL DEFAULT '[]',
                channel TEXT NOT NULL DEFAULT 'digital_nudge',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS payments (
                id TEXT PRIMARY KEY,
                case_id TEXT NOT NULL,
                date TEXT NOT NULL,
                description TEXT NOT NULL,
                amount INTEGER NOT NULL,
                status TEXT NOT NULL,
                mode TEXT NOT NULL DEFAULT '',
                ref TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS visits (
                id TEXT PRIMARY KEY,
                case_id TEXT NOT NULL,
                agent_id TEXT NOT NULL,
                visit_type TEXT NOT NULL,
                latitude REAL,
                longitude REAL,
                location_status TEXT NOT NULL,
                note TEXT NOT NULL,
                sentiment TEXT NOT NULL DEFAULT 'neutral',
                created_at TEXT NOT NULL,
                FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS promises (
                id TEXT PRIMARY KEY,
                case_id TEXT NOT NULL,
                agent_id TEXT NOT NULL,
                promised_date TEXT NOT NULL,
                amount INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'Open',
                dispute_flag INTEGER NOT NULL DEFAULT 0,
                dispute_reason TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS notifications (
                id TEXT PRIMARY KEY,
                case_id TEXT NOT NULL,
                actor_id TEXT NOT NULL,
                channel TEXT NOT NULL,
                recipient_phone TEXT NOT NULL,
                message TEXT NOT NULL,
                template_type TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (case_id) REFERENCES cases(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS score_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                case_id TEXT NOT NULL,
                old_score INTEGER NOT NULL,
                new_score INTEGER NOT NULL,
                reasons_json TEXT NOT NULL,
                changed_by TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )
        conn.commit()
    finally:
        conn.close()
