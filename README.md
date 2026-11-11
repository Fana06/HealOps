# HealOps

Automated Self-Healing Infrastructure Management Platform.

## Tech Stack

- React, TypeScript, and Vite
- Tailwind CSS v4
- Python and FastAPI
- SQLAlchemy and psycopg
- PostgreSQL 17 on Docker Compose

## Phase 1

- Project foundation
- PostgreSQL container with persistent storage
- FastAPI backend
- React dashboard
- Database health check through `GET /api/health`

The health endpoint returns HTTP 200 with `{"status":"healthy","database":"available"}` when the database is reachable. If it is unavailable, the endpoint returns HTTP 503 with an unhealthy status.

## Configuration

The root `.env` contains local PostgreSQL configuration and is ignored by Git. Keep the password there; do not commit it or put it in frontend configuration.

The frontend reads `VITE_API_BASE_URL` from `frontend/.env.local`. A safe template is provided in `frontend/.env.example`:

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:8000
```

The current Compose configuration maps PostgreSQL to host port `5433` and the container's port `5432`. The database already used by the persistent volume is `healops_db`; preserve that database and volume when changing local configuration.

## Run Locally on Windows PowerShell

Run each service in its own PowerShell terminal from the project root:

```powershell
Set-Location 'C:\Users\HP VICTUS\Documents\Project\HealOps'
```

### Database

```powershell
docker compose up -d
docker compose ps
docker compose exec -T postgres pg_isready -U healops_admin -d healops_db
```

Do not use `docker compose down -v`; it deletes persistent database data.

### Backend

```powershell
Set-Location 'C:\Users\HP VICTUS\Documents\Project\HealOps\backend'
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Keep the backend terminal open. The API and Swagger UI are available at:

- `http://127.0.0.1:8000/`
- `http://127.0.0.1:8000/api/health`
- `http://127.0.0.1:8000/docs`

### Frontend

```powershell
Set-Location 'C:\Users\HP VICTUS\Documents\Project\HealOps\frontend'
npm run dev
```

Vite is configured to serve the frontend at `http://localhost:5173`, which is the origin allowed by the backend CORS configuration. Keep the frontend terminal open while using the dashboard.

If frontend dependencies are not installed yet, run `npm ci` in the `frontend` directory before `npm run dev`.

## Verify Phase 1

With the database, backend, and frontend running:

```powershell
docker compose ps
Invoke-RestMethod 'http://127.0.0.1:8000/' | ConvertTo-Json
Invoke-RestMethod 'http://127.0.0.1:8000/api/health' | ConvertTo-Json
```

Open `http://localhost:5173` and select **Check connection**. The dashboard reports API and database health from the backend health response; it does not independently monitor infrastructure.

The frontend production build and lint checks can be run with:

```powershell
Set-Location 'C:\Users\HP VICTUS\Documents\Project\HealOps\frontend'
npm run build
npm run lint
```
