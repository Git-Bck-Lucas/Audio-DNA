"""Was darf das Frontend von einer Antwort der API sehen?"""
import pytest
from httpx import ASGITransport, AsyncClient

from backend.config import settings
from backend.main import app


@pytest.mark.asyncio
async def test_frontend_can_read_retry_after():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/health", headers={"Origin": settings.FRONTEND_URL})

    assert response.headers["access-control-expose-headers"] == "Retry-After"
