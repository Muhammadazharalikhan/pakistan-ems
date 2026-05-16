# Pakistan Election Management System
## Complete Technical Documentation

---

## 1. PROJECT STRUCTURE

```
pakistan-ems/
+-- backend/
¦   +-- src/
¦   ¦   +-- app.js                    # Express app + security stack
¦   ¦   +-- server.js                 # HTTP server + Socket.IO
¦   ¦   +-- config/database.js        # MySQL connection pool
¦   ¦   +-- controllers/
¦   ¦   ¦   +-- authController.js     # Login, register, 2FA, NADRA
¦   ¦   ¦   +-- electionController.js # Election CRUD + publish results
¦   ¦   ¦   +-- votingController.js   # Cast vote, live results, receipt
¦   ¦   ¦   +-- candidateController.js# Nomination, approval workflow
¦   ¦   ¦   +-- complaintController.js# File, track, resolve complaints
¦   ¦   +-- routes/                   # 16 route files (all endpoints)
¦   ¦   +-- middleware/
¦   ¦   ¦   +-- authMiddleware.js     # JWT + role guards + 2FA + double-vote
¦   ¦   ¦   +-- auditMiddleware.js    # Full request + event logging
¦   ¦   ¦   +-- errorHandler.js      # Global error handler (bilingual)
¦   ¦   +-- services/socketService.js # Socket.IO real-time vote updates
¦   ¦   +-- utils/
¦   ¦       +-- encryption.js        # AES-256-CBC vote encryption
¦   ¦       +-- emailService.js      # Bilingual email (EN+UR) templates
¦   ¦       +-- logger.js            # Winston rotating file logger
¦   +-- uploads/                     # Candidate/party/form files
¦   +-- logs/                        # combined, error, audit logs
¦   +-- package.json
¦   +-- .env.example
+-- frontend/
¦   +-- index.html                   # Home page (EN+UR, hero, stats)
¦   +-- css/main.css                 # Complete design system
¦   +-- js/main.js                   # API client, auth, helpers
¦   +-- pages/
¦       +-- login.html               # Login + 2FA OTP
¦       +-- register.html            # 4-step voter registration
¦       +-- admin-dashboard.html     # Admin control center
¦       +-- voter-dashboard.html     # Vote casting + history
¦       +-- results.html             # Live results + parliament viz
¦       +-- complaints.html          # File + track complaints
¦       +-- constituencies.html      # Constituency browser
¦       +-- candidates.html          # Candidate listing
¦       +-- parties.html             # Political parties
¦       +-- contact.html             # Contact ECP
+-- database/schema.sql              # Complete MySQL schema + seeds
+-- docs/SYSTEM_DOCUMENTATION.md    # This file
```

---

## 2. DATABASE SCHEMA (14 Tables)

| Table | Purpose |
|-------|---------|
| users | All users (voters, admins, candidates, officers) |
| constituencies | NA/PA/Senate constituencies with GeoJSON |
| polling_stations | Physical locations with lat/lng |
| political_parties | ECP-registered parties |
| elections | Election schedules and status |
| election_constituencies | M:M elections ? constituencies |
| election_polling_stations | M:M elections ? polling stations |
| candidates | Nominations with approval status |
| votes | Anonymous encrypted ballots (no voter-candidate link) |
| vote_tallies | Aggregated counts for fast result queries |
| voter_vote_status | Double-vote prevention per election |
| complaints | ECP complaint system with tracking IDs |
| election_forms | Form-45, Form-47, Form-14 uploads |
| audit_logs | HTTP request log (every API call) |
| audit_events | Business event log (VOTE_CAST, LOGIN_FAILED, etc.) |
| notifications | User + broadcast notifications |

---

## 3. REST API ENDPOINTS

### Auth: /api/v1/auth/
- POST /register — Voter registration with CNIC validation
- POST /login — Login + 2FA TOTP support
- POST /logout — Clear session/cookies
- POST /forgot-password — Send OTP email
- POST /reset-password — Reset with OTP
- POST /setup-2fa — Generate TOTP QR code
- POST /verify-2fa — Enable 2FA
- POST /refresh-token — Rotate JWT
- POST /nadra-verify — CNIC verification (simulated)

### Elections: /api/v1/elections/
- GET / — List elections (filterable)
- GET /schedule — Public election calendar
- GET /:id — Election detail with polling stations
- POST / — Create election (Admin)
- PATCH /:id — Update election (Admin)
- POST /:id/publish-results — Publish results (Admin)

### Voting: /api/v1/voting/
- POST /cast — Cast encrypted vote (VOTER only)
- GET /status/:election_id — Has current user voted?
- GET /verify/:receipt_hash — Verify ballot receipt
- GET /results/:election_id — Live results with percentages
- GET /summary/:election_id — Party/seat distribution

### Candidates: /api/v1/candidates/
- GET / — List with filters (election, constituency, party, status)
- GET /:id — Full candidate profile
- POST / — Register nomination (with document upload)
- PATCH /:id/status — Approve/Reject/Disqualify (Admin/RO)

### Constituencies: /api/v1/constituencies/
- GET /, GET /:id, POST /, PATCH /:id

### Complaints: /api/v1/complaints/
- GET / — List (role-filtered: own or all)
- POST / — File complaint (with document upload)
- GET /:trackingId — Track by ECP tracking ID
- PATCH /:trackingId — Resolve/update (Admin/RO)
- GET /admin/stats — Dashboard statistics

### Reports: /api/v1/reports/
- GET /turnout — Voter turnout by constituency
- GET /parties — Party seat/vote performance
- GET /gender — Gender participation breakdown
- GET /overseas — Overseas voter country stats

### Also: /users, /parties, /polling-stations, /results, /notifications, /audit, /forms, /nadra

---

## 4. SECURITY ARCHITECTURE

### Vote Integrity Chain
```
1. Voter authenticates (JWT + optional TOTP)
2. NADRA verification check (nadra_verified = 1)
3. Double-vote check: HMAC-SHA256(CNIC) ? votes table
4. Candidate validated (approved, correct constituency)
5. Vote data encrypted: AES-256-CBC with random IV per vote
6. Anonymous storage: voter_cnic_hash only — no voter ID in votes
7. Atomic tally increment: ON DUPLICATE KEY UPDATE vote_count + 1
8. Receipt hash generated: SHA-256(voterId|electionId|timestamp|random)
9. Voter status marked (voter_vote_status table)
10. Confirmation email with receipt
11. Real-time broadcast via Socket.IO
```

### 15-Layer Security Stack
1. HTTPS (TLS 1.2/1.3 via Nginx + Let's Encrypt)
2. Helmet.js (CSP, HSTS, X-Frame-Options)
3. Global rate limiting (100 req/15min)
4. Auth rate limiting (5 attempts/15min ? account lock)
5. bcrypt password hashing (12 rounds)
6. JWT access tokens (7d) + httpOnly refresh tokens (30d)
7. TOTP 2FA via Speakeasy (RFC 6238)
8. AES-256-CBC vote encryption (per-vote random IV)
9. CNIC hash for anonymous ballot storage
10. Full audit trail (every request + event)
11. Account lockout (5 fails ? 30min lock)
12. Soft deletes (no data permanently removed)
13. Parameterized SQL queries (no injection possible)
14. HPP (HTTP Parameter Pollution prevention)
15. CORS with strict origin whitelist

---

## 5. AWS DEPLOYMENT GUIDE

### Infrastructure
```
Internet ? Route 53 ? CloudFront ? ALB (HTTPS) ? EC2 (Node.js)
                                              ? RDS MySQL (Multi-AZ)
                                              ? ElastiCache Redis
                                              ? S3 (uploads)
```

### EC2 Setup (Ubuntu 22.04)
```bash
# Install Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs nginx git

# Install PM2
sudo npm install -g pm2

# Clone project
git clone https://github.com/your-org/pakistan-ems.git /var/www/pakistan-ems
cd /var/www/pakistan-ems/backend
npm install --production
cp .env.example .env
# Edit .env with production values

# Load schema
mysql -h YOUR_RDS_ENDPOINT -u admin -p pakistan_ems < /var/www/pakistan-ems/database/schema.sql

# Start with PM2 cluster mode
pm2 start src/server.js --name "pakistan-ems" --instances max --exec-mode cluster
pm2 startup && pm2 save
```

### Nginx Config
```nginx
server {
    listen 443 ssl http2;
    server_name ems.ecp.gov.pk;
    ssl_certificate /etc/letsencrypt/live/ems.ecp.gov.pk/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/ems.ecp.gov.pk/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;

    location /api/ {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade ;
        proxy_set_header Connection 'upgrade';
        proxy_set_header X-Real-IP ;
    }
    location /socket.io/ {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade ;
        proxy_set_header Connection "Upgrade";
    }
    location / {
        root /var/www/pakistan-ems/frontend;
        try_files  / /index.html;
    }
    add_header X-Frame-Options "SAMEORIGIN";
    add_header X-Content-Type-Options "nosniff";
    add_header Strict-Transport-Security "max-age=31536000";
    limit_req_zone  zone=api:10m rate=10r/s;
}
```

---

## 6. USER ROLES & PERMISSIONS MATRIX

| Feature | Admin | Voter | Candidate | Ret. Officer | Observer | Party Rep |
|---------|-------|-------|-----------|--------------|----------|-----------|
| Create Election | ? | ? | ? | ? | ? | ? |
| Approve Candidate | ? | ? | ? | ? | ? | ? |
| Cast Vote | ? | ? | ? | ? | ? | ? |
| View Results | ? | ? | ? | ? | ? | ? |
| File Complaint | ? | ? | ? | ? | ? | ? |
| Resolve Complaint | ? | ? | ? | ? | ? | ? |
| View Audit Logs | ? | ? | ? | ? | ? | ? |
| Upload Form-45/47 | ? | ? | ? | ? | ? | ? |
| Manage Users | ? | ? | ? | ? | ? | ? |
| View Reports | ? | ? | ? | ? | ? | ? |
| Register as Candidate | ? | ?* | ? | ? | ? | ? |
| NADRA Batch Verify | ? | ? | ? | ? | ? | ? |

*Voter can apply for candidacy

---

## 7. PAKISTAN-SPECIFIC FEATURES

### ECP Election Workflow
```
Schedule ? Nomination Open ? Scrutiny ? Symbol Allocation ?
Campaigning ? Polling Day ? Counting ? Form-45 ? ECP Review ? Form-47
```

### Assembly Types Supported
- National Assembly (NA-1 to NA-266)
- Punjab Provincial Assembly (PP-1 to PP-297)
- Sindh Provincial Assembly (PS-1 to PS-130)
- KPK Provincial Assembly (PK-1 to PK-115)
- Balochistan Provincial Assembly (PB-1 to PB-51)
- AJK Legislative Assembly
- Gilgit-Baltistan Legislative Assembly

### NADRA Integration
- Real endpoint: https://api.nadra.gov.pk/v1/verify
- Simulated with 600ms realistic latency
- Validates: CNIC format, name match, DOB, deceased check
- Batch verification (up to 100 CNICs per request)

### Form System
- Form-14: Candidate nomination
- Form-33: Symbol allocation by Returning Officer
- Form-45: Result statement per constituency (RO uploads)
- Form-47: Consolidated final results (ECP publishes)

### Overseas Voting
- Separate registration flag (is_overseas = 1)
- Country of residence tracked
- Reports: overseas count by country
- Special portal integration support

---

## 8. TESTING

### Quick Start Test
```bash
# 1. Start server
cd backend && npm run dev

# 2. Register a voter
curl -X POST http://localhost:5000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Ali Khan","email":"ali@test.com","password":"Test@1234","cnic":"35202-1234567-1","date_of_birth":"1990-01-01","gender":"MALE","province":"Punjab","phone":"03001234567"}'

# 3. Login as admin
curl -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@ecp.gov.pk","password":"Admin@12345"}'

# 4. Get live results (public)
curl http://localhost:5000/api/v1/voting/results/1

# 5. Health check
curl http://localhost:5000/health
```

### Default Test Credentials
| Role | Email | Password |
|------|-------|----------|
| Admin | admin@ecp.gov.pk | Admin@12345 |

---

## 9. BACKUP & DISASTER RECOVERY

```bash
# Automated daily MySQL backup to S3
0 2 * * * mysqldump -h  -u  -p pakistan_ems | \
  gzip > /tmp/ems_backup_.sql.gz && \
  aws s3 cp /tmp/ems_backup_*.sql.gz s3://pakistan-ems-backups/

# Enable S3 versioning for uploads
aws s3api put-bucket-versioning --bucket pakistan-ems-uploads \
  --versioning-configuration Status=Enabled

# RDS: Multi-AZ enabled, daily automated snapshots, 30-day retention
# CloudWatch: CPU > 80% alert, DB connections > 80% alert
# Recovery Time Objective (RTO): < 15 minutes
# Recovery Point Objective (RPO): < 24 hours
```

---

## 10. SCALABILITY ROADMAP

### Phase 1 (Immediate)
- SMS OTP via Twilio for 2FA
- React Native mobile app
- Real NADRA API integration
- Biometric fingerprint verification

### Phase 2 (6-12 months)
- Blockchain audit ledger for vote integrity
- AI fraud detection (anomaly detection on vote patterns)
- Pashto, Sindhi, Balochi language support
- Offline polling station progressive web app

### Phase 3 (12-24 months)
- Full overseas e-voting system
- Kubernetes auto-scaling on EKS
- Integration with PITB, FBR, PMDC
- Predictive analytics and AI-powered results forecasting

---

*Pakistan Election Management System v1.0*
*Election Commission of Pakistan | ??????? ?????? ?????*
*Constitution Avenue, G-5/2, Islamabad | www.ecp.gov.pk*
