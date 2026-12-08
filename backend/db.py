"""Relational storage abstraction (PostgreSQL cloud + SQLite local fallback) for D2A API."""
import hashlib
import os
import sqlite3
from pathlib import Path

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
DB_PATH = Path(
    os.environ.get(
        "D2A_DB_PATH",
        os.environ.get("B2A_DB_PATH", Path(__file__).resolve().parent / "app_store"),
    )
)
SALT = os.environ.get("D2A_AUTH_SALT", os.environ.get("B2A_AUTH_SALT", "b2a-local-salt"))


def is_postgres() -> bool:
    return DATABASE_URL.startswith("postgres://") or DATABASE_URL.startswith("postgresql://")


def hash_secret(value: str) -> str:
    """Return salted SHA-256 hash for passwords and MPINs."""
    return hashlib.sha256(f"{SALT}:{value}".encode("utf-8")).hexdigest()


class _CompatConn:
    """Minimal adapter so SQLite-style `?` queries also execute cleanly on PostgreSQL."""

    def __init__(self, raw_conn, pg: bool):
        self._conn = raw_conn
        self.pg = pg

    def execute(self, sql: str, params=()):
        if self.pg:
            pg_sql = sql.replace("?", "%s")
            return self._conn.execute(pg_sql, params)
        return self._conn.execute(sql, params)

    def executescript(self, script: str):
        if self.pg:
            with self._conn.cursor() as cur:
                for stmt in [s.strip() for s in script.split(";") if s.strip()]:
                    cur.execute(stmt)
            return
        self._conn.executescript(script)

    def commit(self):
        self._conn.commit()

    def close(self):
        self._conn.close()


def get_conn():
    """Open PostgreSQL connection (when DATABASE_URL is set) or local SQLite connection."""
    if is_postgres():
        import psycopg
        from psycopg.rows import dict_row

        raw = psycopg.connect(DATABASE_URL, row_factory=dict_row)
        return _CompatConn(raw, pg=True)

    target = DATABASE_URL if DATABASE_URL else str(DB_PATH)
    raw = sqlite3.connect(target, check_same_thread=False)
    raw.row_factory = sqlite3.Row
    raw.execute("PRAGMA foreign_keys = ON;")
    return _CompatConn(raw, pg=False)


def init_db():
    """Create relational tables across PostgreSQL or SQLite if they do not exist."""
    conn = get_conn()
    try:
        id_pk = "SERIAL PRIMARY KEY" if conn.pg else "INTEGER PRIMARY KEY AUTOINCREMENT"
        conn.executescript(
            f"""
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
                expires_at BIGINT NOT NULL,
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
                completed_at TEXT,
                certificate_id TEXT,
                certificate_issued_at TEXT,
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
                id {id_pk},
                case_id TEXT NOT NULL,
                old_score INTEGER NOT NULL,
                new_score INTEGER NOT NULL,
                reasons_json TEXT NOT NULL,
                changed_by TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )

        if conn.pg:
            for col in ("completed_at", "certificate_id", "certificate_issued_at"):
                conn.execute(f"ALTER TABLE cases ADD COLUMN IF NOT EXISTS {col} TEXT")
        else:
            existing = {
                row["name"] for row in conn.execute("PRAGMA table_info(cases)").fetchall()
            }
            for col in ("completed_at", "certificate_id", "certificate_issued_at"):
                if col not in existing:
                    conn.execute(f"ALTER TABLE cases ADD COLUMN {col} TEXT")

        conn.commit()
    finally:
        conn.close()
