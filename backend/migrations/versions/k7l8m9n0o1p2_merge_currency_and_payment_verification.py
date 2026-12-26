"""Merge subscription currency (c3d4e5f6a7b8) and payment verification (d5e6f7a8b9c0) heads.

Both branches descend from j6e7f8g9h0i1 and were authored independently
(meeting creation / subscription planning), leaving Alembic with two heads.
Their only overlapping operation (adding ``currency`` columns) is guarded
by inspection in both migrations, so a no-op merge revision is safe on
fresh databases and on databases already at either head.

Revision ID: k7l8m9n0o1p2
Revises: c3d4e5f6a7b8, d5e6f7a8b9c0
Create Date: 2026-12-26
"""
from typing import Sequence, Union

revision: str = "k7l8m9n0o1p2"
down_revision: Union[str, Sequence[str], None] = ("c3d4e5f6a7b8", "d5e6f7a8b9c0")
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
