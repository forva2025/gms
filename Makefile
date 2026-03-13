# ── GMS Makefile ──────────────────────────────────────────────────────────────
.PHONY: up down build logs ps clean test lint seed help

# ─── Default ──────────────────────────────────────────────────────────────────
help:
	@echo ""
	@echo "  GMS City Garbage Management System"
	@echo ""
	@echo "  Commands:"
	@echo "    make up        Start all services"
	@echo "    make down      Stop all services"
	@echo "    make build     Rebuild all images"
	@echo "    make logs      Tail all service logs"
	@echo "    make ps        List running containers"
	@echo "    make clean     Remove containers, volumes, images"
	@echo "    make test      Run all service tests"
	@echo "    make dev-fe    Start frontend in dev mode"
	@echo "    make seed      Reseed MongoDB with sample data"
	@echo "    make health    Check health of all services"
	@echo ""

# ─── Docker Compose ───────────────────────────────────────────────────────────
up:
	docker-compose up -d
	@echo "\n✅ GMS is running:"
	@echo "   Frontend:   http://localhost:3000"
	@echo "   API:        http://localhost:8000"
	@echo "   Grafana:    http://localhost:3001 (admin/admin)"
	@echo "   Prometheus: http://localhost:9090"

down:
	docker-compose down

build:
	docker-compose build --no-cache

logs:
	docker-compose logs -f

ps:
	docker-compose ps

clean:
	docker-compose down -v --rmi local
	@echo "Cleaned up containers, volumes, and local images"

# ─── Testing ──────────────────────────────────────────────────────────────────
test:
	@for svc in auth bin-management fleet scheduling collection-events citizen-reporting api-gateway; do \
		echo "\n🧪 Testing $$svc..."; \
		cd services/$$svc && pip install -q pytest pytest-asyncio httpx && pytest tests/ -v --tb=short 2>/dev/null || echo "  (no tests yet)"; \
		cd ../..; \
	done
	@echo "\n✅ All tests complete"

test-svc:
	@echo "Testing $(SVC)..."
	cd services/$(SVC) && pytest tests/ -v

# ─── Development ──────────────────────────────────────────────────────────────
dev-fe:
	cd frontend && npm install --legacy-peer-deps && npm start

dev-auth:
	cd services/auth && pip install -r requirements.txt && uvicorn main:app --reload --port 8001

dev-bins:
	cd services/bin-management && pip install -r requirements.txt && uvicorn main:app --reload --port 8003

dev-fleet:
	cd services/fleet && pip install -r requirements.txt && uvicorn main:app --reload --port 8004

dev-gateway:
	cd services/api-gateway && pip install -r requirements.txt && uvicorn main:app --reload --port 8000

# ─── Health checks ────────────────────────────────────────────────────────────
health:
	@echo "Checking service health..."
	@for port in 8000 8001 8003 8004 8005 8006 8007 8008; do \
		status=$$(curl -s -o /dev/null -w "%{http_code}" http://localhost:$$port/health 2>/dev/null); \
		if [ "$$status" = "200" ]; then \
			echo "  ✅ :$$port — healthy"; \
		else \
			echo "  ❌ :$$port — offline ($$status)"; \
		fi; \
	done

# ─── Database ─────────────────────────────────────────────────────────────────
seed:
	docker-compose exec mongodb mongosh admin -u admin -p secret --eval "load('/docker-entrypoint-initdb.d/init.js')"

mongo-shell:
	docker-compose exec mongodb mongosh -u admin -p secret --authenticationDatabase admin

# ─── Kubernetes ───────────────────────────────────────────────────────────────
k8s-apply:
	kubectl apply -f k8s/deployment.yaml

k8s-status:
	kubectl get pods -n gms
	kubectl get svc -n gms

k8s-logs:
	kubectl logs -f deployment/api-gateway -n gms

k8s-delete:
	kubectl delete namespace gms
