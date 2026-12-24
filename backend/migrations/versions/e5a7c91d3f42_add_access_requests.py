"""add access_requests table

Revision ID: e5a7c91d3f42
Revises: 37eaf9fce33b
Create Date: 2026-12-24 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e5a7c91d3f42'
down_revision: Union[str, Sequence[str], None] = '37eaf9fce33b'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'access_requests',
        sa.Column('id', sa.Integer(), primary_key=True),
        # Fuer die Datenbank normale Strings. Verschluesselt wird im Model (EncryptedString).
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('email', sa.String(), nullable=False),
        sa.Column('status', sa.String(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("status IN ('open', 'active', 'removed')", name='ck_access_requests_status'),
    )


def downgrade() -> None:
    op.drop_table('access_requests')
