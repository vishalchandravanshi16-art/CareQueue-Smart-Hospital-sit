import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).with_name("hospital_queue.db")

def connect():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con

def init_db():
    with connect() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS email_otps(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT NOT NULL,
          purpose TEXT NOT NULL,
          code_hash TEXT NOT NULL,
          expires_at INTEGER NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS users(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          phone TEXT NOT NULL,
          father_name TEXT NOT NULL DEFAULT '',
          village TEXT NOT NULL DEFAULT '',
          district TEXT NOT NULL DEFAULT '',
          date_of_birth TEXT NOT NULL DEFAULT '',
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('patient','admin')),
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS departments(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          description TEXT DEFAULT '',
          avg_minutes INTEGER NOT NULL DEFAULT 10,
          active INTEGER NOT NULL DEFAULT 1,
          doctor_name TEXT NOT NULL DEFAULT '',
          specialization TEXT NOT NULL DEFAULT '',
          room_number TEXT NOT NULL DEFAULT '',
          consultation_fee INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS tickets(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          token TEXT NOT NULL UNIQUE,
          patient_id INTEGER NOT NULL REFERENCES users(id),
          department_id INTEGER NOT NULL REFERENCES departments(id),
          reason TEXT DEFAULT '',
          status TEXT NOT NULL DEFAULT 'Pending',
          queue_date TEXT NOT NULL DEFAULT (date('now','localtime')),
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          called_at TEXT,
          completed_at TEXT,
          is_emergency INTEGER NOT NULL DEFAULT 0,
          payment_amount INTEGER NOT NULL DEFAULT 100,
          payment_status TEXT NOT NULL DEFAULT 'Demo paid'
        );
        CREATE TABLE IF NOT EXISTS notifications(
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          message TEXT NOT NULL,
          is_read INTEGER NOT NULL DEFAULT 0,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );
        """)
        # Upgrade existing databases safely without deleting saved hospital data.
        ticket_columns = {r["name"] for r in con.execute("PRAGMA table_info(tickets)").fetchall()}
        for column in ("appointment_date", "appointment_time"):
            if column not in ticket_columns:
                con.execute(f"ALTER TABLE tickets ADD COLUMN {column} TEXT")
        con.execute("UPDATE tickets SET appointment_date=queue_date WHERE appointment_date IS NULL OR appointment_date=''")

        user_columns = {r["name"] for r in con.execute("PRAGMA table_info(users)").fetchall()}
        for column in ("father_name", "village", "district", "date_of_birth"):
            if column not in user_columns:
                con.execute(f"ALTER TABLE users ADD COLUMN {column} TEXT NOT NULL DEFAULT ''")
        ticket_columns = {r["name"] for r in con.execute("PRAGMA table_info(tickets)").fetchall()}
        for column, definition in [
            ("is_emergency", "INTEGER NOT NULL DEFAULT 0"),
            ("payment_amount", "INTEGER NOT NULL DEFAULT 100"),
            ("payment_status", "TEXT NOT NULL DEFAULT 'Demo paid'"),
            ("utr_number", "TEXT NOT NULL DEFAULT ''"),
            ("payment_proof_path", "TEXT NOT NULL DEFAULT ''"),
        ]:
            if column not in ticket_columns:
                con.execute(f"ALTER TABLE tickets ADD COLUMN {column} {definition}")
        columns = {r["name"] for r in con.execute("PRAGMA table_info(departments)").fetchall()}
        for column, definition in [
            ("doctor_name", "TEXT NOT NULL DEFAULT ''"),
            ("specialization", "TEXT NOT NULL DEFAULT ''"),
            ("room_number", "TEXT NOT NULL DEFAULT ''"),
            ("consultation_fee", "INTEGER NOT NULL DEFAULT 0"),
        ]:
            if column not in columns:
                con.execute(f"ALTER TABLE departments ADD COLUMN {column} {definition}")
        count = con.execute("SELECT COUNT(*) FROM departments").fetchone()[0]
        if count == 0:
            con.executemany(
                "INSERT INTO departments(name,description,avg_minutes) VALUES(?,?,?)",
                [
                  ("General Medicine","General consultation and primary care",8),
                  ("Cardiology","Heart and cardiovascular consultation",15),
                  ("Orthopedics","Bone, joint and mobility consultation",12),
                  ("Dermatology","Skin and hair consultation",10),
                  ("Pediatrics","Child health consultation",10),
                  ("ENT","Ear, nose and throat consultation",10),
                ]
            )
