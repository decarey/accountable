"""App and router wiring. The only place domain errors become HTTP responses (A17)."""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import APIRouter, Depends, FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.routing import APIRoute
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.types import Receive, Scope, Send

from app.config import (
    allowed_hosts,
    auth_mode,
    check_settings,
    docs_enabled,
    frontend_dist,
    supabase_url,
)
from app.db.bootstrap import ensure_database
from app.db.engine import get_engine
from app.deps import get_context
from app.errors import Duplicate, Invalid, NotFound, SignInUnavailable, Unauthorized
from app.routers import (
    activities,
    auth,
    contacts,
    dashboard,
    deals,
    health,
    organizations,
    pipeline,
    search,
    settings,
)
from app.services import users


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
    """Refuse to start without the settings (RUN4), migrate on every start, load the sample data
    into a brand-new database (AMB-33), and make sure a local one has the teammates (AU6)."""
    check_settings()
    ensure_database()
    if auth_mode() == "local":
        with get_engine().begin() as connection:
            users.ensure_local_teammates(connection)
    yield


# Every route on `signed_in` needs a session token (A17, AU7), so none can be left open by mistake.
signed_in = APIRouter(dependencies=[Depends(get_context)])
signed_in.include_router(auth.router)
signed_in.include_router(organizations.router)
signed_in.include_router(contacts.router)
signed_in.include_router(deals.router)
signed_in.include_router(activities.router)
signed_in.include_router(pipeline.router)
signed_in.include_router(dashboard.router)
signed_in.include_router(search.router)
signed_in.include_router(settings.router)

api = APIRouter(prefix="/api")
api.include_router(health.router)
api.include_router(auth.open_router)
api.include_router(signed_in)


def _operation_id(route: APIRoute) -> str:
    """Name each operation after its function, so the generated frontend types read well."""
    return route.name


app = FastAPI(
    title="Accountable",
    generate_unique_id_function=_operation_id,
    docs_url="/api/docs" if docs_enabled() else None,
    redoc_url=None,
    # The schema is served only with the docs page, which needs it. Signed out, it would list every
    # route. `npm run types` reads `app.openapi()` directly, so it needs no route (A17).
    openapi_url="/api/openapi.json" if docs_enabled() else None,
    lifespan=lifespan,
)
app.include_router(api)


class HostCheck(TrustedHostMiddleware):
    """Only this computer's own names and the service's own address may reach the app. Without
    this, a web page on another site could point its own domain at 127.0.0.1 and read the data
    (DNS rebinding). Browsers send the host they were given, so the check turns those requests
    away. The health check is exempt: Render calls it under an internal name, and it reveals
    nothing."""

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http" and scope["path"] == "/api/health":
            await self.app(scope, receive, send)
            return
        await super().__call__(scope, receive, send)


app.add_middleware(HostCheck, allowed_hosts=allowed_hosts())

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


def page_policy() -> str:
    """The pages may load only the app's own scripts, styles, fonts and images, and talk only to
    the app and the Supabase address (A17). The charts set inline styles, hence 'unsafe-inline'
    for styles only."""
    connect = " ".join(source for source in ("'self'", supabase_url()) if source)
    return (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        f"img-src 'self' data:; font-src 'self'; connect-src {connect}; "
        "frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"
    )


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

    @target.exception_handler(Unauthorized)
    async def handle_unauthorized(_request: Request, error: Unauthorized) -> JSONResponse:
        return error_response(401, "unauthorized", str(error))

    @target.exception_handler(SignInUnavailable)
    async def handle_sign_in_unavailable(
        _request: Request, error: SignInUnavailable
    ) -> JSONResponse:
        return error_response(503, "sign_in_unavailable", str(error))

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
    async def handle_http_error(request: Request, error: StarletteHTTPException) -> Response:
        if error.status_code == 404:
            return built_frontend(request) or error_response(
                404, "not_found", "We can't find that."
            )
        return error_response(error.status_code, "http_error", str(error.detail))


# Built files carry a content hash in their name, so they never change and may be kept (A17).
_HASHED_ASSET_CACHE = "public, max-age=31536000, immutable"


def built_frontend(request: Request) -> Response | None:
    """RUN1: the built frontend, for any GET outside /api when it has been built. A file that
    exists is served as itself, and every other path gets the page, whose router shows the screen
    or the not-found page."""
    dist = frontend_dist()
    path = request.url.path
    index = dist / "index.html"
    if request.method not in ("GET", "HEAD") or path.startswith("/api") or not index.is_file():
        return None
    wanted = (dist / path.lstrip("/")).resolve()
    if wanted.is_file() and wanted.is_relative_to(dist.resolve()) and wanted != index.resolve():
        response = FileResponse(wanted)
        if path.startswith("/assets/"):
            response.headers["Cache-Control"] = _HASHED_ASSET_CACHE
        response.headers["Content-Security-Policy"] = page_policy()
        return response
    response = FileResponse(index, media_type="text/html")
    response.headers["Content-Security-Policy"] = page_policy()
    return response


register_error_handlers(app)
