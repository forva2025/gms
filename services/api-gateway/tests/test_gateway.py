"""
Integration tests for API Gateway service routing.
These tests mock upstream services and verify correct proxying.
"""
import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch, AsyncMock, MagicMock
import httpx
import sys, os

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

with patch.dict(os.environ, {
    "AUTH_SERVICE_URL": "http://auth:8001",
    "BIN_SERVICE_URL": "http://bins:8003",
    "FLEET_SERVICE_URL": "http://fleet:8004",
    "REDIS_URL": "redis://localhost:6379",
}):
    from main import app, get_upstream, SERVICE_MAP

client = TestClient(app)


class TestRouting:
    def test_auth_routes_correctly(self):
        upstream = get_upstream("/api/v1/auth/login")
        assert upstream == "http://auth:8001"

    def test_bins_routes_correctly(self):
        upstream = get_upstream("/api/v1/bins")
        assert upstream == "http://bins:8003"

    def test_fleet_routes_correctly(self):
        upstream = get_upstream("/api/v1/vehicles")
        assert upstream == "http://fleet:8004"

    def test_drivers_routes_to_fleet(self):
        upstream = get_upstream("/api/v1/drivers")
        assert upstream == "http://fleet:8004"

    def test_unknown_path_returns_none(self):
        upstream = get_upstream("/api/v1/nonexistent")
        assert upstream is None


class TestHealthCheck:
    def test_gateway_health(self):
        r = client.get("/health")
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "healthy"
        assert data["service"] == "api-gateway"


class TestRouteNotFound:
    def test_unknown_route_404(self):
        r = client.get("/api/v1/does-not-exist")
        assert r.status_code == 404
        assert "No service found" in r.json()["detail"]


class TestServiceUnavailable:
    @patch("httpx.AsyncClient.request")
    def test_connection_error_returns_503(self, mock_req):
        mock_req.side_effect = httpx.ConnectError("Connection refused")
        r = client.get("/api/v1/bins")
        assert r.status_code == 503

    @patch("httpx.AsyncClient.request")
    def test_timeout_returns_504(self, mock_req):
        mock_req.side_effect = httpx.TimeoutException("Timed out")
        r = client.get("/api/v1/bins")
        assert r.status_code == 504


class TestServiceMap:
    def test_all_services_have_valid_urls(self):
        for path, url in SERVICE_MAP.items():
            assert url.startswith("http"), f"Invalid URL for {path}: {url}"
            assert path.startswith("/api/v1/"), f"Path should start with /api/v1/: {path}"

    def test_required_services_exist(self):
        required = ["/api/v1/auth", "/api/v1/bins", "/api/v1/drivers",
                    "/api/v1/vehicles", "/api/v1/tasks", "/api/v1/collections",
                    "/api/v1/reports"]
        for path in required:
            assert path in SERVICE_MAP, f"Missing service path: {path}"
