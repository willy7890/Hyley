"""SRS 7.1A case access invitations.

Revision ID: f2a3b4c5d6e7
Revises: e1f2a3b4c5d6
Create Date: 2026-12-18
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "f2a3b4c5d6e7"
down_revision: Union[str, Sequence[str], None] = "e1f2a3b4c5d6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "case_access_invitations" not in inspector.get_table_names():
        op.create_table(
            "case_access_invitations",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("case_id", sa.UUID(), sa.ForeignKey("cases.id", ondelete="CASCADE"), nullable=False),
            sa.Column("institution_id", sa.UUID(), sa.ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False),
            sa.Column("invited_by_user_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("invitee_email", sa.String(length=255), nullable=False),
            sa.Column("token_hash", sa.String(length=64), nullable=False),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="Pending"),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("accepted_by_user_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_case_access_invitations_case_id", "case_access_invitations", ["case_id"])
        op.create_index("ix_case_access_invitations_invitee_email", "case_access_invitations", ["invitee_email"])
        op.create_index("ix_case_access_invitations_token_hash", "case_access_invitations", ["token_hash"], unique=True)


def downgrade() -> None:
    pass
