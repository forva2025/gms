"""
Bin Management Service
Handles: bin CRUD, geospatial queries, fill levels, maintenance
"""
import os
from datetime import datetime
from typing import Optional, List

from bson import ObjectId
from fastapi import FastAPI, HTTPException, Depends, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
import jwt
from prometheus_client import Counter, Histogram, make_asgi_app

# ── App setup ────────────────────────────────────────────────────────────────
app = FastAPI(title="GMS Bin Management Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)

JWT_SECRET = os.getenv("JWT_SECRET", "supersecretkey")
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/gms_bins")
security = HTTPBearer()
client: Optional[AsyncIOMotorClient] = None

bin_ops = Counter("bin_operations_total", "Bin operations", ["operation"])


# ── DB ────────────────────────────────────────────────────────────────────────
async def get_db():
    return client["gms_bins"]


@app.on_event("startup")
async def startup():
    global client
    client = AsyncIOMotorClient(MONGO_URI)
    db = client["gms_bins"]
    await db.bins.create_index([("location", "2dsphere")])
    await db.bins.create_index("code", unique=True)
    await db.bins.create_index("status")
    # Seed sample bins if empty
    count = await db.bins.count_documents({})
    if count == 0:
        sample_bins = [
            {"code": f"BIN-{i:04d}", "location": {"type": "Point",
             "coordinates": [32.58 + i * 0.003, 0.31 + i * 0.002]},
             "type": "public", "capacity_liters": 120, "status": "active",
             "last_fill_level": round(0.3 + (i % 5) * 0.12, 2),
             "zone": f"ZONE-{(i % 5) + 1}", "installed_at": datetime.utcnow(),
             "last_collected": None, "maintenance_notes": []}
            for i in range(1, 51)
        ]
        await db.bins.insert_many(sample_bins)


@app.on_event("shutdown")
async def shutdown():
    client.close()


# ── Auth ──────────────────────────────────────────────────────────────────────
def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        return jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")


# ── Models ────────────────────────────────────────────────────────────────────
class GeoPoint(BaseModel):
    type: str = "Point"
    coordinates: List[float]  # [longitude, latitude]


class BinCreate(BaseModel):
    code: str = Field(..., pattern=r"^BIN-\d{4}$")
    location: GeoPoint
    type: str = Field(default="public", pattern="^(public|private|commercial|recycling)$")
    capacity_liters: int = Field(default=120, ge=10, le=5000)
    zone: Optional[str] = None
    notes: Optional[str] = None


class BinUpdate(BaseModel):
    status: Optional[str] = Field(None, pattern="^(active|inactive|maintenance|full)$")
    last_fill_level: Optional[float] = Field(None, ge=0, le=1)
    capacity_liters: Optional[int] = None
    zone: Optional[str] = None
    notes: Optional[str] = None


def serialize_bin(b: dict) -> dict:
    b["id"] = str(b.pop("_id"))
    return b


# ── Endpoints ─────────────────────────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "healthy", "service": "bin-management"}


@app.get("/api/v1/bins")
async def list_bins(
    status: Optional[str] = None,
    zone: Optional[str] = None,
    min_fill: Optional[float] = None,
    limit: int = Query(default=100, le=500),
    skip: int = 0,
    current_user: dict = Depends(get_current_user),
):
    db = await get_db()
    query = {}
    if status:
        query["status"] = status
    if zone:
        query["zone"] = zone
    if min_fill is not None:
        query["last_fill_level"] = {"$gte": min_fill}

    total = await db.bins.count_documents(query)
    cursor = db.bins.find(query).skip(skip).limit(limit)
    bins = [serialize_bin(b) async for b in cursor]
    bin_ops.labels(operation="list").inc()
    return {"total": total, "bins": bins, "skip": skip, "limit": limit}


@app.post("/api/v1/bins", status_code=201)
async def create_bin(body: BinCreate, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") not in ("admin", "operations_manager"):
        raise HTTPException(status_code=403, detail="Insufficient permissions")

    db = await get_db()
    existing = await db.bins.find_one({"code": body.code})
    if existing:
        raise HTTPException(status_code=409, detail="Bin code already exists")

    doc = body.model_dump()
    doc["status"] = "active"
    doc["last_fill_level"] = 0.0
    doc["installed_at"] = datetime.utcnow()
    doc["last_collected"] = None
    doc["maintenance_notes"] = []

    result = await db.bins.insert_one(doc)
    bin_ops.labels(operation="create").inc()
    return {"id": str(result.inserted_id), "message": "Bin created successfully"}


@app.get("/api/v1/bins/{bin_id}")
async def get_bin(bin_id: str, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    try:
        b = await db.bins.find_one({"_id": ObjectId(bin_id)})
    except Exception:
        b = await db.bins.find_one({"code": bin_id})

    if not b:
        raise HTTPException(status_code=404, detail="Bin not found")
    return serialize_bin(b)


@app.patch("/api/v1/bins/{bin_id}")
async def update_bin(bin_id: str, body: BinUpdate, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    update_data = {k: v for k, v in body.model_dump().items() if v is not None}
    if not update_data:
        raise HTTPException(status_code=400, detail="No fields to update")

    update_data["updated_at"] = datetime.utcnow()
    result = await db.bins.update_one({"_id": ObjectId(bin_id)}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Bin not found")

    bin_ops.labels(operation="update").inc()
    return {"message": "Bin updated successfully"}


@app.delete("/api/v1/bins/{bin_id}", status_code=204)
async def delete_bin(bin_id: str, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    db = await get_db()
    result = await db.bins.delete_one({"_id": ObjectId(bin_id)})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Bin not found")


@app.get("/api/v1/bins/nearby/search")
async def find_nearby_bins(
    lng: float = Query(..., description="Longitude"),
    lat: float = Query(..., description="Latitude"),
    radius_meters: int = Query(default=1000, le=10000),
    current_user: dict = Depends(get_current_user),
):
    db = await get_db()
    bins = await db.bins.find({
        "location": {
            "$near": {
                "$geometry": {"type": "Point", "coordinates": [lng, lat]},
                "$maxDistance": radius_meters,
            }
        }
    }).to_list(length=50)
    return {"bins": [serialize_bin(b) for b in bins]}


@app.get("/api/v1/bins/stats/summary")
async def bin_stats(current_user: dict = Depends(get_current_user)):
    db = await get_db()
    pipeline = [
        {"$group": {
            "_id": "$status",
            "count": {"$sum": 1},
            "avg_fill": {"$avg": "$last_fill_level"},
        }}
    ]
    stats = await db.bins.aggregate(pipeline).to_list(length=20)
    total = await db.bins.count_documents({})
    full_bins = await db.bins.count_documents({"last_fill_level": {"$gte": 0.8}})
    return {
        "total": total,
        "full_bins": full_bins,
        "by_status": stats,
    }
