"""BioVascular Pulse AI — API application factory."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.core.request_context import RequestContextMiddleware

DESCRIPTION = """
REST API for **BioVascular Pulse AI** — contactless physiological signal analysis
based on remote photoplethysmography (rPPG).

**Disclaimer.** BioVascular Pulse AI is a wellness and research-oriented platform.
It is not a medical device, does not provide a diagnosis and does not replace
professional medical assessment.

Authentication: obtain an access token from `POST /api/v1/auth/login` and send it as
`Authorization: Bearer <token>`. Access tokens are short-lived; browsers renew them
with the HttpOnly refresh cookie via `POST /api/v1/auth/refresh`.
"""


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        logging.getLogger("app").info(
            "Starting %s v%s (environment=%s)", settings.app_name, __version__, settings.environment
        )
        yield

    docs_prefix = settings.api_v1_prefix
    app = FastAPI(
        title=f"{settings.app_name} API",
        version=__version__,
        description=DESCRIPTION,
        lifespan=lifespan,
        openapi_url=f"{docs_prefix}/openapi.json" if settings.expose_docs else None,
        docs_url=f"{docs_prefix}/docs" if settings.expose_docs else None,
        redoc_url=f"{docs_prefix}/redoc" if settings.expose_docs else None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "X-BVP-Client", "X-Request-ID"],
        expose_headers=["X-Request-ID", "Retry-After"],
        max_age=600,
    )
    app.add_middleware(RequestContextMiddleware)
    register_exception_handlers(app)
    app.include_router(api_router, prefix=settings.api_v1_prefix)
    return app


app = create_app()
