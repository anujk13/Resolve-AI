from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import auth, chat, dashboard, knowledge, tickets
from app.core.config import get_settings
from app.database.seed import seed_database
from app.database.session import SessionLocal, init_db
from app.services.rag_service import rag_service

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    logger.info("Starting %s backend (env=%s)", settings.app_name, settings.app_env)
    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
    except Exception as exc:
        logger.exception("Error during database/RAG seeding: %s", exc)
    finally:
        db.close()
    yield
    logger.info("Shutting down %s backend", settings.app_name)


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=f"{settings.app_name} API",
        description="Intelligent Customer Support Automation Platform powered by FastAPI, LangGraph, ChromaDB, and Gemini API.",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_origin_regex=r"https://.*\.vercel\.app",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_request: Request, exc: Exception):
        logger.exception("Unhandled error: %s", exc)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected server error occurred."},
        )

    app.include_router(auth.router, prefix="/api")
    app.include_router(tickets.router, prefix="/api")
    app.include_router(dashboard.router, prefix="/api")
    app.include_router(knowledge.router, prefix="/api")
    app.include_router(chat.router, prefix="/api")

    @app.get("/api/health", tags=["System"])
    def health_check():
        return {
            "status": "ok",
            "app": settings.app_name,
            "gemini_configured": settings.has_gemini_key,
            "embedding_backend": rag_service.embedding_backend,
            "llm_mode": f"Gemini ({settings.gemini_model})" if settings.has_gemini_key else "Deterministic Fallback",
        }

    return app


app = create_app()
