"""Sessions: distinguish refresh rotation from logout revocation.

Adds sessions.rotated_at. Refresh rotation sets rotated_at (refresh token
consumed; the previous access token remains valid until its own expiry),
while logout/revoke-all set revoked_at (access killed immediately).

Revision ID: b1c2d3e4f5a6
Revises: a1b2c3d4e5f6
Create Date: 2026-12-25
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b1c2d3e4f5a6"
down_revision: Union[str, Sequence[str], None] = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if "sessions" not in insp.get_table_names():
        return
    columns = {c["name"] for c in insp.get_columns("sessions")}
    if "rotated_at" not in columns:
        op.add_column("sessions", sa.Column("rotated_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if "sessions" not in insp.get_table_names():
        return
    columns = {c["name"] for c in insp.get_columns("sessions")}
    if "rotated_at" in columns:
        op.drop_column("sessions", "rotated_at")
