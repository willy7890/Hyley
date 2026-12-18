"""SRS page 3: verification workflow, document versions, case joint clients.

Revision ID: c8d2e3f4a5b6
Revises: b7c1d2e3f4a5
Create Date: 2026-12-18
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "c8d2e3f4a5b6"
down_revision: Union[str, Sequence[str], None] = "b7c1d2e3f4a5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(inspector, table: str, column: str) -> bool:
    return column in {c["name"] for c in inspector.get_columns(table)}


def _has_table(inspector, table: str) -> bool:
    return table in inspector.get_table_names()


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    if not _has_column(inspector, "institutions", "institution_code"):
        op.add_column("institutions", sa.Column("institution_code", sa.String(length=50), nullable=True))
        op.create_index("ix_institutions_institution_code", "institutions", ["institution_code"], unique=True)
    if not _has_column(inspector, "institutions", "approved_at"):
        op.add_column("institutions", sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True))
    if not _has_column(inspector, "institutions", "approved_by"):
        op.add_column("institutions", sa.Column("approved_by", sa.UUID(), nullable=True))

    if not _has_table(inspector, "document_submission_versions"):
        op.create_table(
            "document_submission_versions",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("document_id", sa.UUID(), sa.ForeignKey("institution_documents.id", ondelete="CASCADE"), nullable=False),
            sa.Column("version_number", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("storage_key", sa.String(length=500), nullable=False),
            sa.Column("file_name", sa.String(length=255), nullable=True),
            sa.Column("mime_type", sa.String(length=100), nullable=True),
            sa.Column("size_bytes", sa.Integer(), nullable=True),
            sa.Column("submitted_by", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("submitted_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("status", sa.String(length=30), nullable=False, server_default="Submitted"),
            sa.Column("reviewer_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("review_reason", sa.String(), nullable=True),
        )
        op.create_index("ix_document_submission_versions_document_id", "document_submission_versions", ["document_id"])

    if not _has_table(inspector, "case_clients"):
        op.create_table(
            "case_clients",
            sa.Column("id", sa.UUID(), primary_key=True, nullable=False),
            sa.Column("case_id", sa.UUID(), sa.ForeignKey("cases.id", ondelete="CASCADE"), nullable=False),
            sa.Column("client_id", sa.UUID(), sa.ForeignKey("clients.id", ondelete="CASCADE"), nullable=False),
            sa.Column("role", sa.String(length=30), nullable=False, server_default="joint"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("case_id", "client_id", name="uq_case_client"),
        )
        op.create_index("ix_case_clients_case_id", "case_clients", ["case_id"])
        op.create_index("ix_case_clients_client_id", "case_clients", ["client_id"])


def downgrade() -> None:
    # Non-destructive downgrade: keep data.
    pass
