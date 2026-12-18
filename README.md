# HealOps — Self-Healing Infrastructure Platform

![HealOps Dashboard Preview](docs/images/healops-preview.png)

HealOps is a full-stack self-healing infrastructure management platform built with **React + TypeScript + Vite + Tailwind CSS v4** on the frontend and **FastAPI + SQLAlchemy + Alembic + PostgreSQL 17 + Paramiko** on the backend.

## Implemented Capabilities

- **Phase 1 — Infrastructure & Foundation**: FastAPI lifespan management, structured logging, Alembic database migrations, PostgreSQL 17 persistence, `/api/health` endpoint.
- **Phase 2 — Dashboard, Auth & Server Inventory**: JWT authentication, RBAC (`admin`, `operator`, `viewer`), initial admin bootstrap, encrypted SSH credentials (Fernet), server CRUD with search/filtering, activity audit logs.
- **Phase 3 — SSH Monitoring**: Bounded-concurrency SSH manager with timeouts and retries, real Linux telemetry collection (CPU, load, RAM, disk, uptime, OS, network, top processes, systemd services), historical metric storage.
- **Phase 4 — Incident Detection & Alerts**: Configurable per-server thresholds, fingerprint-based deduplication, auto-resolution, acknowledge/resolve workflows, webhook & log notification channels.
- **Phase 5 — Self-Healing & Automated Recovery**: Strict command allowlist (no arbitrary shell execution), separation of `managed_services` vs `protected_services`, approval workflow, pre-action diagnostics, post-action verification (`systemctl is-active`), retry policy, and recovery policies.
- **Phase 6 — AI Infrastructure Intelligence**: Backend-only AI integration (`openai`, `gemini`, or custom OpenAI-compatible endpoint) with deterministic heuristic fallback, incident diagnosis, log analysis, and advisory recommendations.
- **Phase 7 — Advanced Observability**: Live WebSocket stream (`/ws/live`), SVG time-series charts (CPU, RAM, Disk, Network), time-range filtering (`1h`, `6h`, `24h`, `7d`), fleet comparison.
- **Phase 8 — Security & Production Readiness**: Security headers, sliding-window rate limiting, production Dockerfiles, `docker-compose.prod.yml`, Debian 13 + Nginx TLS deployment config, backup/restore scripts.

## Documentation

- [API Reference](docs/API.md)
- [Deployment Guide (Local & Debian 13)](docs/DEPLOYMENT.md)

## Quick Verification

Backend tests:
```powershell
Set-Location 'C:\Users\HP VICTUS\Documents\Project\HealOps\backend'
.\.venv\Scripts\pytest.exe -v
```

Frontend lint & production build:
```powershell
Set-Location 'C:\Users\HP VICTUS\Documents\Project\HealOps\frontend'
npm run lint
npm run build
```
