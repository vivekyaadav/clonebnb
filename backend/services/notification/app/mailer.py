"""Mock email through SMTP (Mailpit in compose). Best effort: failures are logged
and never affect notification processing."""

import logging
import smtplib
from email.message import EmailMessage

log = logging.getLogger(__name__)


class Mailer:
    def __init__(self, host: str, port: int, sender: str):
        self.host = host
        self.port = port
        self.sender = sender

    def send(self, to_name: str, to_email: str, subject: str, body: str) -> bool:
        if not self.host:
            return False
        msg = EmailMessage()
        msg["From"] = self.sender
        msg["To"] = f"{to_name} <{to_email}>"
        msg["Subject"] = subject
        msg.set_content(body)
        try:
            with smtplib.SMTP(self.host, self.port, timeout=5) as smtp:
                smtp.send_message(msg)
            return True
        except (OSError, smtplib.SMTPException) as exc:
            log.warning("email to %s failed: %s", to_email, exc)
            return False
