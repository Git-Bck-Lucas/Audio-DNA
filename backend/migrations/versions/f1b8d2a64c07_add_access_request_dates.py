"""add activated_at and removed_at to access_requests

Revision ID: f1b8d2a64c07
Revises: e5a7c91d3f42
Create Date: 2026-12-24 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f1b8d2a64c07'
down_revision: Union[str, Sequence[str], None] = 'e5a7c91d3f42'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Beide bleiben leer, bis es so weit ist. Deshalb nullable, und bestehende Zeilen
    # brauchen keinen Startwert.
    op.add_column('access_requests', sa.Column('activated_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('access_requests', sa.Column('removed_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column('access_requests', 'removed_at')
    op.drop_column('access_requests', 'activated_at')
