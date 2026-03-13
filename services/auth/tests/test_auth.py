"""Unit tests for Auth Service"""
import pytest
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, patch, MagicMock
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

# Mock motor before importing main
import mongomock_motor
with patch("motor.motor_asyncio.AsyncIOMotorClient", mongomock_motor.AsyncMongoMockClient):
    from main import app, hash_password, verify_password, create_token, decode_token

client = TestClient(app)


class TestPasswordHashing:
    def test_hash_and_verify(self):
        pw = "securepassword123"
        hashed = hash_password(pw)
        assert hashed != pw
        assert verify_password(pw, hashed)

    def test_wrong_password_rejected(self):
        hashed = hash_password("correct")
        assert not verify_password("wrong", hashed)


class TestJWT:
    def test_create_and_decode(self):
        payload = {"sub": "user123", "role": "admin", "username": "testuser"}
        token = create_token(payload, expires_minutes=60)
        decoded = decode_token(token)
        assert decoded["sub"] == "user123"
        assert decoded["role"] == "admin"

    def test_invalid_token_raises(self):
        from fastapi import HTTPException
        with pytest.raises(HTTPException) as exc:
            decode_token("not.a.real.token")
        assert exc.value.status_code == 401


class TestHealthEndpoint:
    def test_health_returns_ok(self):
        response = client.get("/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert data["service"] == "auth"


class TestAuthEndpoints:
    def test_login_missing_body_rejected(self):
        response = client.post("/api/v1/auth/login", json={})
        assert response.status_code == 422  # Validation error

    def test_refresh_missing_token_rejected(self):
        response = client.post("/api/v1/auth/refresh", json={})
        assert response.status_code == 422


class TestInputValidation:
    def test_register_short_password(self):
        response = client.post("/api/v1/auth/register", json={
            "username": "testuser",
            "email": "test@example.com",
            "password": "short",  # less than 8 chars
            "full_name": "Test User",
        })
        assert response.status_code == 422

    def test_register_invalid_email(self):
        response = client.post("/api/v1/auth/register", json={
            "username": "testuser",
            "email": "not-an-email",
            "password": "securepassword",
            "full_name": "Test User",
        })
        assert response.status_code == 422

    def test_register_invalid_role(self):
        response = client.post("/api/v1/auth/register", json={
            "username": "testuser",
            "email": "test@example.com",
            "password": "securepassword",
            "full_name": "Test User",
            "role": "superadmin",  # not a valid role
        })
        assert response.status_code == 422
