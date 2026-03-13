"""
Fleet and Driver Service
Manages: garbage trucks, drivers, shifts, availability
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

app = FastAPI(title="GMS Fleet & Driver Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)

JWT_SECRET = os.getenv("JWT_SECRET", "supersecretkey")
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/gms_fleet")
security = HTTPBearer()
client: Optional[AsyncIOMotorClient] = None

fleet_ops = Counter("fleet_operations_total", "Fleet operations", ["type"])


async def get_db():
    return client["gms_fleet"]


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        return jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")


@app.on_event("startup")
async def startup():
    global client
    client = AsyncIOMotorClient(MONGO_URI)
    db = client["gms_fleet"]
    await db.vehicles.create_index("plate", unique=True)
    await db.drivers.create_index("employee_id", unique=True)

    # Seed vehicles
    if await db.vehicles.count_documents({}) == 0:
        vehicles = [
            {"plate": f"KAA-{100+i}A", "model": "Scania P320", "capacity_kg": 8000,
             "status": "available", "fuel_type": "diesel", "year": 2020 + (i % 4),
             "current_driver_id": None, "last_service": datetime.utcnow(),
             "total_collections": i * 45, "zone": f"ZONE-{(i % 5) + 1}"}
            for i in range(1, 16)
        ]
        await db.vehicles.insert_many(vehicles)

    # Seed drivers
    if await db.drivers.count_documents({}) == 0:
        drivers = [
            {"employee_id": f"DRV-{1000+i}", "full_name": f"Driver {i}",
             "phone": f"+256-700-{100000+i}", "license_number": f"DL{2000+i}",
             "status": "available", "assigned_vehicle": None,
             "zone": f"ZONE-{(i % 5) + 1}", "shift": "morning" if i % 2 == 0 else "afternoon",
             "collections_today": i % 8, "joined_at": datetime.utcnow()}
            for i in range(1, 21)
        ]
        await db.drivers.insert_many(drivers)


@app.on_event("shutdown")
async def shutdown():
    client.close()


def serialize(doc: dict) -> dict:
    doc["id"] = str(doc.pop("_id"))
    return doc


# ── Vehicle Models ────────────────────────────────────────────────────────────
class VehicleCreate(BaseModel):
    plate: str
    model: str
    capacity_kg: int = Field(default=5000, ge=500)
    fuel_type: str = "diesel"
    year: int
    zone: Optional[str] = None


class VehicleUpdate(BaseModel):
    status: Optional[str] = Field(None, pattern="^(available|on_route|maintenance|inactive)$")
    current_driver_id: Optional[str] = None
    zone: Optional[str] = None


# ── Driver Models ─────────────────────────────────────────────────────────────
class DriverCreate(BaseModel):
    employee_id: str
    full_name: str
    phone: str
    license_number: str
    zone: Optional[str] = None
    shift: str = Field(default="morning", pattern="^(morning|afternoon|night)$")


class DriverUpdate(BaseModel):
    status: Optional[str] = Field(None, pattern="^(available|on_route|off_duty|sick_leave)$")
    assigned_vehicle: Optional[str] = None
    shift: Optional[str] = None
    zone: Optional[str] = None


# ── Vehicles ──────────────────────────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "healthy", "service": "fleet"}


@app.get("/api/v1/vehicles")
async def list_vehicles(
    status: Optional[str] = None,
    zone: Optional[str] = None,
    limit: int = Query(default=50, le=200),
    current_user: dict = Depends(get_current_user),
):
    db = await get_db()
    query = {}
    if status:
        query["status"] = status
    if zone:
        query["zone"] = zone

    total = await db.vehicles.count_documents(query)
    vehicles = await db.vehicles.find(query).limit(limit).to_list(length=limit)
    return {"total": total, "vehicles": [serialize(v) for v in vehicles]}


@app.post("/api/v1/vehicles", status_code=201)
async def create_vehicle(body: VehicleCreate, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") not in ("admin", "operations_manager"):
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    db = await get_db()
    doc = body.model_dump()
    doc["status"] = "available"
    doc["current_driver_id"] = None
    doc["total_collections"] = 0
    doc["last_service"] = datetime.utcnow()
    result = await db.vehicles.insert_one(doc)
    fleet_ops.labels(type="vehicle_create").inc()
    return {"id": str(result.inserted_id)}


@app.patch("/api/v1/vehicles/{vehicle_id}")
async def update_vehicle(vehicle_id: str, body: VehicleUpdate, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    update_data = {k: v for k, v in body.model_dump().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    result = await db.vehicles.update_one({"_id": ObjectId(vehicle_id)}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    return {"message": "Vehicle updated"}


@app.get("/api/v1/vehicles/{vehicle_id}")
async def get_vehicle(vehicle_id: str, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    v = await db.vehicles.find_one({"_id": ObjectId(vehicle_id)})
    if not v:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    return serialize(v)


# ── Drivers ───────────────────────────────────────────────────────────────────
@app.get("/api/v1/drivers")
async def list_drivers(
    status: Optional[str] = None,
    zone: Optional[str] = None,
    shift: Optional[str] = None,
    limit: int = Query(default=50, le=200),
    current_user: dict = Depends(get_current_user),
):
    db = await get_db()
    query = {}
    if status:
        query["status"] = status
    if zone:
        query["zone"] = zone
    if shift:
        query["shift"] = shift

    total = await db.drivers.count_documents(query)
    drivers = await db.drivers.find(query).limit(limit).to_list(length=limit)
    return {"total": total, "drivers": [serialize(d) for d in drivers]}


@app.post("/api/v1/drivers", status_code=201)
async def create_driver(body: DriverCreate, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") not in ("admin", "operations_manager"):
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    db = await get_db()
    doc = body.model_dump()
    doc["status"] = "available"
    doc["assigned_vehicle"] = None
    doc["collections_today"] = 0
    doc["joined_at"] = datetime.utcnow()
    result = await db.drivers.insert_one(doc)
    fleet_ops.labels(type="driver_create").inc()
    return {"id": str(result.inserted_id)}


@app.get("/api/v1/drivers/{driver_id}")
async def get_driver(driver_id: str, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    try:
        d = await db.drivers.find_one({"_id": ObjectId(driver_id)})
    except Exception:
        d = await db.drivers.find_one({"employee_id": driver_id})
    if not d:
        raise HTTPException(status_code=404, detail="Driver not found")
    return serialize(d)


@app.patch("/api/v1/drivers/{driver_id}")
async def update_driver(driver_id: str, body: DriverUpdate, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    update_data = {k: v for k, v in body.model_dump().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    result = await db.drivers.update_one({"_id": ObjectId(driver_id)}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Driver not found")
    fleet_ops.labels(type="driver_update").inc()
    return {"message": "Driver updated"}


@app.get("/api/v1/fleet/stats")
async def fleet_stats(current_user: dict = Depends(get_current_user)):
    db = await get_db()
    vehicle_stats = await db.vehicles.aggregate([
        {"$group": {"_id": "$status", "count": {"$sum": 1}}}
    ]).to_list(length=10)
    driver_stats = await db.drivers.aggregate([
        {"$group": {"_id": "$status", "count": {"$sum": 1}}}
    ]).to_list(length=10)
    return {
        "total_vehicles": await db.vehicles.count_documents({}),
        "total_drivers": await db.drivers.count_documents({}),
        "vehicles_by_status": vehicle_stats,
        "drivers_by_status": driver_stats,
    }
