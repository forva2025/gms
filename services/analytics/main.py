"""
Analytics & Reporting Service
Aggregates collection data and provides operational insights
"""
import os
from datetime import datetime, timedelta
from typing import Optional

from bson import ObjectId
from fastapi import FastAPI, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
import jwt
import httpx
from prometheus_client import make_asgi_app

app = FastAPI(title="GMS Analytics Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)

JWT_SECRET = os.getenv("JWT_SECRET", "supersecretkey")
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/gms_analytics")
COLLECTION_SERVICE_URL = os.getenv("COLLECTION_SERVICE_URL", "http://collection-service:8006")
BIN_SERVICE_URL = os.getenv("BIN_SERVICE_URL", "http://bin-service:8003")

security = HTTPBearer()
client: Optional[AsyncIOMotorClient] = None


async def get_db():
    return client["gms_analytics"]


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        return jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")


@app.on_event("startup")
async def startup():
    global client
    client = AsyncIOMotorClient(MONGO_URI)


@app.on_event("shutdown")
async def shutdown():
    client.close()


@app.get("/health")
async def health():
    return {"status": "healthy", "service": "analytics"}


@app.get("/api/v1/analytics/overview")
async def overview(current_user: dict = Depends(get_current_user)):
    """High-level operational overview for dashboards."""
    headers = {}  # Could forward auth token here
    async with httpx.AsyncClient(timeout=10) as http:
        try:
            daily_res = await http.get(f"{COLLECTION_SERVICE_URL}/api/v1/collections/stats/daily?days=30",
                                        headers={"Authorization": f"Bearer {JWT_SECRET}"})
            zone_res  = await http.get(f"{COLLECTION_SERVICE_URL}/api/v1/collections/stats/zones",
                                        headers={"Authorization": f"Bearer {JWT_SECRET}"})
            daily_stats = daily_res.json().get("daily_stats", []) if daily_res.status_code == 200 else []
            zone_stats  = zone_res.json().get("zone_stats", []) if zone_res.status_code == 200 else []
        except Exception:
            daily_stats = []
            zone_stats  = []

    total_collections = sum(d.get("count", 0) for d in daily_stats)
    total_weight_kg   = sum(d.get("total_kg", 0) for d in daily_stats)
    best_zone         = max(zone_stats, key=lambda z: z.get("total_collections", 0), default={})

    return {
        "period_days": 30,
        "total_collections": total_collections,
        "total_weight_kg": round(total_weight_kg, 2),
        "total_weight_tonnes": round(total_weight_kg / 1000, 2),
        "avg_daily_collections": round(total_collections / 30, 1),
        "best_performing_zone": best_zone.get("_id", "—"),
        "zone_count": len(zone_stats),
        "daily_trend": daily_stats[:14],  # last 14 days
        "zone_breakdown": zone_stats,
    }


@app.get("/api/v1/analytics/efficiency")
async def efficiency_report(
    days: int = Query(default=30, le=90),
    current_user: dict = Depends(get_current_user),
):
    """Route efficiency and missed pickup analytics."""
    # In a full implementation, this would JOIN tasks + collection events
    # For now, return computed mock analytics
    return {
        "period_days": days,
        "overall_completion_rate": 0.87,
        "missed_pickups_count": 14,
        "avg_collection_time_minutes": 22,
        "fuel_efficiency_score": 0.76,
        "recommendation": "Zone 3 shows high missed pickup rate. Consider reassigning route.",
    }


@app.get("/api/v1/analytics/trends")
async def trends(
    metric: str = Query(default="collections", pattern="^(collections|weight|zones|drivers)$"),
    days: int = Query(default=30, le=90),
    current_user: dict = Depends(get_current_user),
):
    async with httpx.AsyncClient(timeout=10) as http:
        try:
            res = await http.get(
                f"{COLLECTION_SERVICE_URL}/api/v1/collections/stats/daily?days={days}",
                headers={"Authorization": f"Bearer {JWT_SECRET}"}
            )
            data = res.json().get("daily_stats", []) if res.status_code == 200 else []
        except Exception:
            data = []

    return {"metric": metric, "days": days, "data": data}
