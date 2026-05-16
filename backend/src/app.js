const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const hpp = require('hpp');
const path = require('path');
const logger = require('./utils/logger');

// Route imports
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const voterRoutes = require('./routes/voterRoutes');
const candidateRoutes = require('./routes/candidateRoutes');
const electionRoutes = require('./routes/electionRoutes');
const constituencyRoutes = require('./routes/constituencyRoutes');
const votingRoutes = require('./routes/votingRoutes');
const resultRoutes = require('./routes/resultRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const partyRoutes = require('./routes/partyRoutes');
const pollingStationRoutes = require('./routes/pollingStationRoutes');
const reportRoutes = require('./routes/reportRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const nadraRoutes = require('./routes/nadraRoutes');
const auditRoutes = require('./routes/auditRoutes');
const formRoutes = require('./routes/formRoutes');

// Middleware imports
const { errorHandler } = require('./middleware/errorHandler');
const { auditMiddleware } = require('./middleware/auditMiddleware');

const app = express();

// ============================================
// SECURITY MIDDLEWARE
// ============================================

// Helmet - Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

// CORS Configuration
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
}));

// Global Rate Limiter
const globalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW) * 60 * 1000 || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX) || 100,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again later.',
    message_ur: 'اس آئی پی سے بہت زیادہ درخواستیں آئیں۔ بعد میں دوبارہ کوشش کریں۔'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Auth Rate Limiter (stricter)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX) || 5,
  message: {
    success: false,
    message: 'Too many login attempts. Account temporarily locked.',
    message_ur: 'بہت زیادہ لاگ ان کی کوششیں۔ اکاؤنٹ عارضی طور پر بند ہے۔'
  },
  skipSuccessfulRequests: true,
});

app.use('/api/', globalLimiter);
app.use('/api/v1/auth/login', authLimiter);
app.use('/api/v1/auth/register', authLimiter);

// HTTP Parameter Pollution Prevention
app.use(hpp());

// Body Parsers
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Cookie Parser
app.use(cookieParser());

// Compression
app.use(compression());

// ============================================
// LOGGING
// ============================================
app.use(morgan('combined', {
  stream: { write: message => logger.http(message.trim()) }
}));

// ============================================
// AUDIT MIDDLEWARE
// ============================================
app.use(auditMiddleware);

// ============================================
// STATIC FILES
// ============================================
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// ============================================
// API ROUTES
// ============================================
const API_PREFIX = `/api/${process.env.API_VERSION || 'v1'}`;

app.use(`${API_PREFIX}/auth`, authRoutes);
app.use(`${API_PREFIX}/users`, userRoutes);
app.use(`${API_PREFIX}/voters`, voterRoutes);
app.use(`${API_PREFIX}/candidates`, candidateRoutes);
app.use(`${API_PREFIX}/elections`, electionRoutes);
app.use(`${API_PREFIX}/constituencies`, constituencyRoutes);
app.use(`${API_PREFIX}/voting`, votingRoutes);
app.use(`${API_PREFIX}/results`, resultRoutes);
app.use(`${API_PREFIX}/complaints`, complaintRoutes);
app.use(`${API_PREFIX}/parties`, partyRoutes);
app.use(`${API_PREFIX}/polling-stations`, pollingStationRoutes);
app.use(`${API_PREFIX}/reports`, reportRoutes);
app.use(`${API_PREFIX}/notifications`, notificationRoutes);
app.use(`${API_PREFIX}/nadra`, nadraRoutes);
app.use(`${API_PREFIX}/audit`, auditRoutes);
app.use(`${API_PREFIX}/forms`, formRoutes);

// Health Check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV,
    system: 'Pakistan Election Management System',
    system_ur: 'پاکستان الیکشن مینجمنٹ سسٹم'
  });
});

// 404 Handler
app.all('*', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

// Global Error Handler
app.use(errorHandler);

module.exports = app;
