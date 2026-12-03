# Smart Hospital Queue Management System — HS07

Professional responsive full-stack hackathon prototype with separate Patient and Hospital Admin portals.

## Included features
1. Patient registration, login and logout
2. Separate Admin registration, login and logout
3. Admin registration protected by an Admin Registration Code
4. Patient dashboard and personal token history
5. Department-wise token booking with assigned doctor, specialization, room number and department description visible before booking
6. Token confirmation, cancellation and live status refresh
7. Patient ticket cards show assigned doctor, specialization, room number and department details
8. Queue position and estimated waiting time
9. Admin dashboard with department load and queue summary
10. Admin patient management (edit/deactivate)
11. Admin department management (add/edit/delete), including doctor and room details
12. Admin token management (confirm/call/complete/edit/delete)
13. In-app patient notifications
14. Responsive homepage with an automatic rotating hero image carousel
15. SQLite database and password hashing

## Requirements
- Python 3.10+
- VS Code
- Internet connection for remote homepage photos and Google Fonts. The app and API run locally.

## Run on Windows PowerShell

Extract the ZIP and open the `Smart_Hospital_Queue_Management` folder in VS Code.

### Terminal 1 — Backend
```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
py -m uvicorn backend.main:app --reload --port 8000
```

If PowerShell blocks activation:
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

### Terminal 2 — Frontend
```powershell
py -m http.server 5500 --directory frontend
```

Open website: http://127.0.0.1:5500  
API documentation: http://127.0.0.1:8000/docs

## Patient registration
1. On the homepage click Patient Login.
2. Click Create account.
3. Register with name, email, phone and password.
4. Login and book a token.

## Admin self-registration
1. On homepage click Admin.
2. Click Create admin account.
3. Enter name, email, phone, password and Admin Registration Code.
4. Default local demo code: `CAREQUEUE-ADMIN-2026`
5. After registration, Admin Dashboard opens.

To change the registration code before starting the backend, set an environment variable in PowerShell:
```powershell
$env:ADMIN_INVITE_CODE="YOUR-PRIVATE-ADMIN-CODE"
py -m uvicorn backend.main:app --reload --port 8000
```
Use the same code in the admin registration form. Do not share this code publicly. For a real deployment, use a private invitation flow and proper secrets management.

## Demo flow
1. Start backend and frontend in two terminals.
2. Register one Admin using the demo registration code.
3. Register a Patient account separately.
4. Patient books a token; status starts as Pending.
5. Admin confirms it, calls the patient, and marks consultation completed.
6. Patient logs in and checks the updated status and in-app notifications.
7. Admin can add/edit/deactivate departments and edit/deactivate patient accounts.
8. Patient booking shows the selected department's doctor, specialization, room and description; these details also appear on My Tickets.

## Important limitations
- This is a simulated hackathon prototype, not a certified hospital product.
- Do not enter real patient medical records or sensitive health information.
- Admin registration is protected by a shared code, but this simple demo code is not a substitute for production-grade identity verification.
- Patient access is restricted to their own profile, tickets and notifications. Admin API operations require an admin role.
- Notifications are in-app only; SMS/WhatsApp delivery requires a provider integration and user consent.
- Waiting time is an estimate based on queue position and configured average consultation time, not a guarantee.
- For production, add HTTPS, secure secrets, stronger role onboarding, audit logs, backups, rate limiting, privacy review and independent security testing.


## Appointment confirmation and free demo notifications

- Admin confirms a token from Queue & Tokens by setting the appointment date and time in the Edit Token form.
- The patient sees the assigned department, doctor, specialization, room, appointment date/time, token status and queue estimate in My Tickets.
- Confirmation, schedule/doctor changes, Serving (call), cancellation and completion generate in-app notifications for that patient only.
- This is free demo mode. It does not send SMS, WhatsApp or phone push notifications and needs no paid gateway/API key.
- Existing SQLite data is preserved. On startup, the backend adds appointment date/time columns to an existing database if needed.


## Sityog Hospital demo updates
- Hospital identity and contact block: Sityog Hospital, Growth Center, Jasoiya More, Aurangabad, Bihar – 824101; +91-9308392306 / 9102318888; sityog@gmail.com.
- Patient registration collects full name, father's name, Gmail/email, mobile, village/town, district and date of birth.
- Registration OTP is simulated for local demo only: `123456`. It is NOT emailed.
- Forgot-password OTP is also simulated for local demo only: `123456`. It is NOT emailed.
- PhonePe QR is supplied by the user. The QR is static; the payer must manually enter the displayed amount. The “I have paid (Demo)” button is only a demo acknowledgement and does not verify a real payment.
- Normal token fee: ₹100; emergency token fee: ₹500. Admin can set each department's doctor consultation fee. Displayed demo total includes the department fee.
- Admin queue has select-all and bulk-delete for selected tokens.
- Actual email OTP, password recovery email and payment verification require configured external services; do not use this demo flow for real patient payments or production personal data.


## Payment proof flow (free demo mode)
- The normal token uses the supplied ₹100 UPI QR image; the emergency token uses the supplied ₹500 UPI QR image.
- After paying, the patient enters the UTR / transaction reference and uploads a payment-success screenshot (image, max 5 MB).
- The token is created with `Submitted - verification pending`; the Admin can open the uploaded proof from Queue & Tokens.
- When Admin confirms the appointment, the payment status changes to `Verified by admin` and the patient receives an in-app notification.
- This is not a bank/UPI integration: a screenshot and UTR are submitted evidence only. Admin must verify the transaction in their UPI app/bank before confirming.
- Payment screen markup is isolated in `frontend/js/payment.js`; the application logic remains in `frontend/app.js`.

## Real email OTP for patients (Gmail SMTP)

Patient registration and every patient login send a unique 6-digit OTP to the email address entered by that patient. Admin login remains unchanged. OTPs expire after 5 minutes and are stored as SHA-256 hashes in the local SQLite database.

1. Copy `.env.example` to `.env` in the project root.
2. In `.env`, set `SMTP_EMAIL` to the Gmail account that sends messages and `SMTP_APP_PASSWORD` to that account's Google App Password. Do not use your normal Gmail password and do not share the App Password.
3. Keep `.env` private; it is excluded from Git by `.gitignore`.
4. Install dependencies again: `pip install -r backend/requirements.txt`.
5. Restart the backend. Test registration and patient login using an email inbox you can access.

Gmail SMTP uses `smtp.gmail.com` with port `587` and STARTTLS. If SMTP is not configured, the app returns an error rather than showing a fake OTP. OTP verification is required before patient registration completes or a patient login session is issued. The registration payment panel remains a demo acknowledgement and is not real payment verification.
