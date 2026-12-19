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


def _constraint_exists(bind, table: str, name: str) -> bool:
    """True when a constraint with this name already exists on the table."""
    if bind.dialect.name == "postgresql":
        row = bind.execute(
            sa.text(
                "SELECT 1 FROM pg_constraint WHERE conname = :name "
                "AND conrelid = to_regclass(:tbl)"
            ),
            {"name": name, "tbl": table},
        ).first()
        return row is not None
    # Generic fallback (SQLite and others): inspect instead of querying pg_catalog.
    insp = sa.inspect(bind)
    return name in {c.get("name") for c in insp.get_unique_constraints(table)}


def _drop_unique_if_exists(bind, table: str, name: str) -> None:
    """Drop a unique constraint only when it exists.

    Dropping a missing constraint aborts the whole Postgres transaction, so the
    existence check must happen first rather than relying on a swallowed error.
    """
    if _constraint_exists(bind, table, name):
        op.drop_constraint(name, table, type_="unique")


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)

    # InstitutionSubscription: allow historical rows (SRS 10.1). Add is_current.
    if "institution_subscriptions" in insp.get_table_names():
        if not _has_column(insp, "institution_subscriptions", "is_current"):
            op.add_column("institution_subscriptions", sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.text("true")))
        # Drop old unique constraint on institution_id if present (name varies).
        for name in ["uq_institution_subscriptions_institution_id", "institution_subscriptions_institution_id_key"]:
            _drop_unique_if_exists(bind, "institution_subscriptions", name)

    # Case: CRN/case_number must be unique within institution (SRS 10.3), not globally.
    if "cases" in insp.get_table_names():
        uqs = {c.get("name") for c in insp.get_unique_constraints("cases")}
        if "uq_case_institution_case_number" not in uqs:
            # Drop the old global unique on case_number (if any) before adding
            # the institution-scoped composite constraint.
            for c in insp.get_unique_constraints("cases"):
                cols = c.get("column_names") or []
                if cols == ["case_number"] and c.get("name"):
                    _drop_unique_if_exists(bind, "cases", c["name"])
            if not _constraint_exists(bind, "cases", "uq_case_institution_case_number"):
                op.create_unique_constraint("uq_case_institution_case_number", "cases", ["institution_id", "case_number"])


def downgrade() -> None:
    pass
