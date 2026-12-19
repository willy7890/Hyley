"""SRS 11/12: notification preferences, delivery retry fields, audit status.

Revision ID: j6e7f8g9h0i1
Revises: i5d6e7f8g9h0
Create Date: 2026-12-18
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "j6e7f8g9h0i1"
down_revision: Union[str, Sequence[str], None] = "i5d6e7f8g9h0"
branch_labels = None
depends_on = None


def _has_column(insp, table: str, column: str) -> bool:
    return column in {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    if "audit_logs" in insp.get_table_names() and not _has_column(insp, "audit_logs", "status"):
        op.add_column("audit_logs", sa.Column("status", sa.String(length=20), nullable=False, server_default="success"))

    if "notification_deliveries" in insp.get_table_names():
        if not _has_column(insp, "notification_deliveries", "retry_count"):
            op.add_column("notification_deliveries", sa.Column("retry_count", sa.Integer(), nullable=False, server_default="0"))
        if not _has_column(insp, "notification_deliveries", "last_error"):
            op.add_column("notification_deliveries", sa.Column("last_error", sa.String(), nullable=True))

    if "notification_preferences" not in insp.get_table_names():
        op.create_table(
            "notification_preferences",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("category", sa.String(length=60), nullable=False),
            sa.Column("channel", sa.String(length=20), nullable=False),
            sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("user_id", "category", "channel", name="uq_notification_pref_user_cat_channel"),
        )
        op.create_index("ix_notification_preferences_user_id", "notification_preferences", ["user_id"])


def downgrade() -> None:
    pass
