import os
import sys
import logging
from pathlib import Path

# Add the backend directory to the path so `app.*` imports resolve when Alembic
# is executed from the backend/ working directory (the Render deployment CWD).
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Configure basic logging
logging.basicConfig(level=logging.INFO)

from sqlalchemy import engine_from_config
from sqlalchemy import pool

from alembic import context

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Interpret the config file for Python logging.
# this line sets up loggers basically.
# Only configure if we have a config file name
if config.config_file_name is not None:
    try:
        from logging.config import fileConfig

        fileConfig(config.config_file_name)
    except Exception:
        # If fileConfig fails, keep basic logging.
        pass


def _normalize_database_url(url: str) -> str:
    """Normalize Render/Heroku-style postgres URLs for SQLAlchemy + psycopg2."""
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://"):]
    return url


# Prefer the runtime DATABASE_URL so deployed environments (e.g. Render) migrate
# the actual application database, not the local default from alembic.ini.
database_url = os.getenv("DATABASE_URL")
if database_url:
    config.set_main_option("sqlalchemy.url", _normalize_database_url(database_url))

# add your model's MetaData object here for 'autogenerate' support.
# Import the model package so every table is registered on Base.metadata.
from app.core.database import Base  # noqa: E402
import app.models  # noqa: F401,E402  (registers all models)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well.  By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.

    """
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
