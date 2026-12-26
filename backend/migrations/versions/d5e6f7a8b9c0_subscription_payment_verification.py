"""Subscription payment verification: TZS currency + submission/verification fields.

Revision ID: d5e6f7a8b9c0
Revises: j6e7f8g9h0i1
Create Date: 2026-12-25
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "d5e6f7a8b9c0"
down_revision: Union[str, Sequence[str], None] = "j6e7f8g9h0i1"
branch_labels = None
depends_on = None


def _columns(insp, table: str) -> set:
    return {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if "subscription_plans" in insp.get_table_names() and "currency" not in _columns(insp, "subscription_plans"):
        op.add_column("subscription_plans", sa.Column("currency", sa.String(length=10), nullable=False, server_default="TZS"))
    if "subscription_payments" in insp.get_table_names():
        cols = _columns(insp, "subscription_payments")
        additions = [
            ("currency", sa.Column("currency", sa.String(length=10), nullable=False, server_default="TZS")),
            ("claimed_amount", sa.Column("claimed_amount", sa.Numeric(12, 2), nullable=True)),
            ("payment_date", sa.Column("payment_date", sa.DateTime(timezone=True), nullable=True)),
            ("receipt_storage_key", sa.Column("receipt_storage_key", sa.String(length=255), nullable=True)),
            ("submitted_at", sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True)),
            ("verified_by_id", sa.Column("verified_by_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=True)),
            ("verified_at", sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True)),
            ("rejection_reason", sa.Column("rejection_reason", sa.String(length=1000), nullable=True)),
        ]
        for name, column in additions:
            if name not in cols:
                op.add_column("subscription_payments", column)


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if "subscription_payments" in insp.get_table_names():
        cols = _columns(insp, "subscription_payments")
        for name in ("rejection_reason", "verified_at", "verified_by_id", "submitted_at",
                     "receipt_storage_key", "payment_date", "claimed_amount", "currency"):
            if name in cols:
                op.drop_column("subscription_payments", name)
    if "subscription_plans" in insp.get_table_names() and "currency" in _columns(insp, "subscription_plans"):
        op.drop_column("subscription_plans", "currency")
