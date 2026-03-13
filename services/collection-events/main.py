"""
Collection Event Service
Records: bin pickups, driver, vehicle, time, amount, notes
"""
import os
from datetime import datetime
from typing import Optional, List

from bson import ObjectId
from fastapi import FastAPI, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
import jwt
from prometheus_client import Counter, make_asgi_app

app = FastAPI(title="GMS Collection Events Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)

JWT_SECRET = os.getenv("JWT_SECRET", "supersecretkey")
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/gms_collection")
security = HTTPBearer()
client: Optional[AsyncIOMotorClient] = None

event_counter = Counter("collection_events_total", "Total collection events", ["zone"])


async def get_db():
    return client["gms_collection"]


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        return jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")


@app.on_event("startup")
async def startup():
    global client
    client = AsyncIOMotorClient(MONGO_URI)
    db = client["gms_collection"]
    await db.events.create_index("collected_at")
    await db.events.create_index("driver_id")
    await db.events.create_index("bin_id")
    await db.events.create_index("zone")

    # Seed events
    if await db.events.count_documents({}) == 0:
        now = datetime.utcnow()
        events = [
            {
                "bin_id": f"BIN-{i:04d}",
                "driver_id": f"DRV-{1000 + (i % 10) + 1}",
                "vehicle_id": f"KAA-{100 + (i % 15)}A",
                "task_id": f"TASK-{1000 + (i % 30)}",
                "zone": f"ZONE-{(i % 5) + 1}",
                "amount_kg": round(20 + (i % 40), 1),
                "fill_level_before": round(0.5 + (i % 5) * 0.08, 2),
                "collected_at": now,
                "notes": "",
                "photo_url": None,
                "verified": i % 3 == 0,
            }
            for i in range(1, 101)
        ]
        await db.events.insert_many(events)


@app.on_event("shutdown")
async def shutdown():
    client.close()


def serialize(doc: dict) -> dict:
    doc["id"] = str(doc.pop("_id"))
    return doc


class EventCreate(BaseModel):
    bin_id: str
    driver_id: str
    vehicle_id: str
    task_id: Optional[str] = None
    zone: str
    amount_kg: float = Field(..., ge=0)
    fill_level_before: float = Field(..., ge=0, le=1)
    notes: Optional[str] = ""
    photo_url: Optional[str] = None


@app.get("/health")
async def health():
    return {"status": "healthy", "service": "collection-events"}


@app.get("/api/v1/collections")
async def list_events(
    driver_id: Optional[str] = None,
    zone: Optional[str] = None,
    start_date: Optional[str] = None,
    limit: int = Query(default=50, le=500),
    skip: int = 0,
    current_user: dict = Depends(get_current_user),
):
    db = await get_db()
    query = {}
    if driver_id:
        query["driver_id"] = driver_id
    if zone:
        query["zone"] = zone
    if start_date:
        query["collected_at"] = {"$gte": datetime.fromisoformat(start_date)}

    total = await db.events.count_documents(query)
    events = await db.events.find(query).sort("collected_at", -1).skip(skip).limit(limit).to_list(length=limit)
    return {"total": total, "events": [serialize(e) for e in events]}


@app.post("/api/v1/collections", status_code=201)
async def create_event(body: EventCreate, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    doc = body.model_dump()
    doc["collected_at"] = datetime.utcnow()
    doc["recorded_by"] = current_user.get("sub")
    doc["verified"] = False
    result = await db.events.insert_one(doc)
    event_counter.labels(zone=body.zone).inc()
    return {"id": str(result.inserted_id), "message": "Collection event recorded"}


@app.get("/api/v1/collections/{event_id}")
async def get_event(event_id: str, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    e = await db.events.find_one({"_id": ObjectId(event_id)})
    if not e:
        raise HTTPException(status_code=404, detail="Event not found")
    return serialize(e)


@app.get("/api/v1/collections/stats/daily")
async def daily_stats(
    days: int = Query(default=7, le=90),
    current_user: dict = Depends(get_current_user),
):
    db = await get_db()
    pipeline = [
        {"$group": {
            "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$collected_at"}},
            "count": {"$sum": 1},
            "total_kg": {"$sum": "$amount_kg"},
            "zones": {"$addToSet": "$zone"},
        }},
        {"$sort": {"_id": -1}},
        {"$limit": days},
    ]
    stats = await db.events.aggregate(pipeline).to_list(length=days)
    return {"daily_stats": stats}


@app.get("/api/v1/collections/stats/zones")
async def zone_stats(current_user: dict = Depends(get_current_user)):
    db = await get_db()
    pipeline = [
        {"$group": {
            "_id": "$zone",
            "total_collections": {"$sum": 1},
            "total_kg": {"$sum": "$amount_kg"},
            "avg_fill": {"$avg": "$fill_level_before"},
        }},
        {"$sort": {"total_collections": -1}},
    ]
    stats = await db.events.aggregate(pipeline).to_list(length=20)
    return {"zone_stats": stats}
