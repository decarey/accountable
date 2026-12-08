"""App and router wiring. The only place domain errors become HTTP responses."""

from fastapi import APIRouter, FastAPI

from app.routers import health

api = APIRouter(prefix="/api")
api.include_router(health.router)

app = FastAPI(title="Accountable", docs_url="/api/docs", openapi_url="/api/openapi.json")
app.include_router(api)
