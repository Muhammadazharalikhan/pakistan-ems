#!/bin/bash
# ================================================================
# Pakistan EMS — EC2 Server Setup Script
# Run this ONCE after connecting to your EC2 instance
# Command: chmod +x setup.sh && ./setup.sh
# ================================================================

set -e   # Stop on any error

echo "========================================="
echo "Pakistan EMS — EC2 Setup Starting..."
echo "========================================="

# --- 1. Update system ---
echo "[1/9] Updating system packages..."
sudo apt update -y && sudo apt upgrade -y

# --- 2. Install Node.js 20 ---
echo "[2/9] Installing Node.js 20..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node --version
npm --version

# --- 3. Install MySQL 8 ---
echo "[3/9] Installing MySQL 8..."
sudo apt install -y mysql-server
sudo systemctl start mysql
sudo systemctl enable mysql

# --- 4. Install Nginx ---
echo "[4/9] Installing Nginx..."
sudo apt install -y nginx
sudo systemctl start nginx
sudo systemctl enable nginx

# --- 5. Install PM2 ---
echo "[5/9] Installing PM2..."
sudo npm install -g pm2

# --- 6. Install Git ---
echo "[6/9] Installing Git..."
sudo apt install -y git

# --- 7. Create log directory ---
echo "[7/9] Creating log directory..."
mkdir -p /home/ubuntu/logs

# --- 8. Install certbot for SSL (optional) ---
echo "[8/9] Installing Certbot (SSL)..."
sudo apt install -y certbot python3-certbot-nginx

# --- 9. Setup UFW Firewall ---
echo "[9/9] Configuring firewall..."
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw allow 3306  # MySQL (remove this after setup)
sudo ufw --force enable

echo ""
echo "========================================="
echo "✅ Server setup complete!"
echo "Next: Clone your repo and configure MySQL"
echo "========================================="
