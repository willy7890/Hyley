"""Subscriptions: explicit TZS currency on plans and subscription payments.

Revision ID: c3d4e5f6a7b8
Revises: b1c2d3e4f5a6
Create Date: 2026-12-25
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, Sequence[str], None] = "b1c2d3e4f5a6"
branch_labels = None
depends_on = None


def _columns(insp, table: str) -> set:
    return {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if "subscription_plans" in insp.get_table_names() and "currency" not in _columns(insp, "subscription_plans"):
        op.add_column("subscription_plans", sa.Column("currency", sa.String(length=10), nullable=False, server_default="TZS"))
    if "subscription_payments" in insp.get_table_names() and "currency" not in _columns(insp, "subscription_payments"):
        op.add_column("subscription_payments", sa.Column("currency", sa.String(length=10), nullable=False, server_default="TZS"))


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if "subscription_payments" in insp.get_table_names() and "currency" in _columns(insp, "subscription_payments"):
        op.drop_column("subscription_payments", "currency")
    if "subscription_plans" in insp.get_table_names() and "currency" in _columns(insp, "subscription_plans"):
        op.drop_column("subscription_plans", "currency")
