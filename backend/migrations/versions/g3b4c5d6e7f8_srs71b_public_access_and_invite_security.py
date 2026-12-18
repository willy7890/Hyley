"""SRS 7.1 continuation: invite OTP/security fields + case public access config.

Revision ID: g3b4c5d6e7f8
Revises: f2a3b4c5d6e7
Create Date: 2026-12-18
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "g3b4c5d6e7f8"
down_revision: Union[str, Sequence[str], None] = "f2a3b4c5d6e7"
branch_labels = None
depends_on = None


def _has_column(insp, table: str, column: str) -> bool:
    return column in {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    if "case_access_invitations" in insp.get_table_names():
        cols = [
            ("otp_hash", sa.String(length=255)),
            ("otp_expires_at", sa.DateTime(timezone=True)),
            ("otp_attempts", sa.Integer(), {"nullable": False, "server_default": "0"}),
            ("otp_verified_at", sa.DateTime(timezone=True)),
            ("token_used_at", sa.DateTime(timezone=True)),
        ]
        for name, coltype, *rest in cols:
            if not _has_column(insp, "case_access_invitations", name):
                kwargs = rest[0] if rest else {}
                op.add_column("case_access_invitations", sa.Column(name, coltype, nullable=kwargs.get("nullable", True), server_default=kwargs.get("server_default")))

    if "users" in insp.get_table_names() and not _has_column(insp, "users", "system_admin_role_code"):
        op.add_column("users", sa.Column("system_admin_role_code", sa.String(length=60), nullable=True))
        op.create_index("ix_users_system_admin_role_code", "users", ["system_admin_role_code"])

    if "case_public_access" not in insp.get_table_names():
        op.create_table(
            "case_public_access",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("case_id", sa.UUID(), sa.ForeignKey("cases.id", ondelete="CASCADE"), nullable=False),
            sa.Column("institution_id", sa.UUID(), sa.ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False),
            sa.Column("public_token", sa.String(length=64), nullable=False),
            sa.Column("updates_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("chats_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("calendar_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("notifications_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("meetings_enabled", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("updated_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_case_public_access_case_id", "case_public_access", ["case_id"], unique=True)
        op.create_index("ix_case_public_access_institution_id", "case_public_access", ["institution_id"])
        op.create_index("ix_case_public_access_public_token", "case_public_access", ["public_token"], unique=True)


def downgrade() -> None:
    pass
