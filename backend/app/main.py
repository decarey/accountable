"""App and router wiring. The only place domain errors become HTTP responses (A17)."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.config import allowed_hosts
from app.db.bootstrap import ensure_database
from app.errors import Duplicate, Invalid, NotFound
from app.routers import (
    activities,
    contacts,
    dashboard,
    deals,
    health,
    organizations,
    pipeline,
    search,
    settings,
)


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Migrate on every start, and load the sample data into a brand-new database (AMB-33)."""
    ensure_database()
    yield


api = APIRouter(prefix="/api")
api.include_router(health.router)
api.include_router(organizations.router)
api.include_router(contacts.router)
api.include_router(deals.router)
api.include_router(activities.router)
api.include_router(pipeline.router)
api.include_router(dashboard.router)
api.include_router(search.router)
api.include_router(settings.router)


def _operation_id(route: APIRoute) -> str:
    """Name each operation after its function, so the generated frontend types read well."""
    return route.name


app = FastAPI(
    title="Accountable",
    generate_unique_id_function=_operation_id,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)
app.include_router(api)
# Only this computer's own names may reach the API. Without this, a web page on another site could
# point its own domain at 127.0.0.1 and read the data (DNS rebinding). Browsers send the host they
# were given, so the check turns those requests away.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts())


def error_response(
    status: int, code: str, message: str, fields: dict[str, str] | None = None, **extra: Any
) -> JSONResponse:
    """The one error shape: { "error": { "code", "message", "fields", ... } } (A17)."""
    body = {"code": code, "message": message, "fields": fields or {}, **extra}
    return JSONResponse(status_code=status, content={"error": body})


def register_error_handlers(target: FastAPI) -> None:
    """Turn domain errors, and FastAPI's own, into the one error shape (A17)."""

    @target.exception_handler(NotFound)
    async def handle_not_found(_request: Request, error: NotFound) -> JSONResponse:
        return error_response(404, "not_found", str(error))

    @target.exception_handler(Duplicate)
    async def handle_duplicate(_request: Request, error: Duplicate) -> JSONResponse:
        return error_response(409, "duplicate", str(error), existing_id=error.existing_id)

    @target.exception_handler(Invalid)
    async def handle_invalid(_request: Request, error: Invalid) -> JSONResponse:
        return error_response(422, "validation_error", str(error), error.fields)

    @target.exception_handler(RequestValidationError)
    async def handle_request_validation(
        _request: Request, error: RequestValidationError
    ) -> JSONResponse:
        """A request FastAPI itself rejects gets the same shape, with a message per field."""
        problems = error.errors()
        if any(item["loc"][:1] == ("path",) for item in problems):
            # An id in the address that cannot be a record (0, negative, or past the largest id).
            return error_response(404, "not_found", "We can't find that.")
        fields: dict[str, str] = {}
        for item in problems:
            location = [str(part) for part in item["loc"] if part not in ("body", "query", "path")]
            message = (
                "That number is too large."
                if item["type"] in ("less_than_equal", "less_than")
                else str(item["msg"])
            )
            fields.setdefault(".".join(location) or "request", message)
        return error_response(422, "validation_error", "Please fix the marked fields.", fields)

    @target.exception_handler(StarletteHTTPException)
    async def handle_http_error(_request: Request, error: StarletteHTTPException) -> JSONResponse:
        if error.status_code == 404:
            return error_response(404, "not_found", "We can't find that.")
        return error_response(error.status_code, "http_error", str(error.detail))


register_error_handlers(app)
