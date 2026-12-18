"""SRS page 4: case view prefs, account transfer, staff category/feature restrictions.

Revision ID: d9e3f4a5b6c7
Revises: c8d2e3f4a5b6
Create Date: 2026-12-18
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "d9e3f4a5b6c7"
down_revision: Union[str, Sequence[str], None] = "c8d2e3f4a5b6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(inspector, table: str) -> bool:
    return table in inspector.get_table_names()


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not _has_table(inspector, "case_view_preferences"):
        op.create_table(
            "case_view_preferences",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("user_id", sa.UUID(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("case_id", sa.UUID(), sa.ForeignKey("cases.id", ondelete="CASCADE"), nullable=False),
            sa.Column("hidden", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("user_id", "case_id", name="uq_case_view_pref_user_case"),
        )
        op.create_index("ix_case_view_preferences_user_id", "case_view_preferences", ["user_id"])
        op.create_index("ix_case_view_preferences_case_id", "case_view_preferences", ["case_id"])

    if not _has_table(inspector, "account_transfer_requests"):
        op.create_table(
            "account_transfer_requests",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("institution_id", sa.UUID(), sa.ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False),
            sa.Column("initiator_user_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("recipient_user_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("recipient_email", sa.String(length=255), nullable=False),
            sa.Column("status", sa.String(length=30), nullable=False, server_default="PENDING_OTP"),
            sa.Column("otp_hash", sa.String(length=255), nullable=True),
            sa.Column("otp_expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("otp_attempts", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("request_expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    if not _has_table(inspector, "staff_case_categories"):
        op.create_table(
            "staff_case_categories",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("staff_id", sa.UUID(), sa.ForeignKey("staff.id", ondelete="CASCADE"), nullable=False),
            sa.Column("category", sa.String(length=30), nullable=False),
            sa.UniqueConstraint("staff_id", "category", name="uq_staff_case_category"),
        )
        op.create_index("ix_staff_case_categories_staff_id", "staff_case_categories", ["staff_id"])

    if not _has_table(inspector, "staff_feature_permissions"):
        op.create_table(
            "staff_feature_permissions",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("staff_id", sa.UUID(), sa.ForeignKey("staff.id", ondelete="CASCADE"), nullable=False),
            sa.Column("permission_code", sa.String(length=80), nullable=False),
            sa.Column("allowed", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.UniqueConstraint("staff_id", "permission_code", name="uq_staff_feature_permission"),
        )
        op.create_index("ix_staff_feature_permissions_staff_id", "staff_feature_permissions", ["staff_id"])


def downgrade() -> None:
    pass
