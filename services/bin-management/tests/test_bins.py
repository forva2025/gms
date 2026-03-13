"""Unit tests for Bin Management Service"""
import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch, AsyncMock, MagicMock
import jwt, sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

JWT_SECRET = "testsecret"
TEST_TOKEN = jwt.encode({"sub": "admin_id", "role": "admin", "username": "admin"}, JWT_SECRET, algorithm="HS256")
OPS_TOKEN  = jwt.encode({"sub": "ops_id", "role": "operations_manager"}, JWT_SECRET, algorithm="HS256")
CITIZEN_TOKEN = jwt.encode({"sub": "c_id", "role": "citizen"}, JWT_SECRET, algorithm="HS256")

AUTH_HEADER = {"Authorization": f"Bearer {TEST_TOKEN}"}
OPS_HEADER  = {"Authorization": f"Bearer {OPS_TOKEN}"}

with patch.dict(os.environ, {"JWT_SECRET": JWT_SECRET, "MONGO_URI": "mongodb://localhost:27017/test"}):
    with patch("motor.motor_asyncio.AsyncIOMotorClient"):
        from main import app, getFillColor  # type: ignore

client = TestClient(app)


class TestHealthCheck:
    def test_health(self):
        r = client.get("/health")
        assert r.status_code == 200
        assert r.json()["service"] == "bin-management"


class TestBinValidation:
    def test_create_bin_invalid_code_format(self):
        r = client.post("/api/v1/bins", json={
            "code": "INVALID",
            "location": {"type": "Point", "coordinates": [32.58, 0.31]},
        }, headers=AUTH_HEADER)
        assert r.status_code == 422

    def test_create_bin_missing_location(self):
        r = client.post("/api/v1/bins", json={
            "code": "BIN-0001",
        }, headers=AUTH_HEADER)
        assert r.status_code == 422

    def test_create_bin_invalid_capacity(self):
        r = client.post("/api/v1/bins", json={
            "code": "BIN-0099",
            "location": {"type": "Point", "coordinates": [32.58, 0.31]},
            "capacity_liters": -10,  # invalid
        }, headers=AUTH_HEADER)
        assert r.status_code == 422

    def test_create_bin_invalid_type(self):
        r = client.post("/api/v1/bins", json={
            "code": "BIN-0099",
            "location": {"type": "Point", "coordinates": [32.58, 0.31]},
            "type": "underwater",  # invalid
        }, headers=AUTH_HEADER)
        assert r.status_code == 422


class TestAuth:
    def test_no_token_rejected(self):
        r = client.get("/api/v1/bins")
        assert r.status_code == 403  # missing bearer

    def test_invalid_token_rejected(self):
        r = client.get("/api/v1/bins", headers={"Authorization": "Bearer badtoken"})
        assert r.status_code == 401


class TestBinUpdateValidation:
    def test_invalid_fill_level(self):
        r = client.patch("/api/v1/bins/507f1f77bcf86cd799439011",
            json={"last_fill_level": 1.5},  # > 1.0
            headers=AUTH_HEADER)
        assert r.status_code == 422

    def test_invalid_status(self):
        r = client.patch("/api/v1/bins/507f1f77bcf86cd799439011",
            json={"status": "exploded"},  # invalid
            headers=AUTH_HEADER)
        assert r.status_code == 422


class TestNearbyValidation:
    def test_nearby_missing_coords(self):
        r = client.get("/api/v1/bins/nearby/search", headers=AUTH_HEADER)
        assert r.status_code == 422  # missing required query params

    def test_nearby_radius_too_large(self):
        r = client.get("/api/v1/bins/nearby/search?lng=32.58&lat=0.31&radius_meters=99999",
            headers=AUTH_HEADER)
        assert r.status_code == 422
