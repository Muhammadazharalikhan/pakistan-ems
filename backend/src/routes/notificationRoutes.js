const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { protect } = require('../middleware/authMiddleware');

// Get notifications for current user
router.get('/', protect, async (req, res, next) => {
  try {
    const { unread_only, page = 1, limit = 20 } = req.query;
    let where = 'n.user_id = ? OR n.broadcast = 1';
    const params = [req.user.id];
    if (unread_only === 'true') { where += ' AND n.is_read = 0'; }
    const notifications = await db.query_safe(
      `SELECT * FROM notifications n WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), (page-1)*limit]
    );
    const [{ unread }] = await db.query_safe(
      'SELECT COUNT(*) as unread FROM notifications WHERE (user_id = ? OR broadcast = 1) AND is_read = 0', [req.user.id]
    );
    res.json({ success: true, data: { notifications, unread_count: unread } });
  } catch (err) { next(err); }
});

// Mark as read
router.patch('/:id/read', protect, async (req, res, next) => {
  try {
    await db.query_safe('UPDATE notifications SET is_read = 1, read_at = NOW() WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (err) { next(err); }
});

// Mark all as read
router.patch('/read-all', protect, async (req, res, next) => {
  try {
    await db.query_safe('UPDATE notifications SET is_read = 1, read_at = NOW() WHERE user_id = ?', [req.user.id]);
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
