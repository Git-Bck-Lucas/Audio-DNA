"""add study_responses

Revision ID: b7d3f05e9a18
Revises: a93c5e7b1d20
Create Date: 2026-12-24 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'b7d3f05e9a18'
down_revision: Union[str, Sequence[str], None] = 'a93c5e7b1d20'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'study_responses',
        sa.Column('id', sa.Integer(), primary_key=True),
        # Diese drei werden beim Ende des Zugangs geleert, deshalb nullable.
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), unique=True),
        sa.Column('analysis_id', sa.Integer(), sa.ForeignKey('analysis.id')),
        sa.Column('created_at', sa.DateTime(timezone=True)),
        sa.Column('instrument', sa.String(), nullable=False),
        sa.Column('answers', postgresql.JSONB(), nullable=False),
        sa.Column('app_scores', postgresql.JSONB(), nullable=False),
        sa.Column('mode', sa.String(), nullable=False),
        sa.Column('model', sa.String()),
        sa.Column('prompt_version', sa.String()),
        sa.Column('before_result', sa.Boolean(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table('study_responses')
