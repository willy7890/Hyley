"""SRS 8.3/8.4/9 foundations: exceptional access, refund/disbursement workflow fields.

Revision ID: h4c5d6e7f8g9
Revises: g3b4c5d6e7f8
Create Date: 2026-12-18
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "h4c5d6e7f8g9"
down_revision: Union[str, Sequence[str], None] = "g3b4c5d6e7f8"
branch_labels = None
depends_on = None


def _has_column(insp, table: str, column: str) -> bool:
    return column in {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    if "exceptional_case_access_grants" not in insp.get_table_names():
        op.create_table(
            "exceptional_case_access_grants",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("institution_id", sa.UUID(), sa.ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False),
            sa.Column("case_id", sa.UUID(), sa.ForeignKey("cases.id", ondelete="CASCADE"), nullable=True),
            sa.Column("admin_user_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("granted_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("purpose", sa.String(), nullable=False),
            sa.Column("permission_code", sa.String(length=80), nullable=False, server_default="case.privileged_metadata"),
            sa.Column("scope", sa.String(length=50), nullable=False, server_default="metadata"),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="Approved"),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_exceptional_case_access_grants_institution_id", "exceptional_case_access_grants", ["institution_id"])
        op.create_index("ix_exceptional_case_access_grants_case_id", "exceptional_case_access_grants", ["case_id"])
        op.create_index("ix_exceptional_case_access_grants_admin_user_id", "exceptional_case_access_grants", ["admin_user_id"])

    if "refunds" in insp.get_table_names():
        for name, col in [
            ("requested_by", sa.Column("requested_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True)),
            ("requested_at", sa.Column("requested_at", sa.DateTime(timezone=True), nullable=True)),
            ("eligibility_result", sa.Column("eligibility_result", sa.String(length=30), nullable=True)),
            ("institution_decision", sa.Column("institution_decision", sa.String(length=30), nullable=True)),
            ("institution_decided_by", sa.Column("institution_decided_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True)),
            ("institution_decided_at", sa.Column("institution_decided_at", sa.DateTime(timezone=True), nullable=True)),
            ("admin_decision", sa.Column("admin_decision", sa.String(length=30), nullable=True)),
            ("admin_decided_by", sa.Column("admin_decided_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True)),
            ("admin_decided_at", sa.Column("admin_decided_at", sa.DateTime(timezone=True), nullable=True)),
            ("gateway_reference", sa.Column("gateway_reference", sa.String(length=255), nullable=True)),
        ]:
            if not _has_column(insp, "refunds", name):
                op.add_column("refunds", col)

    if "disbursement_requests" in insp.get_table_names():
        for name, col in [
            ("supporting_document_ids", sa.Column("supporting_document_ids", sa.JSON(), nullable=True)),
            ("reviewed_by", sa.Column("reviewed_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True)),
            ("reviewed_at", sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True)),
            ("account_approved_by", sa.Column("account_approved_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True)),
            ("account_approved_at", sa.Column("account_approved_at", sa.DateTime(timezone=True), nullable=True)),
            ("settlement_reference", sa.Column("settlement_reference", sa.String(length=255), nullable=True)),
        ]:
            if not _has_column(insp, "disbursement_requests", name):
                op.add_column("disbursement_requests", col)


def downgrade() -> None:
    pass
