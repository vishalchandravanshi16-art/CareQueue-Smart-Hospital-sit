import os, base64, uuid, secrets, hashlib, time
from dotenv import load_dotenv
load_dotenv()
from pathlib import Path
from fastapi import FastAPI, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import date
from backend.email_service import send_otp_email
from backend.database import init_db, connect
from backend.security import hash_password, verify_password, create_access_token, decode_access_token

app = FastAPI(title="Smart Hospital Queue API", version="1.0.0")
UPLOAD_DIR = Path(__file__).resolve().parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=False, allow_methods=["*"], allow_headers=["*"])

@app.on_event("startup")
def startup():
    init_db()

class RegisterIn(BaseModel):
    otp: str = Field(min_length=6, max_length=6)
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=20)
    password: str = Field(min_length=8, max_length=100)
    father_name: str = Field(default="", max_length=80)
    village: str = Field(default="", max_length=100)
    district: str = Field(default="", max_length=100)
    date_of_birth: str = Field(default="", max_length=20)

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class AdminRegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    phone: str = Field(min_length=7, max_length=20)
    password: str = Field(min_length=10, max_length=100)
    invite_code: str = Field(min_length=8, max_length=100)

class DepartmentIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    doctor_name: str = Field(default="", max_length=80)
    specialization: str = Field(default="", max_length=100)
    room_number: str = Field(default="", max_length=20)
    description: str = Field(default="", max_length=500)
    avg_minutes: int = Field(default=10, ge=3, le=120)
    consultation_fee: int = Field(default=0, ge=0, le=100000)
    active: bool = True

class BookingIn(BaseModel):
    department_id: int
    reason: str = Field(default="", max_length=250)
    is_emergency: bool = False
    utr_number: str = Field(min_length=6, max_length=40)
    payment_proof_base64: str = Field(min_length=20, max_length=8_000_000)

class TicketUpdate(BaseModel):
    status: str
    department_id: Optional[int] = None
    reason: Optional[str] = None
    appointment_date: Optional[str] = None
    appointment_time: Optional[str] = None

def rowdict(row):
    return dict(row) if row else None

def current_user(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Please log in")
    payload = decode_access_token(authorization[7:])
    if not payload:
        raise HTTPException(401, "Session expired. Please log in again.")
    with connect() as con:
        user = con.execute("SELECT id,name,email,phone,role FROM users WHERE id=?", (int(payload["sub"]),)).fetchone()
    if not user:
        raise HTTPException(401, "Account not found")
    return rowdict(user)

def admin_only(user=Depends(current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Admin access required")
    return user

def ticket_rows(con, where="", params=()):
    return [dict(r) for r in con.execute(f"""
      SELECT t.*,u.name AS patient_name,u.phone AS patient_phone,d.name AS department_name,
      d.avg_minutes,d.doctor_name,d.specialization,d.room_number,d.description AS department_description,
      d.consultation_fee,t.is_emergency,t.payment_amount,t.payment_status
      FROM tickets t JOIN users u ON u.id=t.patient_id JOIN departments d ON d.id=t.department_id
      {where} ORDER BY t.id DESC
    """, params).fetchall()]

def add_notification(con, uid, message):
    con.execute("INSERT INTO notifications(user_id,message) VALUES(?,?)", (uid,message))

@app.get("/api/health")
def health():
    return {"status":"ok","service":"Smart Hospital Queue API"}

def create_email_otp(email: str, purpose: str):
    code = f"{secrets.randbelow(1_000_000):06d}"
    digest = hashlib.sha256(code.encode()).hexdigest()
    expires = int(time.time()) + 300
    with connect() as con:
        con.execute("DELETE FROM email_otps WHERE email=? AND purpose=?", (email.lower(), purpose))
        con.execute("INSERT INTO email_otps(email,purpose,code_hash,expires_at) VALUES(?,?,?,?)", (email.lower(), purpose, digest, expires))
    send_otp_email(email, code, purpose)


def verify_email_otp(email: str, purpose: str, code: str):
    digest = hashlib.sha256(code.encode()).hexdigest()
    with connect() as con:
        row = con.execute("SELECT id,code_hash,expires_at FROM email_otps WHERE email=? AND purpose=?", (email.lower(), purpose)).fetchone()
        if not row or int(row["expires_at"]) < int(time.time()) or not secrets.compare_digest(row["code_hash"], digest):
            raise HTTPException(400, "Invalid or expired OTP. Please request a new OTP.")
        con.execute("DELETE FROM email_otps WHERE id=?", (row["id"],))


class OtpRequestIn(BaseModel):
    email: EmailStr

class OtpVerifyIn(BaseModel):
    email: EmailStr
    otp: str = Field(min_length=6, max_length=6)

@app.post("/api/auth/register-otp")
def register_otp(data: OtpRequestIn):
    with connect() as con:
        exists = con.execute("SELECT 1 FROM users WHERE email=?", (data.email.lower(),)).fetchone()
    if exists:
        raise HTTPException(409, "An account with this email already exists")
    try:
        create_email_otp(data.email, "registration")
    except Exception as exc:
        raise HTTPException(503, "OTP email could not be sent. Check SMTP settings in .env.") from exc
    return {"ok": True, "message": "OTP sent to the email address you entered."}

@app.post("/api/auth/login-otp")
def login_otp(data: OtpVerifyIn):
    with connect() as con:
        user = con.execute("SELECT id,name,email,phone,role FROM users WHERE email=?", (data.email.lower(),)).fetchone()
    if not user or user["role"] != "patient":
        raise HTTPException(404, "Patient account not found")
    verify_email_otp(data.email, "login", data.otp)
    public = rowdict(user)
    return {"access_token":create_access_token(user["id"],"patient"),"token_type":"bearer","user":public}

@app.post("/api/auth/check-registration-otp")
def check_registration_otp(data: OtpVerifyIn):
    digest = hashlib.sha256(data.otp.encode()).hexdigest()
    with connect() as con:
        row = con.execute("SELECT code_hash,expires_at FROM email_otps WHERE email=? AND purpose='registration'", (data.email.lower(),)).fetchone()
    if not row or int(row["expires_at"]) < int(time.time()) or not secrets.compare_digest(row["code_hash"], digest):
        raise HTTPException(400, "Invalid or expired OTP. Please request a new OTP.")
    return {"ok": True, "message": "Email verified"}

@app.post("/api/auth/register")
def register(data: RegisterIn):
    verify_email_otp(data.email, "registration", data.otp)
    with connect() as con:
        try:
            cur = con.execute("INSERT INTO users(name,email,phone,father_name,village,district,date_of_birth,password_hash,role) VALUES(?,?,?,?,?,?,?,?,?)",
                (data.name.strip(),data.email.lower(),data.phone.strip(),data.father_name.strip(),data.village.strip(),data.district.strip(),data.date_of_birth,hash_password(data.password),"patient"))
        except Exception:
            raise HTTPException(409, "An account with this email already exists")
        uid = cur.lastrowid
        user = rowdict(con.execute("SELECT id,name,email,phone,role FROM users WHERE id=?", (uid,)).fetchone())
    return {"access_token":create_access_token(uid,"patient"),"token_type":"bearer","user":user}

@app.post("/api/auth/register-admin")
def register_admin(data: AdminRegisterIn):
    import os
    expected_code = os.getenv("ADMIN_INVITE_CODE", "CAREQUEUE-ADMIN-2026")
    if not expected_code or data.invite_code != expected_code:
        raise HTTPException(403, "Invalid admin invitation code")
    with connect() as con:
        try:
            cur = con.execute("INSERT INTO users(name,email,phone,password_hash,role) VALUES(?,?,?,?,?)",
                (data.name.strip(),data.email.lower(),data.phone.strip(),hash_password(data.password),"admin"))
        except Exception:
            raise HTTPException(409, "An account with this email already exists")
        uid = cur.lastrowid
        user = rowdict(con.execute("SELECT id,name,email,phone,role FROM users WHERE id=?", (uid,)).fetchone())
    return {"access_token":create_access_token(uid,"admin"),"token_type":"bearer","user":user}

@app.post("/api/auth/login")
def login(data: LoginIn):
    with connect() as con:
        user = con.execute("SELECT * FROM users WHERE email=?", (data.email.lower(),)).fetchone()
        if not user or not verify_password(data.password,user["password_hash"]):
            raise HTTPException(401,"Incorrect email or password")
        public = {k:user[k] for k in ("id","name","email","phone","role")}
    if user["role"] == "patient":
        try:
            create_email_otp(data.email, "login")
        except Exception as exc:
            raise HTTPException(503, "OTP email could not be sent. Check SMTP settings in .env.") from exc
        return {"otp_required": True, "email": data.email.lower(), "message": "Login OTP sent to your email."}
    return {"access_token":create_access_token(user["id"],user["role"]),"token_type":"bearer","user":public}


class ForgotPasswordIn(BaseModel):
    email: EmailStr


@app.post("/api/auth/forgot-password")
def forgot_password(data: ForgotPasswordIn):
    email = data.email.lower()

    with connect() as con:
        user = con.execute(
            "SELECT id FROM users WHERE email=? AND role='patient'",
            (email,)
        ).fetchone()

    if not user:
        raise HTTPException(404, "No patient account found with this email")

    try:
        create_email_otp(email, "password_reset")
    except Exception as exc:
        raise HTTPException(
            503,
            "OTP email could not be sent. Check SMTP settings in .env."
        ) from exc

    return {
        "ok": True,
        "message": "Password reset OTP sent to your registered email."
    }


class PasswordResetIn(BaseModel):
    email: EmailStr
    otp: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=8, max_length=100)


@app.post("/api/auth/reset-password")
def reset_password(data: PasswordResetIn):
    email = data.email.lower()

    # Verify OTP and consume it only once
    verify_email_otp(email, "password_reset", data.otp)

    with connect() as con:
        cur = con.execute(
            "UPDATE users SET password_hash=? WHERE email=? AND role='patient'",
            (hash_password(data.new_password), email)
        )

        if not cur.rowcount:
            raise HTTPException(404, "Patient account not found")

    return {"ok": True, "message": "Password reset successfully."}


@app.get("/api/me")
def me(user=Depends(current_user)):
    return user

@app.get("/api/departments")
def departments():
    with connect() as con:
        return [dict(r) for r in con.execute("SELECT * FROM departments WHERE active=1 ORDER BY name").fetchall()]

@app.post("/api/tickets")
def book_ticket(data: BookingIn, user=Depends(current_user)):
    if user["role"] != "patient":
        raise HTTPException(403,"Patient account required")
    with connect() as con:
        dept = con.execute("SELECT * FROM departments WHERE id=? AND active=1",(data.department_id,)).fetchone()
        if not dept: raise HTTPException(404,"Department not found")
        today = date.today().isoformat()
        count = con.execute("SELECT COUNT(*) FROM tickets WHERE department_id=? AND queue_date=?",(data.department_id,today)).fetchone()[0]
        token = f"{dept['name'][:2].upper()}-{today.replace('-','')}-{count+1:03d}"
        base_fee = 500 if data.is_emergency else 100
        total_fee = base_fee  # QR images are fixed at the normal/emergency token fee; doctor fee is displayed separately.
        try:
            header, encoded = data.payment_proof_base64.split(",", 1)
            if "image/" not in header:
                raise ValueError("Only image proof is accepted")
            raw = base64.b64decode(encoded, validate=True)
            if len(raw) > 5_000_000:
                raise ValueError("Payment proof image must be under 5 MB")
            ext = ".png" if "image/png" in header else ".webp" if "image/webp" in header else ".jpg"
            proof_name = f"payment_{uuid.uuid4().hex}{ext}"
            (UPLOAD_DIR / proof_name).write_bytes(raw)
        except Exception:
            raise HTTPException(400, "Please upload a valid payment screenshot (max 5 MB).")
        cur = con.execute("INSERT INTO tickets(token,patient_id,department_id,reason,status,queue_date,appointment_date,is_emergency,payment_amount,payment_status,utr_number,payment_proof_path) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            (token,user["id"],data.department_id,data.reason.strip(),"Pending",today,today,int(data.is_emergency),total_fee,"Submitted - verification pending",data.utr_number.strip(),proof_name))
        add_notification(con,user["id"],f"Payment proof submitted for token {token}. Hospital staff will verify it before confirming your appointment.")
        ticket = con.execute("""SELECT t.id,t.token,t.status,d.name AS department_name,
          d.doctor_name,d.specialization,d.room_number,d.description AS department_description
          FROM tickets t JOIN departments d ON d.id=t.department_id WHERE t.id=?""",(cur.lastrowid,)).fetchone()
    return dict(ticket)

@app.get("/api/my/tickets")
def my_tickets(user=Depends(current_user)):
    with connect() as con:
        rows = ticket_rows(con,"WHERE t.patient_id=?",(user["id"],))
        for item in rows:
            ahead = con.execute("""SELECT COUNT(*) FROM tickets WHERE department_id=? AND queue_date=? AND id<? AND status IN ('Pending','Confirmed','Serving')""",
                (item["department_id"],item["queue_date"],item["id"])).fetchone()[0]
            item["queue_position"] = ahead + 1 if item["status"] in ("Pending","Confirmed","Serving") else 0
            item["estimated_wait_minutes"] = ahead * item["avg_minutes"]
        return rows

@app.get("/api/my/notifications")
def my_notifications(user=Depends(current_user)):
    with connect() as con:
        return [dict(r) for r in con.execute("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 30",(user["id"],)).fetchall()]

@app.post("/api/my/notifications/{notification_id}/read")
def read_notification(notification_id: int,user=Depends(current_user)):
    with connect() as con:
        con.execute("UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?",(notification_id,user["id"]))
    return {"ok":True}

@app.get("/api/admin/overview")
def admin_overview(admin=Depends(admin_only)):
    with connect() as con:
        total = con.execute("SELECT COUNT(*) FROM tickets WHERE queue_date=date('now','localtime')").fetchone()[0]
        waiting = con.execute("SELECT COUNT(*) FROM tickets WHERE status IN ('Pending','Confirmed') AND queue_date=date('now','localtime')").fetchone()[0]
        serving = con.execute("SELECT COUNT(*) FROM tickets WHERE status='Serving' AND queue_date=date('now','localtime')").fetchone()[0]
        completed = con.execute("SELECT COUNT(*) FROM tickets WHERE status='Completed' AND queue_date=date('now','localtime')").fetchone()[0]
        patients = con.execute("SELECT COUNT(*) FROM users WHERE role='patient'").fetchone()[0]
        depts = [dict(r) for r in con.execute("""SELECT d.id,d.name,d.avg_minutes,
          SUM(CASE WHEN t.status IN ('Pending','Confirmed','Serving') AND t.queue_date=date('now','localtime') THEN 1 ELSE 0 END) AS queue_count
          FROM departments d LEFT JOIN tickets t ON t.department_id=d.id GROUP BY d.id ORDER BY d.name""").fetchall()]
    return {"today_tokens":total,"waiting":waiting,"serving":serving,"completed":completed,"patients":patients,"departments":depts}

@app.get("/api/admin/tickets")
def admin_tickets(admin=Depends(admin_only)):
    with connect() as con:
        return ticket_rows(con)

@app.patch("/api/admin/tickets/{ticket_id}")
def update_ticket(ticket_id: int,data: TicketUpdate,admin=Depends(admin_only)):
    allowed = {"Pending","Confirmed","Serving","Completed","Cancelled"}
    if data.status not in allowed: raise HTTPException(400,"Invalid ticket status")
    with connect() as con:
        ticket = con.execute("SELECT * FROM tickets WHERE id=?",(ticket_id,)).fetchone()
        if not ticket: raise HTTPException(404,"Ticket not found")
        dept_id = data.department_id if data.department_id is not None else ticket["department_id"]
        if not con.execute("SELECT id FROM departments WHERE id=?",(dept_id,)).fetchone(): raise HTTPException(404,"Department not found")
        old_department_id = ticket["department_id"]
        old_appointment_date = ticket["appointment_date"] if "appointment_date" in ticket.keys() else ticket["queue_date"]
        old_appointment_time = ticket["appointment_time"] if "appointment_time" in ticket.keys() else None
        con.execute("UPDATE tickets SET status=?,department_id=?,reason=COALESCE(?,reason),appointment_date=COALESCE(?,appointment_date),appointment_time=COALESCE(?,appointment_time),payment_status=CASE WHEN ?='Confirmed' THEN 'Verified by admin' ELSE payment_status END,called_at=CASE WHEN ?='Serving' THEN CURRENT_TIMESTAMP ELSE called_at END,completed_at=CASE WHEN ?='Completed' THEN CURRENT_TIMESTAMP ELSE completed_at END WHERE id=?",
            (data.status,dept_id,data.reason,data.appointment_date,data.appointment_time,data.status,data.status,data.status,ticket_id))
        details = con.execute("""SELECT d.name,d.doctor_name,d.specialization,d.room_number,
            t.appointment_date,t.appointment_time
            FROM tickets t JOIN departments d ON d.id=t.department_id WHERE t.id=?""",(ticket_id,)).fetchone()
        doctor = ("Dr. " + details["doctor_name"]) if details["doctor_name"] else "doctor to be assigned"
        room = ("Room " + details["room_number"]) if details["room_number"] else "room to be assigned"
        when = details["appointment_date"] or "date to be confirmed"
        if details["appointment_time"]:
            when += " at " + details["appointment_time"]
        schedule_changed = (
            dept_id != old_department_id
            or (data.appointment_date is not None and data.appointment_date != old_appointment_date)
            or (data.appointment_time is not None and data.appointment_time != old_appointment_time)
        )
        if data.status == "Confirmed":
            if not details["appointment_time"]:
                raise HTTPException(400, "Please set appointment date and time before confirming the token.")
            message = f"Appointment confirmed for token {ticket['token']}. Department: {details['name']}. Doctor: {doctor}. Specialization: {details['specialization'] or 'Not specified'}. {room}. Appointment: {when}. Please arrive 15 minutes early."
        elif schedule_changed:
            message = f"Your appointment for token {ticket['token']} has been updated. Department: {details['name']}. Doctor: {doctor}. {room}. New appointment: {when}."
        elif data.status == "Serving":
            message = f"Your token {ticket['token']} is now being called. Please proceed to {room} for {doctor}."
        elif data.status == "Cancelled":
            message = f"Your appointment for token {ticket['token']} has been cancelled. Please contact hospital reception if you need help."
        elif data.status == "Completed":
            message = f"Your consultation for token {ticket['token']} is marked completed. Thank you for visiting."
        else:
            message = f"Your token {ticket['token']} status is now {data.status}. Appointment: {when}."
        add_notification(con,ticket["patient_id"],message)
    return {"ok":True,"status":data.status}

@app.delete("/api/admin/tickets/{ticket_id}")
def delete_ticket(ticket_id: int,admin=Depends(admin_only)):
    with connect() as con:
        ticket=con.execute("SELECT * FROM tickets WHERE id=?",(ticket_id,)).fetchone()
        if not ticket: raise HTTPException(404,"Ticket not found")
        con.execute("DELETE FROM tickets WHERE id=?",(ticket_id,))
        add_notification(con,ticket["patient_id"],f"Your token {ticket['token']} was removed by hospital staff.")
    return {"ok":True}

@app.get("/api/admin/departments")
def admin_departments(admin=Depends(admin_only)):
    with connect() as con:
        return [dict(r) for r in con.execute("SELECT * FROM departments ORDER BY id DESC").fetchall()]

@app.post("/api/admin/departments")
def create_department(data: DepartmentIn,admin=Depends(admin_only)):
    with connect() as con:
        try:
            cur=con.execute("INSERT INTO departments(name,description,avg_minutes,active,doctor_name,specialization,room_number,consultation_fee) VALUES(?,?,?,?,?,?,?,?)",
                (data.name.strip(),data.description,data.avg_minutes,int(data.active),data.doctor_name.strip(),data.specialization.strip(),data.room_number.strip(),data.consultation_fee))
        except Exception: raise HTTPException(409,"Department name already exists")
        return {"id":cur.lastrowid,"ok":True}

@app.put("/api/admin/departments/{department_id}")
def edit_department(department_id: int,data: DepartmentIn,admin=Depends(admin_only)):
    with connect() as con:
        try:
            cur=con.execute("UPDATE departments SET name=?,description=?,avg_minutes=?,active=?,doctor_name=?,specialization=?,room_number=?,consultation_fee=? WHERE id=?",
                (data.name.strip(),data.description,data.avg_minutes,int(data.active),data.doctor_name.strip(),data.specialization.strip(),data.room_number.strip(),data.consultation_fee,department_id))
        except Exception: raise HTTPException(409,"Department name already exists")
        if not cur.rowcount: raise HTTPException(404,"Department not found")
    return {"ok":True}

@app.delete("/api/admin/departments/{department_id}")
def delete_department(department_id: int,admin=Depends(admin_only)):
    with connect() as con:
        used=con.execute("SELECT COUNT(*) FROM tickets WHERE department_id=?",(department_id,)).fetchone()[0]
        if used: raise HTTPException(409,"This department has tickets. Deactivate it instead of deleting.")
        cur=con.execute("DELETE FROM departments WHERE id=?",(department_id,))
        if not cur.rowcount: raise HTTPException(404,"Department not found")
    return {"ok":True}

@app.get("/api/admin/patients")
def admin_patients(admin=Depends(admin_only)):
    with connect() as con:
        return [dict(r) for r in con.execute("SELECT id,name,email,phone,father_name,village,district,date_of_birth,created_at FROM users WHERE role='patient' ORDER BY id DESC").fetchall()]

@app.put("/api/admin/patients/{patient_id}")
def edit_patient(patient_id: int,data: RegisterIn,admin=Depends(admin_only)):
    with connect() as con:
        cur=con.execute("UPDATE users SET name=?,email=?,phone=?,password_hash=? WHERE id=? AND role='patient'",
          (data.name,data.email.lower(),data.phone,hash_password(data.password),patient_id))
        if not cur.rowcount: raise HTTPException(404,"Patient not found")
    return {"ok":True}

@app.delete("/api/admin/patients/{patient_id}")
def delete_patient(patient_id: int,admin=Depends(admin_only)):
    with connect() as con:
        if not con.execute("SELECT id FROM users WHERE id=? AND role='patient'",(patient_id,)).fetchone():
            raise HTTPException(404,"Patient not found")
        # Keep ticket history; disable account by changing email to a tombstone and password hash.
        con.execute("UPDATE users SET email=?,name='Deleted Patient',phone='-',password_hash=? WHERE id=?",
          (f"deleted-{patient_id}@invalid.local",hash_password("disabled-account-password"),patient_id))
    return {"ok":True,"note":"Patient account deactivated; historical tickets retained."}


class BulkDeleteIn(BaseModel):
    ticket_ids: list[int] = Field(min_length=1, max_length=500)

@app.post("/api/admin/tickets/bulk-delete")
def bulk_delete_tickets(data: BulkDeleteIn, admin=Depends(admin_only)):
    with connect() as con:
        placeholders = ",".join("?" for _ in data.ticket_ids)
        rows = con.execute(f"SELECT id,patient_id,token FROM tickets WHERE id IN ({placeholders})", data.ticket_ids).fetchall()
        for row in rows:
            add_notification(con, row["patient_id"], f"Your token {row['token']} was removed by hospital staff.")
        con.execute(f"DELETE FROM tickets WHERE id IN ({placeholders})", data.ticket_ids)
    return {"ok": True, "deleted": len(rows)}
