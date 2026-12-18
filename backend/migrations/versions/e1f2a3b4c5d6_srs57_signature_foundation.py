"""SRS 5.7 signature foundation: request fields, signers, fields, events.

Revision ID: e1f2a3b4c5d6
Revises: d9e3f4a5b6c7
Create Date: 2026-12-18
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "e1f2a3b4c5d6"
down_revision: Union[str, Sequence[str], None] = "d9e3f4a5b6c7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_table(inspector, table: str) -> bool:
    return table in inspector.get_table_names()


def _has_column(inspector, table: str, column: str) -> bool:
    return column in {c["name"] for c in inspector.get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    # Extend signature_requests
    for name, col in [
        ("case_id", sa.Column("case_id", sa.UUID(), nullable=True)),
        ("requested_by", sa.Column("requested_by", sa.UUID(), nullable=True)),
        ("signing_mode", sa.Column("signing_mode", sa.String(length=20), nullable=True)),
        ("expires_at", sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True)),
        ("records_folder", sa.Column("records_folder", sa.String(length=255), nullable=True)),
        ("original_checksum", sa.Column("original_checksum", sa.String(length=64), nullable=True)),
        ("signed_document_id", sa.Column("signed_document_id", sa.UUID(), nullable=True)),
        ("signed_checksum", sa.Column("signed_checksum", sa.String(length=64), nullable=True)),
        ("certificate_document_id", sa.Column("certificate_document_id", sa.UUID(), nullable=True)),
        ("certificate_checksum", sa.Column("certificate_checksum", sa.String(length=64), nullable=True)),
        ("void_reason", sa.Column("void_reason", sa.String(), nullable=True)),
    ]:
        if _has_table(inspector, "signature_requests") and not _has_column(inspector, "signature_requests", name):
            op.add_column("signature_requests", col)

    if not _has_table(inspector, "signature_signers"):
        op.create_table(
            "signature_signers",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("request_id", sa.UUID(), sa.ForeignKey("signature_requests.id", ondelete="CASCADE"), nullable=False),
            sa.Column("signer_type", sa.String(length=20), nullable=False),
            sa.Column("user_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("full_name", sa.String(length=255), nullable=True),
            sa.Column("email", sa.String(length=255), nullable=True),
            sa.Column("phone", sa.String(length=50), nullable=True),
            sa.Column("order_index", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("status", sa.String(length=20), nullable=False, server_default="Pending"),
            sa.Column("otp_hash", sa.String(length=255), nullable=True),
            sa.Column("otp_expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("otp_attempts", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("otp_verified_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("viewed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("signed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("declined_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("decline_reason", sa.String(), nullable=True),
            sa.Column("signature_method", sa.String(length=20), nullable=True),
            sa.Column("signature_data", sa.String(), nullable=True),
            sa.Column("access_token_hash", sa.String(length=64), nullable=True),
            sa.Column("access_token_expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_signature_signers_request_id", "signature_signers", ["request_id"])

    if not _has_table(inspector, "signature_fields"):
        op.create_table(
            "signature_fields",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("request_id", sa.UUID(), sa.ForeignKey("signature_requests.id", ondelete="CASCADE"), nullable=False),
            sa.Column("signer_id", sa.UUID(), sa.ForeignKey("signature_signers.id", ondelete="CASCADE"), nullable=False),
            sa.Column("field_type", sa.String(length=20), nullable=False),
            sa.Column("page_number", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("x", sa.Numeric(10, 4), nullable=False, server_default="0"),
            sa.Column("y", sa.Numeric(10, 4), nullable=False, server_default="0"),
            sa.Column("width", sa.Numeric(10, 4), nullable=False, server_default="0"),
            sa.Column("height", sa.Numeric(10, 4), nullable=False, server_default="0"),
            sa.Column("required", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("value", sa.String(), nullable=True),
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        )

    if not _has_table(inspector, "signature_events"):
        op.create_table(
            "signature_events",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("request_id", sa.UUID(), sa.ForeignKey("signature_requests.id", ondelete="CASCADE"), nullable=False),
            sa.Column("signer_id", sa.UUID(), sa.ForeignKey("signature_signers.id"), nullable=True),
            sa.Column("actor_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("institution_id", sa.UUID(), nullable=True),
            sa.Column("event_type", sa.String(length=60), nullable=False),
            sa.Column("outcome", sa.String(length=30), nullable=False, server_default="success"),
            sa.Column("ip_address", sa.String(length=45), nullable=True),
            sa.Column("device_info", sa.String(length=500), nullable=True),
            sa.Column("document_checksum", sa.String(length=64), nullable=True),
            sa.Column("metadata", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_signature_events_request_id", "signature_events", ["request_id"])


def downgrade() -> None:
    pass
