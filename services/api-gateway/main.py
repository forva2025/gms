"""
API Gateway Service
Single entry point for all client requests.
Handles: routing, rate limiting, auth forwarding, CORS.
"""
import os
import time
import httpx
import redis.asyncio as aioredis
from fastapi import FastAPI, Request, Response, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

app = FastAPI(title="GMS API Gateway", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
RATE_LIMIT_REQUESTS = 100  # per minute per IP

SERVICE_MAP = {
    "/api/v1/auth": os.getenv("AUTH_SERVICE_URL", "http://auth-service:8001"),
    "/api/v1/users": os.getenv("USER_SERVICE_URL", "http://user-service:8002"),
    "/api/v1/bins": os.getenv("BIN_SERVICE_URL", "http://bin-service:8003"),
    "/api/v1/vehicles": os.getenv("FLEET_SERVICE_URL", "http://fleet-service:8004"),
    "/api/v1/drivers": os.getenv("FLEET_SERVICE_URL", "http://fleet-service:8004"),
    "/api/v1/fleet": os.getenv("FLEET_SERVICE_URL", "http://fleet-service:8004"),
    "/api/v1/schedules": os.getenv("SCHEDULING_SERVICE_URL", "http://scheduling-service:8005"),
    "/api/v1/tasks": os.getenv("SCHEDULING_SERVICE_URL", "http://scheduling-service:8005"),
    "/api/v1/scheduling": os.getenv("SCHEDULING_SERVICE_URL", "http://scheduling-service:8005"),
    "/api/v1/collections": os.getenv("COLLECTION_SERVICE_URL", "http://collection-service:8006"),
    "/api/v1/reports": os.getenv("CITIZEN_SERVICE_URL", "http://citizen-service:8007"),
    "/api/v1/analytics": os.getenv("ANALYTICS_SERVICE_URL", "http://analytics-service:8008"),
}

# Public paths that don't need auth
PUBLIC_PATHS = {
    "/api/v1/auth/login",
    "/api/v1/auth/register",
    "/api/v1/auth/refresh",
    "/health",
}

redis_client = None


@app.on_event("startup")
async def startup():
    global redis_client
    try:
        redis_client = await aioredis.from_url(REDIS_URL)
    except Exception:
        pass  # Redis optional for rate limiting


@app.get("/health")
async def health():
    return {"status": "healthy", "service": "api-gateway", "timestamp": time.time()}


async def check_rate_limit(client_ip: str) -> bool:
    if not redis_client:
        return True
    key = f"rate:{client_ip}:{int(time.time() // 60)}"
    count = await redis_client.incr(key)
    if count == 1:
        await redis_client.expire(key, 60)
    return count <= RATE_LIMIT_REQUESTS


def get_upstream(path: str) -> str | None:
    for prefix, url in SERVICE_MAP.items():
        if path.startswith(prefix):
            return url
    return None


@app.api_route("/{full_path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
async def proxy(full_path: str, request: Request):
    path = f"/{full_path}"

    # Rate limiting
    client_ip = request.client.host if request.client else "unknown"
    if not await check_rate_limit(client_ip):
        raise HTTPException(status_code=429, detail="Rate limit exceeded. Max 100 requests/minute.")

    upstream = get_upstream(path)
    if not upstream:
        raise HTTPException(status_code=404, detail=f"No service found for path: {path}")

    # Build forwarded request
    headers = dict(request.headers)
    headers.pop("host", None)

    try:
        body = await request.body()
        async with httpx.AsyncClient(timeout=30.0) as client:
            url = f"{upstream}{path}"
            response = await client.request(
                method=request.method,
                url=url,
                headers=headers,
                content=body,
                params=request.query_params,
            )
        return Response(
            content=response.content,
            status_code=response.status_code,
            headers=dict(response.headers),
        )
    except httpx.ConnectError:
        raise HTTPException(status_code=503, detail=f"Service unavailable: {upstream}")
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Service timeout")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Gateway error: {str(e)}")
