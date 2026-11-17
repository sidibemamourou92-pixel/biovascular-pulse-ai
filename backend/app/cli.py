"""Administrative command-line tasks.

Usage:
    python -m app.cli create-superadmin --email admin@example.com --name "Platform Admin"
    python -m app.cli check-db
"""

from __future__ import annotations

import argparse
import getpass
import sys

from sqlalchemy import select, text

from app.core.security import hash_password, validate_password_strength
from app.db.session import SessionLocal
from app.models.billing import Subscription, SubscriptionPlan
from app.models.enums import SubscriptionStatus, UserRole
from app.models.user import User
from app.services.auth import utcnow


def create_superadmin(email: str, name: str) -> int:
    email = email.strip().lower()
    password = getpass.getpass("Password: ")
    if password != getpass.getpass("Confirm password: "):
        print("Passwords do not match.", file=sys.stderr)
        return 1
    problems = validate_password_strength(password)
    if problems:
        print("\n".join(problems), file=sys.stderr)
        return 1
    with SessionLocal() as db:
        if db.scalar(select(User.id).where(User.email == email)):
            print(f"A user with email {email} already exists.", file=sys.stderr)
            return 1
        user = User(
            email=email,
            full_name=name,
            hashed_password=hash_password(password),
            role=UserRole.SUPER_ADMIN,
            email_verified_at=utcnow(),
        )
        db.add(user)
        db.flush()
        # Like every account, start on the Free plan (the app reads the current plan everywhere).
        free = db.scalar(select(SubscriptionPlan).where(SubscriptionPlan.code == "FREE"))
        if free is not None:
            db.add(Subscription(plan_id=free.id, user_id=user.id, status=SubscriptionStatus.ACTIVE))
        db.commit()
    print(f"Super administrator {email} created.")
    return 0


def check_db() -> int:
    with SessionLocal() as db:
        version = db.execute(text("SELECT version()")).scalar_one()
        revision = db.execute(text("SELECT version_num FROM alembic_version")).scalar_one_or_none()
    print(f"Connected: {version}\nSchema revision: {revision}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    sub = parser.add_subparsers(dest="command", required=True)
    sa = sub.add_parser("create-superadmin", help="Create a SUPER_ADMIN account")
    sa.add_argument("--email", required=True)
    sa.add_argument("--name", default="Platform Administrator")
    sub.add_parser("check-db", help="Verify database connectivity and schema revision")
    args = parser.parse_args(argv)
    if args.command == "create-superadmin":
        return create_superadmin(args.email, args.name)
    return check_db()


if __name__ == "__main__":
    raise SystemExit(main())
