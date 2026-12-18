"""Initial schema — all 37 tables for the centralized Law Suit platform.

Revision ID: 9248ace0362f
Revises:
Create Date: 2026-12-12
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

from app.core.database import Base
import app.models  # noqa: F401 — ensures every table is registered in metadata

revision: str = "9248ace0362f"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create the complete normalized schema."""
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    """Drop all schema objects (only used when explicitly rolling back to base)."""
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)
