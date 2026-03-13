"""
Citizen Reporting Service
Allows citizens to report issues: missed collection, overflowing bins, new bin requests
"""
import os
from datetime import datetime
from typing import Optional, List

from bson import ObjectId
from fastapi import FastAPI, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr
import jwt
from prometheus_client import Counter, make_asgi_app

app = FastAPI(title="GMS Citizen Reporting Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)

JWT_SECRET = os.getenv("JWT_SECRET", "supersecretkey")
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/gms_citizen")
security = HTTPBearer(auto_error=False)
client: Optional[AsyncIOMotorClient] = None

report_counter = Counter("citizen_reports_total", "Citizen reports", ["type"])


async def get_db():
    return client["gms_citizen"]


def get_optional_user(credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    if not credentials:
        return None
    try:
        return jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
    except Exception:
        return None


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(HTTPBearer())):
    try:
        return jwt.decode(credentials.credentials, JWT_SECRET, algorithms=["HS256"])
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")


@app.on_event("startup")
async def startup():
    global client
    client = AsyncIOMotorClient(MONGO_URI)
    db = client["gms_citizen"]
    await db.reports.create_index([("location", "2dsphere")])
    await db.reports.create_index("status")
    await db.reports.create_index("type")
    await db.reports.create_index("created_at")

    if await db.reports.count_documents({}) == 0:
        reports = [
            {
                "type": ["missed_collection", "overflowing_bin", "new_bin_request", "damaged_bin"][i % 4],
                "description": f"Sample report {i}: Issue reported in the area",
                "location": {"type": "Point", "coordinates": [32.58 + i * 0.002, 0.31 + i * 0.001]},
                "bin_id": f"BIN-{i:04d}" if i % 4 != 2 else None,
                "citizen_name": f"Citizen {i}",
                "citizen_email": f"citizen{i}@example.com",
                "status": ["open", "in_progress", "resolved", "closed"][i % 4],
                "priority": ["low", "medium", "high"][i % 3],
                "created_at": datetime.utcnow(),
                "resolved_at": None,
                "assigned_to": None,
                "resolution_notes": "",
                "photo_url": None,
            }
            for i in range(1, 26)
        ]
        await db.reports.insert_many(reports)


@app.on_event("shutdown")
async def shutdown():
    client.close()


def serialize(doc: dict) -> dict:
    doc["id"] = str(doc.pop("_id"))
    return doc


class ReportCreate(BaseModel):
    type: str = Field(..., pattern="^(missed_collection|overflowing_bin|new_bin_request|damaged_bin|illegal_dumping|other)$")
    description: str = Field(..., min_length=10, max_length=1000)
    location: Optional[dict] = None
    bin_id: Optional[str] = None
    citizen_name: str
    citizen_email: EmailStr
    priority: str = Field(default="medium", pattern="^(low|medium|high|urgent)$")
    photo_url: Optional[str] = None


class ReportUpdate(BaseModel):
    status: Optional[str] = Field(None, pattern="^(open|in_progress|resolved|closed|rejected)$")
    assigned_to: Optional[str] = None
    resolution_notes: Optional[str] = None
    priority: Optional[str] = None


@app.get("/health")
async def health():
    return {"status": "healthy", "service": "citizen-reporting"}


@app.post("/api/v1/reports", status_code=201)
async def create_report(body: ReportCreate, current_user: Optional[dict] = Depends(get_optional_user)):
    """Public endpoint - no auth required for citizens."""
    db = await get_db()
    doc = body.model_dump()
    doc["status"] = "open"
    doc["created_at"] = datetime.utcnow()
    doc["resolved_at"] = None
    doc["assigned_to"] = None
    doc["resolution_notes"] = ""
    doc["created_by"] = current_user.get("sub") if current_user else None
    result = await db.reports.insert_one(doc)
    report_counter.labels(type=body.type).inc()
    return {"id": str(result.inserted_id), "message": "Report submitted successfully. We will respond within 24 hours."}


@app.get("/api/v1/reports")
async def list_reports(
    status: Optional[str] = None,
    type: Optional[str] = None,
    priority: Optional[str] = None,
    limit: int = Query(default=50, le=200),
    skip: int = 0,
    current_user: dict = Depends(get_current_user),
):
    db = await get_db()
    query = {}
    if status:
        query["status"] = status
    if type:
        query["type"] = type
    if priority:
        query["priority"] = priority

    # Citizens see only their own reports
    if current_user and current_user.get("role") == "citizen":
        query["created_by"] = current_user.get("sub")

    total = await db.reports.count_documents(query)
    reports = await db.reports.find(query).sort("created_at", -1).skip(skip).limit(limit).to_list(length=limit)
    return {"total": total, "reports": [serialize(r) for r in reports]}


@app.get("/api/v1/reports/{report_id}")
async def get_report(report_id: str, current_user: dict = Depends(get_current_user)):
    db = await get_db()
    r = await db.reports.find_one({"_id": ObjectId(report_id)})
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    return serialize(r)


@app.patch("/api/v1/reports/{report_id}")
async def update_report(report_id: str, body: ReportUpdate, current_user: dict = Depends(get_current_user)):
    if current_user.get("role") not in ("admin", "operations_manager", "dispatcher"):
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    db = await get_db()
    update_data = {k: v for k, v in body.model_dump().items() if v is not None}
    if body.status in ("resolved", "closed"):
        update_data["resolved_at"] = datetime.utcnow()
    update_data["updated_at"] = datetime.utcnow()
    result = await db.reports.update_one({"_id": ObjectId(report_id)}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Report not found")
    return {"message": "Report updated"}


@app.get("/api/v1/reports/stats/summary")
async def report_stats(current_user: dict = Depends(get_current_user)):
    db = await get_db()
    by_type = await db.reports.aggregate([
        {"$group": {"_id": "$type", "count": {"$sum": 1}}}
    ]).to_list(length=10)
    by_status = await db.reports.aggregate([
        {"$group": {"_id": "$status", "count": {"$sum": 1}}}
    ]).to_list(length=10)
    return {
        "total": await db.reports.count_documents({}),
        "open": await db.reports.count_documents({"status": "open"}),
        "by_type": by_type,
        "by_status": by_status,
    }
