# HealOps Deployment Guide (Local & Debian 13 Production)

## 1. Local Development (Windows PowerShell)

1. Start PostgreSQL 17 via Docker Compose:
   ```powershell
   docker compose up -d
   docker compose ps
   ```
2. Run Alembic migrations and start the backend:
   ```powershell
   Set-Location 'C:\Users\HP VICTUS\Documents\Project\HealOps\backend'
   .\.venv\Scripts\Activate.ps1
   alembic upgrade head
   python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```
3. Start the frontend:
   ```powershell
   Set-Location 'C:\Users\HP VICTUS\Documents\Project\HealOps\frontend'
   npm run dev
   ```
4. Open `http://localhost:5173`. If no users exist, the UI presents the **Initial Admin Setup** form.

## 2. Production Deployment on Debian 13 (Trixie)

1. Clone the repository on your Debian 13 server and copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Edit `.env` and set strong production secrets:
   - `POSTGRES_PASSWORD`
   - `JWT_SECRET_KEY` (at least 32 random bytes)
   - `ENCRYPTION_KEY` (Fernet key or strong passphrase)
   - `APP_ENV=production`
   - `FRONTEND_URL=https://your-domain.com`
   - Optional: `AI_PROVIDER` (`openai` or `gemini`), `AI_API_KEY`, `AI_MODEL`
3. Run the automated Debian 13 setup script:
   ```bash
   sudo bash deploy/debian13-setup.sh
   ```
4. Update `deploy/nginx/healops.conf` with your domain and obtain TLS certificates via Certbot:
   ```bash
   sudo certbot --nginx -d your-domain.com
   ```

## 3. Database Backup & Restore

- Backup:
  ```bash
  POSTGRES_CONTAINER=healops-postgres-prod bash scripts/backup-db.sh
  ```
- Restore:
  ```bash
  POSTGRES_CONTAINER=healops-postgres-prod bash scripts/restore-db.sh backups/healops_db_YYYYMMDD_HHMMSS.sql.gz
  ```
