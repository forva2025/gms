"""
Authentication Service
Handles: registration, login, JWT tokens, RBAC
"""
import os
from datetime import datetime, timedelta
from typing import Optional

import bcrypt
import jwt
from bson import ObjectId
from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from prometheus_client import Counter, make_asgi_app

# ── App setup ────────────────────────────────────────────────────────────────
app = FastAPI(
    title="GMS Authentication Service",
    version="1.0.0",
    description="Handles user authentication and JWT token management",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Prometheus metrics
metrics_app = make_asgi_app()
app.mount("/metrics", metrics_app)
login_counter = Counter("auth_login_total", "Total login attempts", ["status"])

# ── Config ───────────────────────────────────────────────────────────────────
MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017/gms_auth")
JWT_SECRET = os.getenv("JWT_SECRET", "supersecretkey")
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 1440  # 24 hours
REFRESH_TOKEN_EXPIRE_DAYS = 30

# ── Database ─────────────────────────────────────────────────────────────────
client: Optional[AsyncIOMotorClient] = None

async def get_db():
    return client["gms_auth"]


@app.on_event("startup")
async def startup():
    global client
    client = AsyncIOMotorClient(MONGO_URI)
    db = client["gms_auth"]
    await db.users.create_index("email", unique=True)
    await db.users.create_index("username", unique=True)
    # Seed admin user if not exists
    existing = await db.users.find_one({"role": "admin"})
    if not existing:
        hashed = bcrypt.hashpw("admin123".encode(), bcrypt.gensalt()).decode()
        await db.users.insert_one({
            "username": "admin",
            "email": "admin@gms.city",
            "password_hash": hashed,
            "role": "admin",
            "full_name": "System Administrator",
            "is_active": True,
            "created_at": datetime.utcnow(),
        })


@app.on_event("shutdown")
async def shutdown():
    client.close()


# ── Models ───────────────────────────────────────────────────────────────────
class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(..., min_length=8)
    full_name: str
    role: str = Field(default="citizen", pattern="^(admin|operations_manager|dispatcher|driver|citizen)$")


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: dict


class RefreshRequest(BaseModel):
    refresh_token: str


# ── Helpers ──────────────────────────────────────────────────────────────────
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode(), hashed.encode())


def create_token(payload: dict, expires_minutes: int) -> str:
    data = payload.copy()
    data["exp"] = datetime.utcnow() + timedelta(minutes=expires_minutes)
    data["iat"] = datetime.utcnow()
    return jwt.encode(data, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


# ── Endpoints ────────────────────────────────────────────────────────────────
@app.get("/health")
async def health():
    return {"status": "healthy", "service": "auth", "timestamp": datetime.utcnow().isoformat()}


@app.post("/api/v1/auth/register", status_code=201)
async def register(body: RegisterRequest):
    db = await get_db()
    existing = await db.users.find_one({"$or": [{"email": body.email}, {"username": body.username}]})
    if existing:
        raise HTTPException(status_code=409, detail="Username or email already exists")

    user = {
        "username": body.username,
        "email": body.email,
        "password_hash": hash_password(body.password),
        "full_name": body.full_name,
        "role": body.role,
        "is_active": True,
        "created_at": datetime.utcnow(),
    }
    result = await db.users.insert_one(user)
    return {"message": "User registered successfully", "user_id": str(result.inserted_id)}


@app.post("/api/v1/auth/login", response_model=TokenResponse)
async def login(body: LoginRequest):
    db = await get_db()
    user = await db.users.find_one({"username": body.username})
    if not user or not verify_password(body.password, user["password_hash"]):
        login_counter.labels(status="failed").inc()
        raise HTTPException(status_code=401, detail="Invalid credentials")

    if not user.get("is_active", True):
        raise HTTPException(status_code=403, detail="Account is disabled")

    login_counter.labels(status="success").inc()

    token_payload = {
        "sub": str(user["_id"]),
        "username": user["username"],
        "role": user["role"],
        "email": user["email"],
    }
    access_token = create_token(token_payload, ACCESS_TOKEN_EXPIRE_MINUTES)
    refresh_token = create_token({"sub": str(user["_id"]), "type": "refresh"}, REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60)

    # Store refresh token
    await db.refresh_tokens.insert_one({
        "user_id": str(user["_id"]),
        "token": refresh_token,
        "created_at": datetime.utcnow(),
        "expires_at": datetime.utcnow() + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
    })

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user={
            "id": str(user["_id"]),
            "username": user["username"],
            "email": user["email"],
            "full_name": user["full_name"],
            "role": user["role"],
        },
    )


@app.post("/api/v1/auth/refresh")
async def refresh_token(body: RefreshRequest):
    payload = decode_token(body.refresh_token)
    if payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    db = await get_db()
    stored = await db.refresh_tokens.find_one({"token": body.refresh_token})
    if not stored:
        raise HTTPException(status_code=401, detail="Refresh token not found or revoked")

    user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    token_payload = {
        "sub": str(user["_id"]),
        "username": user["username"],
        "role": user["role"],
        "email": user["email"],
    }
    new_access_token = create_token(token_payload, ACCESS_TOKEN_EXPIRE_MINUTES)
    return {"access_token": new_access_token, "token_type": "bearer"}


@app.post("/api/v1/auth/logout")
async def logout(body: RefreshRequest):
    db = await get_db()
    await db.refresh_tokens.delete_one({"token": body.refresh_token})
    return {"message": "Logged out successfully"}


@app.post("/api/v1/auth/verify")
async def verify_token(body: dict):
    """Internal endpoint used by API Gateway to verify tokens."""
    token = body.get("token")
    if not token:
        raise HTTPException(status_code=400, detail="Token required")
    payload = decode_token(token)
    return {"valid": True, "payload": payload}
