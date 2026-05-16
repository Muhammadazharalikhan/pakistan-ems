#!/bin/bash
# ================================================================
# Pakistan EMS — Deploy / Update Script
# Run this every time you push new code
# Command: ./deploy.sh
# ================================================================

set -e

APP_DIR="/home/ubuntu/pakistan-ems/backend"
REPO_URL="https://github.com/YOUR_USERNAME/pakistan-ems.git"

echo "🚀 Starting Pakistan EMS Deployment..."

# Pull latest code
echo "[1/5] Pulling latest code from GitHub..."
cd /home/ubuntu/pakistan-ems
git pull origin main

# Install/update dependencies
echo "[2/5] Installing packages..."
cd $APP_DIR
npm install --production

# Reload PM2 (zero downtime)
echo "[3/5] Reloading application..."
pm2 reload pakistan-ems --update-env 2>/dev/null || pm2 start ecosystem.config.js --env production

# Save PM2 process list
echo "[4/5] Saving PM2 config..."
pm2 save

# Reload Nginx
echo "[5/5] Reloading Nginx..."
sudo nginx -t && sudo systemctl reload nginx

echo ""
echo "✅ Deployment complete!"
echo "API: http://$(curl -s http://169.254.169.254/latest/meta-data/public-ipv4)/api/v1"
pm2 list
