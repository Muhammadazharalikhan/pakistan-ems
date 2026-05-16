const db = require('../config/database');
const logger = require('../utils/logger');

/**
 * Audit middleware - logs every API request with user context
 */
const auditMiddleware = async (req, res, next) => {
  const start = Date.now();

  res.on('finish', async () => {
    const duration = Date.now() - start;
    const auditData = {
      user_id: req.user?.id || null,
      ip_address: req.ip || req.connection.remoteAddress,
      method: req.method,
      endpoint: req.originalUrl,
      status_code: res.statusCode,
      user_agent: req.headers['user-agent'],
      duration_ms: duration,
      request_body: sanitizeBody(req.body),
      timestamp: new Date(),
    };

    try {
      await db.query_safe(
        `INSERT INTO audit_logs (user_id, ip_address, method, endpoint, status_code, user_agent, duration_ms, request_body)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          auditData.user_id,
          auditData.ip_address,
          auditData.method,
          auditData.endpoint,
          auditData.status_code,
          auditData.user_agent,
          auditData.duration_ms,
          JSON.stringify(auditData.request_body),
        ]
      );
    } catch (err) {
      logger.error(`Audit log failed: ${err.message}`);
    }
  });

  next();
};

/**
 * Remove sensitive fields from audit body
 */
const sanitizeBody = (body) => {
  if (!body) return {};
  const sensitiveFields = ['password', 'confirm_password', 'token', 'otp', 'secret', 'pin'];
  const sanitized = { ...body };
  sensitiveFields.forEach(field => {
    if (sanitized[field]) sanitized[field] = '[REDACTED]';
  });
  return sanitized;
};

/**
 * Create targeted audit event for critical actions
 */
const createAuditEvent = async (userId, action, entityType, entityId, details = {}) => {
  try {
    await db.query_safe(
      `INSERT INTO audit_events (user_id, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [userId, action, entityType, entityId, JSON.stringify(details)]
    );
  } catch (err) {
    logger.error(`Audit event failed: ${err.message}`);
  }
};

module.exports = { auditMiddleware, createAuditEvent };
