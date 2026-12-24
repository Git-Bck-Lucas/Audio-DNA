"""link access_requests to users

Revision ID: a93c5e7b1d20
Revises: f1b8d2a64c07
Create Date: 2026-12-24 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a93c5e7b1d20'
down_revision: Union[str, Sequence[str], None] = 'f1b8d2a64c07'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('access_requests', sa.Column('user_id', sa.Integer(), nullable=True))
    op.create_foreign_key('fk_access_requests_user_id', 'access_requests', 'users', ['user_id'], ['id'])


def downgrade() -> None:
    op.drop_constraint('fk_access_requests_user_id', 'access_requests', type_='foreignkey')
    op.drop_column('access_requests', 'user_id')
