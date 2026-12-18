import asyncio
from contextlib import asynccontextmanager, suppress
import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes.ai import router as ai_router
from app.api.routes.auth import router as auth_router
from app.api.routes.dashboard import router as dashboard_router
from app.api.routes.health import router as health_router
from app.api.routes.incidents import router as incidents_router
from app.api.routes.monitoring import router as monitoring_router
from app.api.routes.recovery import router as recovery_router
from app.api.routes.servers import router as servers_router
from app.api.routes.ws import router as ws_router
from app.core.config import settings
from app.core.logging import configure_logging
from app.core.security import rate_limiter
from app.db.database import SessionLocal, engine
from app.services.auth_service import bootstrap_admin_user
from app.services.worker_service import monitoring_loop


configure_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Startup
    db = SessionLocal()
    try:
        bootstrap_admin_user(db)
    except Exception:
        logger.warning("Skipping admin bootstrap on startup (database may not be ready yet)")
    finally:
        db.close()

    stop_event = asyncio.Event()
    worker_task: asyncio.Task[None] | None = None
    if settings.monitoring_enabled and settings.app_env != "testing":
        worker_task = asyncio.create_task(monitoring_loop(stop_event))

    try:
        yield
    finally:
        stop_event.set()
        if worker_task is not None:
            worker_task.cancel()
            with suppress(asyncio.CancelledError):
                await worker_task
        engine.dispose()


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.get_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_and_rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    if settings.app_env != "testing" and path.startswith("/api/"):
        client_host = request.client.host if request.client else "unknown"
        is_auth = path in {"/api/auth/login", "/api/auth/register"}
        limit = settings.auth_rate_limit_requests if is_auth else settings.rate_limit_requests
        bucket_key = f"{'auth' if is_auth else 'api'}:{client_host}"
        allowed, retry_after = rate_limiter.is_allowed(
            bucket_key, limit, settings.rate_limit_window_seconds
        )
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please slow down."},
                headers={"Retry-After": str(retry_after)},
            )

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    if settings.app_env == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


@app.get("/")
def root() -> dict[str, str]:
    return {"message": f"{settings.app_name} API is running"}


app.include_router(health_router)
app.include_router(auth_router)
app.include_router(dashboard_router)
app.include_router(servers_router)
app.include_router(monitoring_router)
app.include_router(incidents_router)
app.include_router(recovery_router)
app.include_router(ai_router)
app.include_router(ws_router)
