#!/usr/bin/env bash
set -euo pipefail

# HealOps Debian 13 (Trixie) Production Setup Script
# Run as root or with sudo on a fresh Debian 13 host.

echo "==> Updating apt and installing prerequisites..."
apt-get update -y
apt-get install -y ca-certificates curl gnupg nginx certbot python3-certbot-nginx

if ! command -v docker >/dev/null 2>&1; then
  echo "==> Installing Docker Engine & Compose plugin..."
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
    tee /etc/apt/sources.list.d/docker.list > /dev/null
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

echo "==> Verifying .env exists..."
if [ ! -f ".env" ]; then
  echo "ERROR: .env not found. Copy .env.example to .env and configure secrets before starting."
  exit 1
fi

echo "==> Starting HealOps production stack..."
docker compose -f docker-compose.prod.yml up -d --build

echo "==> Installing Nginx reverse proxy config..."
cp deploy/nginx/healops.conf /etc/nginx/sites-available/healops.conf
ln -sf /etc/nginx/sites-available/healops.conf /etc/nginx/sites-enabled/healops.conf
nginx -t && systemctl reload nginx

echo "==> HealOps deployment complete. Verify health at http://127.0.0.1:8000/api/health"
