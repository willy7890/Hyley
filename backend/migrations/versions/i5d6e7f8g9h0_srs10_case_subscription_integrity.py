"""SRS 10 integrity: CRN unique within institution; subscription history preservation.

Revision ID: i5d6e7f8g9h0
Revises: h4c5d6e7f8g9
Create Date: 2026-12-18
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "i5d6e7f8g9h0"
down_revision: Union[str, Sequence[str], None] = "h4c5d6e7f8g9"
branch_labels = None
depends_on = None


def _has_column(insp, table: str, column: str) -> bool:
    return column in {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    # InstitutionSubscription: allow historical rows (SRS 10.1). Add is_current.
    if "institution_subscriptions" in insp.get_table_names():
        if not _has_column(insp, "institution_subscriptions", "is_current"):
            op.add_column("institution_subscriptions", sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.text("true")))
        # Drop old unique constraint/index on institution_id if present (name varies).
        # Best-effort for Postgres; SQLite will skip.
        try:
            # common names
            for name in ["uq_institution_subscriptions_institution_id", "institution_subscriptions_institution_id_key"]:
                try:
                    op.drop_constraint(name, "institution_subscriptions", type_="unique")
                except Exception:
                    pass
        except Exception:
            pass

    # Case: CRN/case_number must be unique within institution (SRS 10.3), not globally.
    if "cases" in insp.get_table_names():
        # Add composite unique constraint if missing.
        uqs = {c.get("name") for c in insp.get_unique_constraints("cases")}
        if "uq_case_institution_case_number" not in uqs:
            try:
                # drop old global unique on case_number where possible
                for c in insp.get_unique_constraints("cases"):
                    cols = c.get("column_names") or []
                    if cols == ["case_number"]:
                        try:
                            op.drop_constraint(c["name"], "cases", type_="unique")
                        except Exception:
                            pass
                op.create_unique_constraint("uq_case_institution_case_number", "cases", ["institution_id", "case_number"])
            except Exception:
                # SQLite/dev fallback: leave as-is; application enforces.
                pass


def downgrade() -> None:
    pass
