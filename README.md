# 🗑️ City Garbage Management System (GMS)

A production-ready, microservices-based system for managing urban garbage collection operations. Built with React.js, Python FastAPI, MongoDB, Docker, and Kubernetes.

---

## 📐 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                           CLIENTS                                    │
│          React Dashboard (Admin/Ops)    Mobile (Driver)              │
└──────────────────────────┬──────────────────────────────────────────┘
                           │ HTTPS
┌──────────────────────────▼──────────────────────────────────────────┐
│                      API GATEWAY :8000                               │
│           Rate Limiting · Auth Forwarding · Routing                  │
└──┬──────┬──────┬──────┬──────┬──────┬──────┬──────┬────────────────┘
   │      │      │      │      │      │      │      │
:8001  :8002  :8003  :8004  :8005  :8006  :8007  :8008
Auth   User   Bin   Fleet  Sched  Coll  Citizen Analytics
Svc    Svc    Svc    Svc    Svc    Svc    Svc     Svc
   │      │      │      │      │      │      │      │
   └──────┴──────┴──────┴──────┴──────┴──────┴──────┘
                           │
                    ┌──────▼──────┐
                    │   MongoDB   │
                    │  (per-svc   │
                    │  databases) │
                    └─────────────┘
```

---

## 🧩 Microservices

| Service | Port | Responsibility |
|---------|------|----------------|
| **API Gateway** | 8000 | Routing, rate limiting, CORS |
| **Auth Service** | 8001 | JWT auth, RBAC, registration |
| **User Management** | 8002 | User profiles |
| **Bin Management** | 8003 | Bin CRUD, geospatial queries |
| **Fleet & Driver** | 8004 | Vehicles, drivers, shifts |
| **Scheduling** | 8005 | Tasks, dispatch, zones |
| **Collection Events** | 8006 | Pickup records |
| **Citizen Reporting** | 8007 | Public issue reports |
| **Analytics** | 8008 | Operational insights |

---

## 👤 Roles

| Role | Access |
|------|--------|
| `admin` | Full system access |
| `operations_manager` | Bins, fleet, scheduling, analytics |
| `dispatcher` | Scheduling, task management |
| `driver` | My tasks, record collections |
| `citizen` | Submit and view own reports |

---

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 20+ (for local frontend dev)
- Python 3.11+ (for local service dev)

### Run with Docker Compose

```bash
# Clone and start all services
git clone https://github.com/your-org/gms.git
cd gms

# Copy env template
cp .env.example .env

# Launch all services
docker-compose up -d

# Check service health
curl http://localhost:8000/health

# Open frontend
open http://localhost:3000
```

### Default credentials (seeded on first start)
```
Username: admin
Password: admin123
Role:     Administrator
```

---

## 📡 REST API Reference

### Authentication
```http
POST /api/v1/auth/login
Content-Type: application/json

{ "username": "admin", "password": "admin123" }

→ 200 { "access_token": "...", "refresh_token": "...", "user": {...} }
```

### Bins
```http
GET    /api/v1/bins                   # List bins (with filters)
POST   /api/v1/bins                   # Create bin (admin/ops)
GET    /api/v1/bins/{id}              # Get bin details
PATCH  /api/v1/bins/{id}              # Update bin
DELETE /api/v1/bins/{id}              # Delete bin (admin)
GET    /api/v1/bins/nearby/search     # Geospatial: ?lng=32.58&lat=0.31&radius_meters=1000
GET    /api/v1/bins/stats/summary     # Fill level and status stats
```

### Fleet
```http
GET    /api/v1/vehicles               # List vehicles
POST   /api/v1/vehicles               # Add vehicle
PATCH  /api/v1/vehicles/{id}          # Update vehicle
GET    /api/v1/drivers                # List drivers
POST   /api/v1/drivers                # Add driver
PATCH  /api/v1/drivers/{id}           # Update driver
GET    /api/v1/fleet/stats            # Fleet summary stats
```

### Scheduling & Tasks
```http
GET    /api/v1/tasks                  # List tasks (role-filtered)
POST   /api/v1/tasks                  # Create task (dispatcher+)
GET    /api/v1/tasks/{id}             # Task details
PATCH  /api/v1/tasks/{id}             # Update task status
GET    /api/v1/schedules              # List schedules
POST   /api/v1/schedules              # Create schedule
GET    /api/v1/scheduling/stats       # Today's task stats
```

### Collection Events
```http
GET    /api/v1/collections            # List events
POST   /api/v1/collections            # Record collection
GET    /api/v1/collections/stats/daily  # Daily trends
GET    /api/v1/collections/stats/zones  # Zone breakdown
```

### Citizen Reports
```http
POST   /api/v1/reports                # Submit report (public)
GET    /api/v1/reports                # List reports (auth required)
GET    /api/v1/reports/{id}           # Report details
PATCH  /api/v1/reports/{id}           # Update status (ops+)
GET    /api/v1/reports/stats/summary  # Report statistics
```

### Analytics
```http
GET    /api/v1/analytics/overview     # 30-day operational overview
GET    /api/v1/analytics/efficiency   # Route efficiency metrics
GET    /api/v1/analytics/trends       # Collection trends (daily/zone)
```

---

## 🗄️ MongoDB Schema

### bins (gms_bins)
```json
{
  "_id": "ObjectId",
  "code": "BIN-0001",
  "location": { "type": "Point", "coordinates": [32.58, 0.31] },
  "type": "public",
  "capacity_liters": 120,
  "status": "active",
  "last_fill_level": 0.65,
  "zone": "ZONE-1",
  "installed_at": "ISODate",
  "last_collected": "ISODate | null",
  "maintenance_notes": []
}
```

### tasks (gms_scheduling)
```json
{
  "task_id": "TASK-1001",
  "driver_id": "DRV-1001",
  "vehicle_id": "KAA-101A",
  "zone": "ZONE-1",
  "bins_assigned": ["BIN-0001", "BIN-0002"],
  "scheduled_date": "2025-01-15",
  "status": "pending | in_progress | completed | missed | cancelled",
  "bins_collected": 0,
  "started_at": null,
  "completed_at": null
}
```

### collection_events (gms_collection)
```json
{
  "bin_id": "BIN-0001",
  "driver_id": "DRV-1001",
  "vehicle_id": "KAA-101A",
  "zone": "ZONE-1",
  "amount_kg": 35.5,
  "fill_level_before": 0.85,
  "collected_at": "ISODate",
  "verified": false,
  "notes": "",
  "photo_url": null
}
```

---

## 🏗️ Frontend Pages

| Page | Path | Roles |
|------|------|-------|
| Login | `/login` | Public |
| Dashboard | `/dashboard` | All |
| Bin Map | `/bins` | Admin, Ops, Dispatcher, Driver |
| Fleet & Drivers | `/fleet` | Admin, Ops, Dispatcher |
| Scheduling | `/scheduling` | Admin, Ops, Dispatcher |
| Collections | `/collections` | Admin, Ops, Dispatcher, Driver |
| Citizen Reports | `/reports` | Admin, Ops, Dispatcher |
| Analytics | `/analytics` | Admin, Ops |
| My Tasks | `/my-tasks` | Driver only |

---

## 🐳 Docker Services

```bash
# Start everything
docker-compose up -d

# View logs for a specific service
docker-compose logs -f bin-service

# Rebuild a specific service
docker-compose up -d --build auth-service

# Scale a service
docker-compose up -d --scale bin-service=3
```

---

## ☸️ Kubernetes Deployment

```bash
# Apply all manifests
kubectl apply -f k8s/deployment.yaml

# Watch rollout
kubectl rollout status deployment/api-gateway -n gms

# Check all pods
kubectl get pods -n gms

# Get service endpoints
kubectl get svc -n gms

# Scale a deployment
kubectl scale deployment bin-service --replicas=4 -n gms
```

---

## 🔒 Security

- **JWT authentication** on all protected endpoints (HS256, 24h expiry)
- **Refresh tokens** stored in MongoDB, revocable on logout
- **RBAC** enforced at service level via role checks
- **Rate limiting** at API Gateway (100 req/min per IP via Redis)
- **Password hashing** with bcrypt (12 rounds)
- **Input validation** via Pydantic v2 models
- **CORS** configured per environment
- **Secrets management** via Kubernetes Secrets / Docker env vars

---

## 📊 Observability

| Tool | URL | Purpose |
|------|-----|---------|
| Prometheus | :9090 | Metrics scraping |
| Grafana | :3001 | Dashboards (admin/admin) |
| Service /health | :PORT/health | Health checks |
| Service /metrics | :PORT/metrics | Prometheus endpoint |

---

## 🧪 Testing

```bash
# Run tests for a service
cd services/auth
pip install pytest pytest-asyncio httpx
pytest tests/ -v

# Run all service tests
for svc in auth bin-management fleet scheduling collection-events citizen-reporting; do
  echo "Testing $svc..."
  cd services/$svc && pytest tests/ && cd ../..
done
```

---

## 📁 Project Structure

```
gms/
├── docker-compose.yml          # Full stack composition
├── .env.example                # Environment template
├── .github/
│   └── workflows/
│       └── ci-cd.yml           # GitHub Actions CI/CD
├── docker/
│   ├── mongo-init.js           # MongoDB initialization
│   └── prometheus.yml          # Metrics config
├── k8s/
│   └── deployment.yaml         # Kubernetes manifests (all services)
├── frontend/                   # React.js dashboard
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── src/
│       ├── App.js
│       ├── index.js
│       ├── contexts/
│       │   └── AuthContext.js
│       ├── hooks/
│       │   └── useApi.js
│       ├── pages/
│       │   ├── LoginPage.js
│       │   ├── Dashboard.js
│       │   ├── BinMapPage.js
│       │   ├── FleetPage.js
│       │   ├── SchedulingPage.js
│       │   ├── CollectionsPage.js
│       │   ├── CitizenReportsPage.js
│       │   ├── AnalyticsPage.js
│       │   └── DriverTaskPage.js
│       ├── components/
│       │   └── Layout.js
│       └── styles/
│           └── global.css
└── services/
    ├── api-gateway/            # Reverse proxy + rate limiter
    ├── auth/                   # JWT auth, registration, RBAC
    ├── bin-management/         # Bins, geospatial, fill tracking
    ├── fleet/                  # Vehicles and drivers
    ├── scheduling/             # Tasks and dispatch
    ├── collection-events/      # Pickup records
    ├── citizen-reporting/      # Public reports
    └── analytics/              # Insights and trends
```

---

## 🌍 Environment Variables

```env
# .env.example
JWT_SECRET=your-256-bit-secret-here
MONGO_USER=admin
MONGO_PASSWORD=changeme
REACT_APP_API_URL=http://localhost:8000
```

---

## 📝 License

MIT License — City Garbage Management System
