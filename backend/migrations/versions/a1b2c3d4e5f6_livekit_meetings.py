"""LiveKit meetings: room_name, status, host_id, updated_at on meetings.

Revision ID: a1b2c3d4e5f6
Revises: j6e7f8g9h0i1
Create Date: 2026-12-25
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "j6e7f8g9h0i1"
branch_labels = None
depends_on = None


def _has_column(insp, table: str, column: str) -> bool:
    return column in {c["name"] for c in insp.get_columns(table)}


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if "meetings" not in insp.get_table_names():
        return

    if not _has_column(insp, "meetings", "room_name"):
        op.add_column("meetings", sa.Column("room_name", sa.String(length=120), nullable=True))
    if not _has_column(insp, "meetings", "status"):
        op.add_column("meetings", sa.Column("status", sa.String(length=20), nullable=False, server_default="scheduled"))
    if not _has_column(insp, "meetings", "host_id"):
        op.add_column("meetings", sa.Column("host_id", sa.UUID(), sa.ForeignKey("users.id"), nullable=True))
    if not _has_column(insp, "meetings", "updated_at"):
        op.add_column("meetings", sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True))

    # Backfill legacy rows: opaque room name derived from the meeting's own id
    # (unique, contains no title/case data), host from creator, updated_at.
    # (Done in Python so the migration is portable across PostgreSQL/SQLite.)
    rows = bind.execute(sa.text("SELECT id FROM meetings WHERE room_name IS NULL")).fetchall()
    for (meeting_id,) in rows:
        room_name = "hyley-legacy-" + str(meeting_id).replace("-", "")
        bind.execute(
            sa.text("UPDATE meetings SET room_name = :room WHERE id = :id"),
            {"room": room_name, "id": meeting_id},
        )
    op.execute("UPDATE meetings SET host_id = created_by WHERE host_id IS NULL AND created_by IS NOT NULL")
    op.execute("UPDATE meetings SET updated_at = created_at WHERE updated_at IS NULL")
    op.execute("UPDATE meetings SET status = 'scheduled' WHERE status IS NULL OR status = ''")

    indexes = {idx["name"] for idx in insp.get_indexes("meetings")}
    # Unique index (portable across PostgreSQL/SQLite; SQLite cannot ADD CONSTRAINT).
    if "uq_meetings_room_name" not in indexes and "ix_meetings_room_name" not in indexes:
        op.create_index("uq_meetings_room_name", "meetings", ["room_name"], unique=True)
    if "ix_meetings_status" not in indexes:
        op.create_index("ix_meetings_status", "meetings", ["status"])
    if "ix_meetings_host_id" not in indexes:
        op.create_index("ix_meetings_host_id", "meetings", ["host_id"])


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    if "meetings" not in insp.get_table_names():
        return
    indexes = {idx["name"] for idx in insp.get_indexes("meetings")}
    for name in ("ix_meetings_host_id", "ix_meetings_status", "ix_meetings_room_name", "uq_meetings_room_name"):
        if name in indexes:
            op.drop_index(name, table_name="meetings")
    for column in ("updated_at", "host_id", "status", "room_name"):
        if _has_column(insp, "meetings", column):
            op.drop_column("meetings", column)
