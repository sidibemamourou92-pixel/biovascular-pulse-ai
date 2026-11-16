.PHONY: help up down logs db backend-install backend-dev frontend-install frontend-dev test test-backend test-frontend lint fixtures

help:
	@echo "up | down | logs        Docker stack"
	@echo "db                       Start only PostgreSQL (and Redis) for local development"
	@echo "backend-install / backend-dev / frontend-install / frontend-dev"
	@echo "test | test-backend | test-frontend | lint"

up:
	docker compose up -d --build --wait

down:
	docker compose down

logs:
	docker compose logs -f backend web

db:
	docker compose up -d --wait db redis

backend-install:
	cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt

backend-dev:
	cd backend && .venv/bin/alembic upgrade head && .venv/bin/uvicorn app.main:app --reload --port 8000

frontend-install:
	cd frontend && npm ci

frontend-dev:
	cd frontend && npm run dev

test: test-backend test-frontend

test-backend:
	cd backend && .venv/bin/pytest -q

test-frontend:
	cd frontend && npm test

# Regenerate the browser-vs-Python cross-validation fixtures after changing the signal engine.
fixtures:
	cd backend && .venv/bin/python scripts/generate_signal_fixtures.py

lint:
	cd backend && .venv/bin/ruff check app tests scripts alembic/env.py && .venv/bin/ruff format --check app tests scripts alembic/env.py
	cd frontend && npx tsc -b && npx eslint .
