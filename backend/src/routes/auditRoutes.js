const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// Audit logs (Admin/Observer only)
router.get('/', protect, restrictTo('ADMIN','OBSERVER'), async (req, res, next) => {
  try {
    const { user_id, action, entity_type, from_date, to_date, page = 1, limit = 50 } = req.query;
    let where = ['1=1']; const params = [];
    if (user_id)     { where.push('ae.user_id = ?');      params.push(user_id); }
    if (action)      { where.push('ae.action LIKE ?');    params.push(`%${action}%`); }
    if (entity_type) { where.push('ae.entity_type = ?');  params.push(entity_type); }
    if (from_date)   { where.push('ae.created_at >= ?');  params.push(from_date); }
    if (to_date)     { where.push('ae.created_at <= ?');  params.push(to_date); }

    const logs = await db.query_safe(
      `SELECT ae.*, u.name as user_name, u.email, u.role
       FROM audit_events ae LEFT JOIN users u ON ae.user_id = u.id
       WHERE ${where.join(' AND ')} ORDER BY ae.created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), (page-1)*limit]
    );
    const [{ total }] = await db.query_safe(
      `SELECT COUNT(*) as total FROM audit_events ae WHERE ${where.join(' AND ')}`, params
    );
    res.json({ success: true, data: { logs, pagination: { total } } });
  } catch (err) { next(err); }
});

// HTTP request audit logs
router.get('/requests', protect, restrictTo('ADMIN'), async (req, res, next) => {
  try {
    const { ip, endpoint, status_code, page = 1, limit = 50 } = req.query;
    let where = ['1=1']; const params = [];
    if (ip)          { where.push('al.ip_address = ?');   params.push(ip); }
    if (endpoint)    { where.push('al.endpoint LIKE ?');  params.push(`%${endpoint}%`); }
    if (status_code) { where.push('al.status_code = ?');  params.push(status_code); }
    const logs = await db.query_safe(
      `SELECT al.*, u.name as user_name FROM audit_logs al LEFT JOIN users u ON al.user_id = u.id
       WHERE ${where.join(' AND ')} ORDER BY al.created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), (page-1)*limit]
    );
    res.json({ success: true, data: { logs } });
  } catch (err) { next(err); }
});

module.exports = router;
