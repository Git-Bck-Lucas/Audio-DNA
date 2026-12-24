import logging
import smtplib
import ssl
from email.message import EmailMessage

from backend.config import settings

logger = logging.getLogger("audio_dna.mail")

DASHBOARD_URL = "https://developer.spotify.com/dashboard"


def _send(to: str, subject: str, body: str) -> None:
    """Verschickt eine Text-Mail. Wirft nie, denn eine Mail darf nichts anderes aufhalten."""
    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        logger.warning("Mail nicht verschickt: SMTP ist nicht eingerichtet")
        return

    message = EmailMessage()
    message["From"] = settings.MAIL_ADDRESS
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
            # Port 587 beginnt unverschluesselt. Erst starttls, dann das Passwort. Der
            # Context prueft das Zertifikat, sonst koennte sich jemand als Zoho ausgeben.
            smtp.starttls(context=ssl.create_default_context())
            smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException):
        logger.exception("Mailversand fehlgeschlagen")


def notify_new_request(name: str, email: str) -> None:
    """Sagt mir Bescheid, dass jemand auf einen Platz wartet."""
    _send(
        to=settings.MAIL_ADDRESS,
        subject="Audio DNA: neue Zugangsanfrage",
        body=(
            "Jemand möchte Audio DNA ausprobieren.\n\n"
            f"Name: {name}\n"
            f"Spotify-Mail: {email}\n\n"
            f"Im Dashboard unter User Management eintragen:\n{DASHBOARD_URL}\n"
        ),
    )
