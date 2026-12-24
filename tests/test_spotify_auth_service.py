from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from backend.services.spotify_auth_service import get_valid_access_token


def test_deleted_tokens_require_new_login():
    """Zugang beendet, aber der Browser hat noch eine gueltige Session."""
    user = MagicMock(access_token=None, refresh_token=None, token_expires_at=None)

    with pytest.raises(HTTPException) as error:
        get_valid_access_token(MagicMock(), user)

    assert error.value.status_code == 401
