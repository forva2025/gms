"""
Scheduling and Dispatch Service
Creates schedules, assigns drivers, manages collection tasks and zones
"""
import os
from datetime import datetime, date
from typing import Optional, List

from bson import ObjectId
from fastapi import FastAPI, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
import jwt
import httpx
from prometheus_client import Counter, make_asgi_app

app = FastAPI(title="GMS Scheduling & Dispatch Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)

JWT_SECRET = os.getenv("JWT_SECRET", "supersecretkey")
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/gms_scheduling")
BIN_SERVICE_URL = os.getenv("BIN_SERVICE_URL", "http://localhost:8003")
FLEET_SERVICE_URL = os.getenv("FLEET_SERVICE_URL", "http://localhost:8004")
security = HTTPBearer()
client: Optional[AsyncIOMotorClient] = None

schedule_ops = Counter("schedule_operations_total", "Schedule operations", ["type"])


async def get_db():
    return client["gms_scheduling"]


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        return jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")


@app.on_event("startup")
async def startup():
    global client
    client = AsyncIOMotorClient(MONGO_URI)
    db = client["gms_scheduling"]
    await db.schedules.create_index("schedule_date")
    await db.tasks.create_index("driver_id")
    await db.tasks.create_index("status")
    await db.tasks.create_index("scheduled_date")

    # Seed sample tasks
    if await db.tasks.count_documents({}) == 0:
        tasks = [
            {
                "task_id": f"TASK-{1000+i}",
                "driver_id": f"DRV-{1000 + (i % 10) + 1}",
                "vehicle_id": f"KAA-{100+i}A",
                "zone": f"ZONE-{(i % 5) + 1}",
                "bins_assigned": [f"BIN-{j:04d}" for j in range(i, i + 5)],
                "scheduled_date": datetime.utcnow().date().isoformat(),
                "status": ["pending", "in_progress", "completed", "missed"][i % 4],
                "created_at": datetime.utcnow(),
                "started_at": datetime.utcnow() if i % 4 != 0 else None,
                "completed_at": datetime.utcnow() if i % 4 == 2 else None,
                "bins_collected": (i % 5),
                "notes": "",
            }
            for i in range(1, 31)
        ]
        await db.tasks.insert_many(tasks)


@app.on_event("shutdown")
async def shutdown():
    client.close()


def serialize(doc: dict) -> dict:
    doc["id"] = str(doc.pop("_id"))
    return doc


# ── Models ────────────────────────────────────────────────────────────────────
class ScheduleCreate(BaseModel):
    schedule_date: str  # ISO date
    zones: List[str]
    shift: str = Field(default="morning", pattern="^(morning|afternoon|night)$")
    notes: Optional[str] = None


class TaskCreate(BaseModel):
    driver_id: str
    vehicle_id: str
    zone: str
    bins_assigned: List[str]
    scheduled_date: str
    notes: Optional[str] = None


class TaskUpdate(BaseModel):
    status: Optional[str] = Field(None, pattern="^(pending|in_progress|completed|missed|cancelled)$")
    bins_collected: Optional[int] = None
    notes: Optional[str] = None


# ── Schedules ─────────────────────────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "healthy", "service": "scheduling"}


@app.get("/api/v1/schedules")
async def list_schedules(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    limit: int = Query(default=30, le=100),
    current_user: dict = Depends(get_current_user),
):
    db = await get_db()
    query = {}
    if start_date:
        query.setdefault("schedule_date", {})["$gte"] = start_date
    if end_date:
        query.setdefault("schedule_date", {})["$lte"] = end_date

    total = await db.schedules.count_documents(query)
    schedules = await db.schedules.find(query).sort("schedule_date", -1).limit(limit).to_list(length=limit)
    return {"total": total, "schedules": [serialize(s) for s in schedules]}


@app.post("/api/v1/schedules", status_code=201)
async def create_schedule(body: ScheduleCreate, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") not in ("admin", "operations_manager", "dispatcher"):
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    db = await get_db()
    doc = body.model_dump()
    doc["created_by"] = current_user.get("sub")
    doc["created_at"] = datetime.utcnow()
    doc["status"] = "draft"
    doc["tasks_count"] = 0
    result = await db.schedules.insert_one(doc)
    schedule_ops.labels(type="create").inc()
    return {"id": str(result.inserted_id), "message": "Schedule created"}


# ── Tasks ─────────────────────────────────────────────────────────────────────
@app.get("/api/v1/tasks")
async def list_tasks(
    driver_id: Optional[str] = None,
    status: Optional[str] = None,
    scheduled_date: Optional[str] = None,
    zone: Optional[str] = None,
    limit: int = Query(default=50, le=200),
    skip: int = 0,
    current_user: dict = Depends(get_current_user),
):
    db = await get_db()
    query = {}
    if driver_id:
        query["driver_id"] = driver_id
    if status:
        query["status"] = status
    if scheduled_date:
        query["scheduled_date"] = scheduled_date
    if zone:
        query["zone"] = zone

    # Drivers can only see their own tasks
    if current_user.get("role") == "driver":
        query["driver_id"] = current_user.get("sub")

    total = await db.tasks.count_documents(query)
    tasks = await db.tasks.find(query).skip(skip).limit(limit).to_list(length=limit)
    return {"total": total, "tasks": [serialize(t) for t in tasks]}


@app.post("/api/v1/tasks", status_code=201)
async def create_task(body: TaskCreate, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") not in ("admin", "operations_manager", "dispatcher"):
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    db = await get_db()
    doc = body.model_dump()
    doc["status"] = "pending"
    doc["bins_collected"] = 0
    doc["created_by"] = current_user.get("sub")
    doc["created_at"] = datetime.utcnow()
    doc["started_at"] = None
    doc["completed_at"] = None
    result = await db.tasks.insert_one(doc)
    schedule_ops.labels(type="task_create").inc()
    return {"id": str(result.inserted_id), "message": "Task created"}


@app.get("/api/v1/tasks/{task_id}")
async def get_task(task_id: str, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    t = await db.tasks.find_one({"_id": ObjectId(task_id)})
    if not t:
        raise HTTPException(status_code=404, detail="Task not found")
    return serialize(t)


@app.patch("/api/v1/tasks/{task_id}")
async def update_task(task_id: str, body: TaskUpdate, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    update_data = {k: v for k, v in body.model_dump().items() if v is not None}

    # Auto-set timestamps based on status
    if body.status == "in_progress":
        update_data["started_at"] = datetime.utcnow()
    elif body.status == "completed":
        update_data["completed_at"] = datetime.utcnow()

    update_data["updated_at"] = datetime.utcnow()
    result = await db.tasks.update_one({"_id": ObjectId(task_id)}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Task not found")
    schedule_ops.labels(type="task_update").inc()
    return {"message": "Task updated"}


@app.get("/api/v1/scheduling/stats")
async def scheduling_stats(current_user: dict = Depends(get_current_user)):
    db = await get_db()
    today = datetime.utcnow().date().isoformat()
    stats = await db.tasks.aggregate([
        {"$match": {"scheduled_date": today}},
        {"$group": {"_id": "$status", "count": {"$sum": 1}}}
    ]).to_list(length=10)
    return {
        "date": today,
        "today_tasks_by_status": stats,
        "total_tasks": await db.tasks.count_documents({}),
    }
