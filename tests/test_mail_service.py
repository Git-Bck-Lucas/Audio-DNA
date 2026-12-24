"""Mailversand, ohne echte Verbindung zu Zoho."""
import smtplib
from unittest.mock import patch

import pytest

from backend.config import settings
from backend.services.mail_service import notify_new_request, send_access_ended, send_access_granted


@pytest.fixture
def smtp_login(monkeypatch):
    monkeypatch.setattr(settings, "SMTP_USER", "user@example.com")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "geheim")


@patch("backend.services.mail_service.smtplib.SMTP")
def test_notification_contains_everything_needed(mock_smtp, smtp_login):
    notify_new_request("Jörg", "joerg@example.com")

    smtp = mock_smtp.return_value.__enter__.return_value
    # Reihenfolge zaehlt: Das Passwort darf nie vor der Verschluesselung rausgehen.
    assert [call[0] for call in smtp.method_calls] == ["starttls", "login", "send_message"]

    message = smtp.send_message.call_args.args[0]
    assert message["To"] == settings.MAIL_ADDRESS
    body = message.get_content()
    assert "Jörg" in body
    assert "joerg@example.com" in body
    assert "https://developer.spotify.com/dashboard" in body


@patch("backend.services.mail_service.smtplib.SMTP")
def test_without_login_nothing_is_sent(mock_smtp, monkeypatch):
    monkeypatch.setattr(settings, "SMTP_USER", "")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "")

    notify_new_request("Anna", "anna@example.com")

    mock_smtp.assert_not_called()


@pytest.mark.parametrize("error", [smtplib.SMTPAuthenticationError(535, b"nein"), TimeoutError()])
@patch("backend.services.mail_service.smtplib.SMTP")
def test_failure_does_not_crash(mock_smtp, smtp_login, error):
    mock_smtp.side_effect = error

    notify_new_request("Anna", "anna@example.com")

    # Der Admin erfaehrt davon ueber den Rueckgabewert.
    assert send_access_granted("Anna", "anna@example.com") is False


@pytest.mark.parametrize("send", [send_access_granted, send_access_ended])
@patch("backend.services.mail_service.smtplib.SMTP")
def test_person_gets_mail_with_link(mock_smtp, smtp_login, send):
    assert send("Anna", "anna@example.com") is True

    message = mock_smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
    assert message["To"] == "anna@example.com"
    assert "Hallo Anna" in message.get_content()
    assert settings.FRONTEND_URL in message.get_content()
