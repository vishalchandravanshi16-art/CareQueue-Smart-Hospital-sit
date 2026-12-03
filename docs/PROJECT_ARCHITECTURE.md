# CareQueue — Project Architecture & File Guide

## Technology used
- Frontend: HTML5, CSS3, Vanilla JavaScript
- Backend: Python, FastAPI, Uvicorn
- Database: SQLite (`backend/hospital_queue.db`, created automatically at first run)
- Authentication: bearer access tokens and salted password hashing
- Payment: UPI QR images in demo mode; UTR + screenshot proof is submitted to the Admin for manual verification. No live bank verification or SMS gateway is connected.

## Folder and file responsibilities

```text
Smart_Hospital_Queue_Management/
├── frontend/
│   ├── index.html                 # Homepage, patient/admin portal containers, navigation
│   ├── styles.css                 # Responsive layout, colors, cards, forms and animations
│   ├── app.js                     # Frontend routing, API calls, patient/admin dashboard logic
│   ├── js/
│   │   └── payment.js              # Reusable payment QR and payment-proof UI module
│   └── assets/
│       ├── payment_normal_100_qr.webp      # Supplied normal ₹100 QR image crop
│       ├── payment_emergency_500_qr.webp   # Supplied emergency ₹500 QR image crop
│       ├── payment_normal_100.webp          # Original supplied ₹100 QR screenshot
│       └── payment_emergency_500.webp       # Original supplied ₹500 QR screenshot
├── backend/
│   ├── main.py                    # FastAPI app, API endpoints, validation, auth and queue logic
│   ├── database.py                # SQLite connection, table creation and safe schema upgrades
│   ├── security.py                # Password hashing and access-token helpers
│   ├── create_admin.py            # Admin creation helper script
│   ├── requirements.txt           # Python dependencies
│   └── uploads/                   # Payment proof screenshots uploaded by patients (created at runtime)
├── .env.example                   # Example environment configuration
├── .gitignore                     # Files excluded from version control
└── README.md                      # Setup, run instructions and demo workflow
```

## Database tables
- `users`: patient/admin account data and hashed password
- `departments`: department name, doctor, specialization, room, average consultation time and doctor fee
- `tickets`: token, patient, department, appointment, emergency flag, amount, payment status, UTR and proof filename
- `notifications`: private in-app messages for the relevant user

## Demo payment workflow
1. Patient selects a department and normal or emergency visit.
2. Normal visit shows the supplied ₹100 QR; emergency visit shows the supplied ₹500 QR.
3. Patient completes payment in their UPI app, enters the UTR and uploads the success screenshot.
4. Backend stores the submitted proof and creates a token with payment status `Submitted - verification pending`.
5. Admin opens the proof link in Queue & Tokens and verifies the transaction in their own UPI/bank app.
6. Admin confirms the appointment and sets date/time. Payment status becomes `Verified by admin`; patient receives an in-app notification with appointment details.

**Important:** The QR code and proof upload do not provide automatic payment confirmation. A screenshot or UTR can be falsified; the Admin must check the actual bank/UPI transaction before confirming. The demo OTP is also not sent to Gmail.
