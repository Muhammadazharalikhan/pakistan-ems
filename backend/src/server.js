require('dotenv').config();
const http = require('http');
const app = require('./app');
const { initializeSocket } = require('./services/socketService');
const logger = require('./utils/logger');
const db = require('./config/database');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);

// Initialize Socket.IO for real-time results
initializeSocket(server);

// Database connection and server start
async function startServer() {
  try {
    await db.authenticate();
    logger.info('✅ Database connection established successfully');

    server.listen(PORT, () => {
      logger.info(`🚀 Pakistan EMS Server running on port ${PORT}`);
      logger.info(`🌍 Environment: ${process.env.NODE_ENV}`);
      logger.info(`📡 API: http://localhost:${PORT}/api/v1`);
    });
  } catch (error) {
    logger.error('❌ Unable to connect to database:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    logger.info('Process terminated');
    process.exit(0);
  });
});

process.on('uncaughtException', (err) => {
  logger.error('UNCAUGHT EXCEPTION! Shutting down...', err);
  process.exit(1);
});

process.on('unhandledRejection', (err) => {
  logger.error('UNHANDLED REJECTION! Shutting down...', err);
  server.close(() => process.exit(1));
});

startServer();
