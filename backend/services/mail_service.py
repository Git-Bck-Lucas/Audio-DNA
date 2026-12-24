import logging
import smtplib
import ssl
from email.message import EmailMessage

from backend.config import settings
from backend.services.place_rules import AFTER_ANALYSIS, WITHOUT_ANALYSIS

logger = logging.getLogger("audio_dna.mail")

SPOTIFY_APPS_URL = "https://www.spotify.com/account/apps/"


def _send(to: str, subject: str, body: str) -> bool:
    """Verschickt eine Text-Mail und sagt, ob das geklappt hat.

    Wirft nie, denn eine Mail darf nichts anderes aufhalten.
    """
    if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        logger.warning("Mail nicht verschickt: SMTP ist nicht eingerichtet")
        return False

    try:
        message = EmailMessage()
        message["From"] = settings.MAIL_ADDRESS
        message["To"] = to
        message["Subject"] = subject
        message.set_content(body)

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as smtp:
            # Port 587 beginnt unverschluesselt. Erst starttls, dann das Passwort. Der
            # Context prueft das Zertifikat, sonst koennte sich jemand als Zoho ausgeben.
            smtp.starttls(context=ssl.create_default_context())
            smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            smtp.send_message(message)
    # ValueError: Adresse, aus der sich keine gueltige Mail bauen laesst
    except (OSError, smtplib.SMTPException, ValueError):
        logger.exception("Mailversand fehlgeschlagen")
        return False
    return True


def notify_new_request() -> None:
    """Sagt mir Bescheid, dass jemand auf einen Platz wartet.

    Bewusst ohne Name und Adresse. Sonst laegen sie auch im Postfach und muessten dort
    nach Ablauf der Fristen von Hand geloescht werden.
    """
    _send(
        to=settings.MAIL_ADDRESS,
        subject="Audio DNA: neue Zugangsanfrage",
        body=(
            "Jemand möchte Audio DNA ausprobieren.\n\n"
            "Wer es ist, steht in der Verwaltung (einloggen, dann unten auf Verwaltung):\n"
            f"{settings.FRONTEND_URL}\n"
        ),
    )


def send_access_granted(name: str, email: str) -> bool:
    return _send(
        to=email,
        subject="Audio DNA: du bist freigeschaltet",
        body=(
            f"Hallo {name},\n\n"
            "du hast jetzt einen Platz bei Audio DNA. Logg dich hier mit deinem "
            "Spotify-Account ein:\n"
            f"{settings.FRONTEND_URL}\n\n"
            f"Nimm bitte den Account mit der Adresse {email}, nur der ist freigeschaltet. "
            "Klappt der Login nicht gleich, versuch es etwas später nochmal.\n\n"
            "Spotify erlaubt mir nur 5 Nutzer gleichzeitig. Wenn andere warten, gebe ich deinen "
            f"Platz deshalb weiter, frühestens {AFTER_ANALYSIS.days} Tage nach deiner ersten "
            f"Analyse oder nach {WITHOUT_ANALYSIS.days} Tagen ohne Analyse.\n\n"
            "Viel Spaß!\n"
            "Lucas\n"
        ),
    )


def send_access_ended(name: str, email: str) -> bool:
    return _send(
        to=email,
        subject="Audio DNA: dein Zugang ist beendet",
        body=(
            f"Hallo {name},\n\n"
            "dein Zugang zu Audio DNA ist jetzt beendet, damit auch andere einen Platz "
            "bekommen.\n\n"
            "Deinen Namen und deine Mailadresse lösche ich spätestens in 30 Tagen. Hast du "
            "Analysen gemacht, bleiben sie gespeichert. Möchtest du, dass ich sie auch lösche, "
            "antworte einfach auf diese Mail.\n\n"
            "Den Zugriff der App kannst du zusätzlich in deinem Spotify-Konto entfernen:\n"
            f"{SPOTIFY_APPS_URL}\n\n"
            "Willst du nochmal rein, frag einfach wieder einen Platz an:\n"
            f"{settings.FRONTEND_URL}\n\n"
            "Viele Grüße\n"
            "Lucas\n"
        ),
    )
