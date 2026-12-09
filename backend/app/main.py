"""App and router wiring. The only place domain errors become HTTP responses (A17)."""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import APIRouter, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.config import allowed_hosts, docs_enabled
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
async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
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
    docs_url="/api/docs" if docs_enabled() else None,
    redoc_url=None,
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)
app.include_router(api)
# Only this computer's own names may reach the API. Without this, a web page on another site could
# point its own domain at 127.0.0.1 and read the data (DNS rebinding). Browsers send the host they
# were given, so the check turns those requests away.
app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts())

# Sent on every response (AMB-90). The API answers JSON only, so it can forbid everything else, and
# nothing may put it in a frame or have it sniffed as a script. Nothing here is worth keeping in a
# shared cache, so it is not stored.
_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
}
_API_POLICY = "default-src 'none'; frame-ancestors 'none'"


def with_security_headers(response: Response, path: str) -> Response:
    """Add the headers above. Also used by the handler for an unexpected error, which Starlette
    answers outside the middleware below (AMB-93)."""
    for name, value in _HEADERS.items():
        response.headers.setdefault(name, value)
    if not path.startswith("/api/docs"):  # the docs page needs its own scripts
        response.headers.setdefault("Content-Security-Policy", _API_POLICY)
    return response


# Nothing a person types is over a few kilobytes (notes are 5,000 characters at most). A body
# declared larger than this is refused before it is read (AMB-94). A body sent in pieces, with no
# declared length, is not covered.
MAX_BODY_BYTES = 1_000_000


@app.middleware("http")
async def add_security_headers(request: Request, call_next):  # pyright: ignore[reportUnusedFunction]
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > MAX_BODY_BYTES:
        return with_security_headers(
            error_response(413, "too_large", "That request is too large."), request.url.path
        )
    return with_security_headers(await call_next(request), request.url.path)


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

    @target.exception_handler(Exception)
    async def handle_unexpected(request: Request, error: Exception) -> JSONResponse:
        """Anything nothing else caught: the one error shape, no detail, and the same headers. The
        error is still raised after this, so the server logs it (AMB-93)."""
        response = error_response(
            500, "server_error", "Something went wrong on our side. Try again in a moment."
        )
        with_security_headers(response, request.url.path)
        return response

    @target.exception_handler(StarletteHTTPException)
    async def handle_http_error(_request: Request, error: StarletteHTTPException) -> JSONResponse:
        if error.status_code == 404:
            return error_response(404, "not_found", "We can't find that.")
        return error_response(error.status_code, "http_error", str(error.detail))


register_error_handlers(app)
