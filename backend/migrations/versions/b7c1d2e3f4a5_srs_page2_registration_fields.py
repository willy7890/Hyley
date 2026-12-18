"""SRS page 2: institution registration fields and verification metadata.

Revision ID: b7c1d2e3f4a5
Revises: 9248ace0362f
Create Date: 2026-12-18
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "b7c1d2e3f4a5"
down_revision: Union[str, Sequence[str], None] = "9248ace0362f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _has_column(inspector, table: str, column: str) -> bool:
    return column in {c["name"] for c in inspector.get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = [
        ("applicant_full_name", sa.String(length=255)),
        ("applicant_phone", sa.String(length=50)),
        ("applicant_email", sa.String(length=255)),
        ("applicant_nin_hash", sa.String(length=128)),
        ("applicant_nin_masked", sa.String(length=20)),
        ("business_licence_details", sa.String()),
        ("company_registration_details", sa.String()),
        ("professional_credentials", sa.String()),
    ]
    for name, col_type in columns:
        if not _has_column(inspector, "institutions", name):
            op.add_column("institutions", sa.Column(name, col_type, nullable=True))

    # Ensure verification document metadata columns exist (older DBs).
    if _has_column(inspector, "institution_documents", "size_bytes") is False:
        op.add_column("institution_documents", sa.Column("size_bytes", sa.Integer(), nullable=True))


def downgrade() -> None:
    # Non-destructive downgrade: keep columns to avoid data loss.
    pass
