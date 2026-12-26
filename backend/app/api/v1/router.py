"""Versioned API router — all five applications use this single surface."""

from fastapi import APIRouter

from . import auth, institutions, cases, finance, collaboration, admin, signatures, meetings

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(institutions.router)
api_router.include_router(institutions.verification_router)
api_router.include_router(cases.router)
api_router.include_router(cases.clients_router)
api_router.include_router(cases.public_cases_router)
api_router.include_router(finance.router)
api_router.include_router(finance.subscriptions_router)
api_router.include_router(collaboration.router)
api_router.include_router(meetings.router)
api_router.include_router(admin.router)
api_router.include_router(admin.support_router)
api_router.include_router(admin.search_router)
api_router.include_router(signatures.router)
