from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as waylo_router
from app.core.config import settings

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Waylo — Less planning. More travelling. Phase 1 Modular Monolith API.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(waylo_router)


@app.get("/")
def root() -> dict[str, str]:
    return {
        "name": "Waylo",
        "tagline": "Less planning. More travelling.",
        "docs": "/docs",
    }
