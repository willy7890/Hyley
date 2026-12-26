# Main Application Entry Point

import logging
import os
import re
import sys
from datetime import datetime
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse

from .core.config import ENVIRONMENT, DEBUG
from .core.exceptions import CourtPlatformException
from .core.security import security_headers_middleware
from .api.v1.router import api_router

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout)
    ],
)

logger = logging.getLogger("courtplatform")

# Create FastAPI app
app = FastAPI(
    title="SIBARY Innovation Court Platform API",
    version="1.0.0",
    description="Centralized backend for Online Law Maker Office - Law Suit Application",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

# Add security headers middleware
app.middleware("http")(security_headers_middleware)

# CORS configuration
# Local development origins are always allowed so the dev servers keep working,
# and the deployed Hyley frontend (Vercel) is allowed via CORS_ORIGINS or the
# origin regex. This stays correct whether the API runs in development or
# production mode.
DEV_ORIGINS = [
    "http://localhost:3000", "http://127.0.0.1:3000",  # Admin web
    "http://localhost:3001", "http://127.0.0.1:3001",  # Legal official web
    "http://localhost:3002", "http://127.0.0.1:3002",  # Client web
    "http://localhost:3003", "http://127.0.0.1:3003",  # User platform (legal + client workspaces)
    "http://localhost:3005", "http://127.0.0.1:3005",  # Consolidated main app
    "http://localhost:5173", "http://127.0.0.1:5173",  # Vite default
]
ENV_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
ALLOWED_ORIGINS = list(dict.fromkeys(
    (DEV_ORIGINS if ENVIRONMENT == "development" else []) + ENV_ORIGINS
    + ["https://hyley.vercel.app"]  # deployed main frontend
))
# Covers Vercel preview deployments too (https://hyley-<preview>.vercel.app).
CORS_ORIGIN_REGEX = os.getenv("CORS_ORIGIN_REGEX", r"https://hyley(-[a-z0-9-]+)?\.vercel\.app")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID"],
)


def _cors_fallback_headers(request: Request) -> dict:
    """CORS headers for responses produced *outside* CORSMiddleware.

    Unhandled ``Exception`` responses are built by Starlette's outermost
    ServerErrorMiddleware, so CORSMiddleware never sees them. Without these
    headers the browser reports a CORS error instead of the real failure.
    """
    origin = request.headers.get("origin")
    if origin and (origin in ALLOWED_ORIGINS or (CORS_ORIGIN_REGEX and re.fullmatch(CORS_ORIGIN_REGEX, origin))):
        return {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
            "Vary": "Origin",
        }
    return {}

# Trusted host middleware
if ENVIRONMENT == "production":
    allowed_hosts = [
        h.strip() for h in os.getenv(
            "ALLOWED_HOSTS", ".courtplatform.com,.api.courtplatform.com,hyley.onrender.com"
        ).split(",") if h.strip()
    ]
    app.add_middleware(
        TrustedHostMiddleware,
        allowed_hosts=allowed_hosts,
    )


# Exception handler for custom exceptions
@app.exception_handler(CourtPlatformException)
async def court_platform_exception_handler(request: Request, exc: CourtPlatformException):
    logger.error(
        f"CourtPlatformException: {exc.code} - {exc.message}",
        extra={"details": exc.details, "path": request.url.path}
    )
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
                "timestamp": datetime.utcnow().isoformat(),
                "path": request.url.path,
            }
        },
    )


# Generic exception handler
@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    logger.error(
        f"Unexpected exception: {str(exc)}",
        extra={"path": request.url.path, "exc": str(exc)},
        exc_info=True,
    )
    return JSONResponse(
        status_code=500,
        headers=_cors_fallback_headers(request),
        content={
            "error": {
                "code": "ERR_0007",
                "message": "Internal server error",
                # Never leak exception details to clients (even with DEBUG on);
                # the full traceback is logged server-side above.
                "details": {},
                "timestamp": datetime.utcnow().isoformat(),
                "path": request.url.path,
            }
        },
    )


# Health check endpoint
@app.get("/health/", include_in_schema=False)
async def health_check():
    """Health check for load balancers and monitoring. Reports actual DB check."""
    from sqlalchemy import text as sa_text
    from .core.database import SessionLocal
    db_status = "ok"
    try:
        db = SessionLocal()
        try:
            db.execute(sa_text("SELECT 1"))
        finally:
            db.close()
    except Exception:
        db_status = "error"
    overall = "healthy" if db_status == "ok" else "degraded"
    return {
        "status": overall,
        "checks": {"database": db_status},
        "timestamp": datetime.utcnow().isoformat(),
        "environment": ENVIRONMENT,
    }


# Include all centralized API v1 endpoints used by web and Android clients.
app.include_router(api_router)


def _run_database_migrations() -> None:
    """Apply Alembic migrations to the configured database.

    Runs before seeding so required tables exist. Uses the application's
    DATABASE_URL (via migrations/env.py) rather than alembic.ini defaults.
    """
    from pathlib import Path

    from alembic import command
    from alembic.config import Config

    backend_dir = Path(__file__).resolve().parents[1]
    alembic_ini = backend_dir / "alembic.ini"
    if not alembic_ini.exists():
        raise RuntimeError(f"Alembic config not found at {alembic_ini}")

    cfg = Config(str(alembic_ini))
    # Ensure script location resolves regardless of process CWD.
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    # env.py overrides sqlalchemy.url from DATABASE_URL when present.
    command.upgrade(cfg, "head")


@app.on_event("startup")
def initialize_database() -> None:
    """Apply migrations, then seed reference data.

    Startup fails loudly on migration/seed errors so broken deployments do not
    appear healthy. Tests manage their own isolated schema and seed data.
    """
    if ENVIRONMENT == "test":
        logger.info("Test environment: skipping startup migrations/seed")
        return

    from .core.database import SessionLocal
    from .core.seed import seed_database, bootstrap_system_admin

    logger.info("Applying database migrations...")
    _run_database_migrations()
    logger.info("Database migrations applied")

    logger.info("Applying database migrations...")
    _run_database_migrations()
    logger.info("Database migrations applied")

    db = SessionLocal()
    try:
        seed_database(db)
        logger.info("Reference data seeded (roles, permissions, plans)")
        bootstrap_system_admin(db)
        logger.info("System administrator bootstrap check completed")
    except Exception:
        logger.exception("Reference data seeding/bootstrap failed")
        db.rollback()
        raise
    finally:
        db.close()

logger.info(f"Application initialized in {ENVIRONMENT} mode")