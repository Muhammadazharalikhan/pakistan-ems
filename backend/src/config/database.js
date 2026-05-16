const mysql = require('mysql2/promise');
const logger = require('../utils/logger');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'pakistan_ems',
  waitForConnections: true,
  connectionLimit: parseInt(process.env.DB_POOL_MAX) || 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  timezone: '+05:00', // Pakistan Standard Time
  charset: 'utf8mb4',  // Full Unicode support (Urdu)
});

// Test connection
pool.authenticate = async () => {
  const conn = await pool.getConnection();
  await conn.ping();
  conn.release();
};

// Query helper with logging
pool.query_safe = async (sql, params = []) => {
  const start = Date.now();
  try {
    const [rows] = await pool.execute(sql, params);
    const duration = Date.now() - start;
    if (duration > 1000) logger.warn(`Slow query (${duration}ms): ${sql}`);
    return rows;
  } catch (err) {
    logger.error(`DB Error: ${err.message} | SQL: ${sql}`);
    throw err;
  }
};

// Transaction helper
pool.transaction = async (callback) => {
  const conn = await pool.getConnection();
  await conn.beginTransaction();
  try {
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

module.exports = pool;
