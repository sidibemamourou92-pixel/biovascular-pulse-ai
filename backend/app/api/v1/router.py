from fastapi import APIRouter

from app.api.v1 import (
    admin,
    analysis,
    auth,
    billing,
    measurements,
    misc,
    org_api,
    organizations,
    participants,
    reports,
    users,
)

api_router = APIRouter()
api_router.include_router(misc.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(measurements.router)
api_router.include_router(analysis.router)
api_router.include_router(participants.router)
api_router.include_router(participants.consent_router)
api_router.include_router(organizations.router)
api_router.include_router(organizations.join_router)
api_router.include_router(org_api.router)
api_router.include_router(billing.router)
api_router.include_router(reports.router)
api_router.include_router(admin.router)
