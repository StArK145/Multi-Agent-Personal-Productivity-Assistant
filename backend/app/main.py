from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.agents.graph import close_graph, init_graph
from app.api.alerts import router as alerts_router
from app.api.chat import router as chat_router
from app.api.tasks import router as tasks_router
from app.auth.routes import router as auth_router
from app.config import get_settings
from app.db.database import init_db
from app.integrations.google_oauth import router as google_oauth_router
from app.scheduler.deadline_jobs import start_scheduler, stop_scheduler

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize DB, LangGraph PostgresSaver, and APScheduler on startup."""
    await init_db()
    await init_graph()
    start_scheduler()
    try:
        yield
    finally:
        stop_scheduler()
        await close_graph()


app = FastAPI(
    title="Multi-Agent Personal Productivity Assistant",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(tasks_router)
app.include_router(google_oauth_router)
app.include_router(chat_router)
app.include_router(alerts_router)


@app.get("/health", tags=["health"])
async def health_check() -> dict[str, str]:
    """Basic health check endpoint."""
    return {"status": "ok"}
