"""Transactional email with pluggable backends.

* ``console`` (development): messages are logged and kept in an in-process
  outbox so developers can follow verification / reset links locally.
* ``smtp`` (staging/production): delivered through an SMTP relay with STARTTLS.
"""

from __future__ import annotations

import logging
import smtplib
from collections import deque
from dataclasses import dataclass
from email.message import EmailMessage as MimeMessage
from functools import lru_cache
from typing import Protocol

from app.core.config import get_settings

logger = logging.getLogger("app.email")


@dataclass(frozen=True)
class EmailMessage:
    to: str
    subject: str
    text: str


class EmailBackend(Protocol):
    def send(self, message: EmailMessage) -> None: ...


class ConsoleEmailBackend:
    def __init__(self) -> None:
        self.outbox: deque[EmailMessage] = deque(maxlen=100)

    def send(self, message: EmailMessage) -> None:
        self.outbox.append(message)
        logger.info("[console email] to=%s subject=%r\n%s", message.to, message.subject, message.text)


class SMTPEmailBackend:
    def send(self, message: EmailMessage) -> None:
        settings = get_settings()
        if not settings.smtp_host:
            raise RuntimeError("SMTP_HOST is not configured")
        mime = MimeMessage()
        mime["From"] = settings.email_from
        mime["To"] = message.to
        mime["Subject"] = message.subject
        mime.set_content(message.text)
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
            if settings.smtp_use_starttls:
                smtp.starttls()
            if settings.smtp_username and settings.smtp_password:
                smtp.login(settings.smtp_username, settings.smtp_password.get_secret_value())
            smtp.send_message(mime)


@lru_cache
def get_email_backend() -> EmailBackend:
    if get_settings().email_backend == "smtp":
        return SMTPEmailBackend()
    return ConsoleEmailBackend()


def send_email_safely(message: EmailMessage) -> None:
    """Run in a background task: failures are logged, never surfaced to the
    client (which would otherwise leak whether an account exists)."""
    try:
        get_email_backend().send(message)
    except Exception:
        logger.exception("Failed to send email to %s", message.to)


# ------------------------------------------------------------------ templates

_SIGNATURE = "\n\n— BioVascular Pulse AI\nContactless Physiological Intelligence."


def verification_email(to: str, name: str, token: str) -> EmailMessage:
    link = f"{get_settings().frontend_url}/verify-email?token={token}"
    hours = get_settings().email_verification_ttl_hours
    return EmailMessage(
        to=to,
        subject="Verify your BioVascular Pulse AI email address",
        text=(
            f"Hello {name},\n\nPlease confirm your email address by opening the link below:\n\n{link}\n\n"
            f"This link expires in {hours} hours. If you did not create an account, you can ignore this email."
            + _SIGNATURE
        ),
    )


def password_reset_email(to: str, name: str, token: str) -> EmailMessage:
    link = f"{get_settings().frontend_url}/reset-password?token={token}"
    minutes = get_settings().password_reset_ttl_minutes
    return EmailMessage(
        to=to,
        subject="Reset your BioVascular Pulse AI password",
        text=(
            f"Hello {name},\n\nA password reset was requested for your account. Open the link below to choose "
            f"a new password:\n\n{link}\n\nThis link expires in {minutes} minutes and can be used once. "
            "If you did not request a reset, ignore this email — your password is unchanged." + _SIGNATURE
        ),
    )


def password_changed_email(to: str, name: str) -> EmailMessage:
    return EmailMessage(
        to=to,
        subject="Your BioVascular Pulse AI password was changed",
        text=(
            f"Hello {name},\n\nThe password for your account was just changed and all other sessions were "
            "signed out. If this was not you, reset your password immediately and contact support." + _SIGNATURE
        ),
    )
