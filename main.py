import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import Models
import routes
from database import engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create any missing tables on startup (safe & idempotent). On a fresh cloud
    # database this provisions the full schema — no manual migration/shell needed.
    Models.Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="CarMa API",
    description="Vehicle Inspection Report Marketplace",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(routes.router)

# ── Serve the React SPA in production ────────────────────────────────────────
# When the frontend has been built (npm run build → frontend/dist/), mount it
# under "/" so a single Render Web Service serves both the API and the UI.
# In local dev the Vite server (port 5173) runs separately and this is skipped.
_dist = os.path.join(os.path.dirname(__file__), "frontend", "dist")
if os.path.isdir(_dist):
    app.mount("/", StaticFiles(directory=_dist, html=True), name="spa")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
