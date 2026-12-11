from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.auth_router import router as auth_router
from app.core.config import settings
from app.core.permissions import require_qualite
from app.core.notifications_router import router as notifications_router
from app.core.roles_router import router as roles_router
from app.core.scheduler import start_scheduler
from app.core.status_engine import router as history_router
from app.evenements.router import router as evenements_router

from app.documentaire.router import router as documentaire_router
from app.audits.router import router as audits_router
from fastapi.staticfiles import StaticFiles

from app.core.uploads_router import router as uploads_router

app = FastAPI(title="QUALITE-UM6PH — Plateforme Qualité UM6P Hospitals")
import os
os.makedirs("uploaded_files", exist_ok=True)
app.mount("/uploaded_files", StaticFiles(directory="uploaded_files"), name="uploaded_files")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router, prefix="/auth", tags=["auth"])
app.include_router(roles_router, prefix="/admin", tags=["admin"])
app.include_router(history_router, prefix="/history", tags=["history"])
app.include_router(notifications_router, prefix="/notifications", tags=["notifications"])
app.include_router(documentaire_router, prefix="/documents", tags=["documentaire"])
app.include_router(evenements_router, prefix="/events", tags=["evenements"])
app.include_router(uploads_router, tags=["uploads"])
# Audits & inspections : réservé au service Qualité
app.include_router(
    audits_router, prefix="/audits", tags=["audits"], dependencies=[Depends(require_qualite)]
)


@app.on_event("startup")
def on_startup():
    start_scheduler()


@app.get("/health")
def health():
    return {"status": "ok"}
