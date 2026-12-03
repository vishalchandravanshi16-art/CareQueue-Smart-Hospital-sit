
import os
import smtplib
from email.message import EmailMessage


def send_otp_email(recipient: str, code: str, purpose: str) -> None:
    sender = os.getenv("SMTP_EMAIL", "").strip()
    app_password = os.getenv("SMTP_APP_PASSWORD", "").replace(" ", "").strip()

    if not sender or not app_password:
        raise RuntimeError("SMTP_EMAIL and SMTP_APP_PASSWORD must be configured")

    subject = "Your Sityog Hospital OTP - " + purpose.replace("_", " ").title()

    action = {
        "registration": "complete patient registration",
        "login": "sign in to your patient account",
        "password_reset": "reset your patient account password"
    }.get(purpose, "verify your email address")

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = sender
    msg["To"] = recipient

    msg.set_content(
        f"Your Sityog Hospital OTP is {code}. "
        f"Use it to {action}. "
        "It expires in 5 minutes. "
        "Do not share this code with anyone."
    )
    print(f"OTP EMAIL: purpose={purpose}, recipient={recipient}")

    with smtplib.SMTP("smtp.gmail.com", 587, timeout=20) as server:
        server.starttls()
        server.login(sender, app_password)
        server.send_message(msg)
        print(f"EMAIL SENT SUCCESSFULLY: {purpose}")
