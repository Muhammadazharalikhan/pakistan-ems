const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// User management (Admin)
router.get('/', protect, restrictTo('ADMIN'), async (req, res, next) => {
  try {
    const { role, status, page = 1, limit = 20 } = req.query;
    let where = ['is_deleted = 0']; const params = [];
    if (role)   { where.push('role = ?');   params.push(role); }
    if (status) { where.push('status = ?'); params.push(status); }
    const users = await db.query_safe(
      `SELECT id, name, name_ur, email, cnic, phone, role, status, province, city,
              nadra_verified, two_factor_enabled, created_at, last_login, is_overseas
       FROM users WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), (page-1)*limit]
    );
    const [{ total }] = await db.query_safe(`SELECT COUNT(*) as total FROM users WHERE ${where.join(' AND ')}`, params);
    res.json({ success: true, data: { users, pagination: { total } } });
  } catch (err) { next(err); }
});

// Get current user profile
router.get('/me', protect, async (req, res, next) => {
  try {
    const [user] = await db.query_safe(
      `SELECT id, name, name_ur, email, cnic, phone, date_of_birth, gender, address, province, city,
              role, status, voter_id, nadra_verified, two_factor_enabled, constituency_id, is_overseas, overseas_country,
              created_at, last_login
       FROM users WHERE id = ?`, [req.user.id]
    );
    res.json({ success: true, data: { user } });
  } catch (err) { next(err); }
});

// Update user profile
router.patch('/me', protect, async (req, res, next) => {
  const allowed = ['name_ur', 'phone', 'address', 'city'];
  const updates = {};
  allowed.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });
  try {
    const setClause = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    if (!setClause) return res.status(400).json({ success: false, message: 'Nothing to update' });
    await db.query_safe(`UPDATE users SET ${setClause}, updated_at = NOW() WHERE id = ?`, [...Object.values(updates), req.user.id]);
    res.json({ success: true, message: 'Profile updated.' });
  } catch (err) { next(err); }
});

// Admin: update user status / role
router.patch('/:id/status', protect, restrictTo('ADMIN'), async (req, res, next) => {
  const { status, role } = req.body;
  try {
    await db.query_safe('UPDATE users SET status = ?, role = COALESCE(?, role) WHERE id = ?', [status, role, req.params.id]);
    res.json({ success: true, message: 'User updated.' });
  } catch (err) { next(err); }
});

// Admin: soft delete user
router.delete('/:id', protect, restrictTo('ADMIN'), async (req, res, next) => {
  try {
    await db.query_safe('UPDATE users SET is_deleted = 1, deleted_at = NOW() WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'User deleted.' });
  } catch (err) { next(err); }
});

module.exports = router;
