"""Login-Callback: Was passiert, wenn Spotify den Account ablehnt?"""
from unittest.mock import MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from spotipy import SpotifyException

from backend.config import settings
from backend.db.session import get_db
from backend.main import app


@pytest.fixture
def fake_db():
    app.dependency_overrides[get_db] = lambda: MagicMock()
    yield
    app.dependency_overrides.clear()


async def run_login(client: AsyncClient, mock_oauth: MagicMock):
    """Laeuft /login und /callback mit demselben Cookie durch, wie ein Browser."""
    mock_oauth.get_authorize_url.return_value = "https://accounts.spotify.test"
    mock_oauth.get_access_token.return_value = {
        "access_token": "a", "refresh_token": "r", "expires_at": 1893456000,
    }
    await client.get("/api/v1/spotify/login")
    # Den state erzeugt /login zufaellig, hier holen wir ihn aus dem Aufruf zurueck.
    state = mock_oauth.get_authorize_url.call_args.kwargs["state"]
    return await client.get(
        "/api/v1/spotify/callback", params={"code": "code", "state": state}
    )


@pytest.mark.asyncio
@patch("backend.api.v1.spotify.create_user")
@patch("backend.api.v1.spotify.Spotify")
@patch("backend.api.v1.spotify.build_spotify_oauth")
async def test_not_registered_account_gets_hint(
    mock_build_oauth, mock_spotify_class, mock_create_user, fake_db
):
    """403 von Spotify: Hinweis statt Serverfehler, kein User und keine Session."""
    mock_spotify_class.return_value.current_user.side_effect = SpotifyException(
        403, -1, "the user may not be registered"
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await run_login(client, mock_build_oauth.return_value)
        me = await client.get("/api/v1/spotify/me")

    assert response.status_code == 307
    assert response.headers["location"] == f"{settings.FRONTEND_URL}?login=not_registered"
    mock_create_user.assert_not_called()
    assert me.status_code == 401


@pytest.mark.asyncio
@patch("backend.api.v1.spotify.Spotify")
@patch("backend.api.v1.spotify.build_spotify_oauth")
async def test_other_spotify_errors_are_not_hidden(
    mock_build_oauth, mock_spotify_class, fake_db
):
    """Ein Ausfall bei Spotify darf nicht als "nicht freigeschaltet" erscheinen."""
    mock_spotify_class.return_value.current_user.side_effect = SpotifyException(
        503, -1, "service unavailable"
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        with pytest.raises(SpotifyException):
            await run_login(client, mock_build_oauth.return_value)
