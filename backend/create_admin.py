from getpass import getpass
from backend.database import init_db, connect
from backend.security import hash_password

def main():
    init_db()
    print("\nCreate the first Hospital Admin account")
    name = input("Admin name: ").strip()
    email = input("Admin email: ").strip().lower()
    phone = input("Admin phone: ").strip()
    password = getpass("Password (minimum 8 characters): ")
    if not all([name, email, phone]) or len(password) < 8:
        print("Please enter all details and use a password of at least 8 characters.")
        return
    try:
        with connect() as con:
            con.execute(
                "INSERT INTO users(name,email,phone,password_hash,role) VALUES(?,?,?,?,?)",
                (name,email,phone,hash_password(password),"admin")
            )
        print("Admin created. You can now log in from the Admin Login page.")
    except Exception as exc:
        print("Could not create admin:", exc)

if __name__ == "__main__":
    main()
