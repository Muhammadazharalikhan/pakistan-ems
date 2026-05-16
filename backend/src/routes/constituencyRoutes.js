const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// GET all constituencies
router.get('/', async (req, res, next) => {
  try {
    const { province, assembly_type, page = 1, limit = 50 } = req.query;
    let where = ['1=1']; const params = [];
    if (province)      { where.push('province = ?');       params.push(province); }
    if (assembly_type) { where.push('assembly_type = ?');  params.push(assembly_type); }

    const constituencies = await db.query_safe(
      `SELECT c.*, COUNT(DISTINCT u.id) as registered_voters,
              COUNT(DISTINCT ps.id) as polling_stations
       FROM constituencies c
       LEFT JOIN users u ON u.constituency_id = c.id AND u.status = 'ACTIVE'
       LEFT JOIN polling_stations ps ON ps.constituency_id = c.id
       WHERE ${where.join(' AND ')}
       GROUP BY c.id ORDER BY c.code ASC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), (page-1)*limit]
    );
    res.json({ success: true, data: { constituencies } });
  } catch (err) { next(err); }
});

// GET single constituency
router.get('/:id', async (req, res, next) => {
  try {
    const [c] = await db.query_safe(
      `SELECT * FROM constituencies WHERE id = ?`, [req.params.id]
    );
    if (!c) return res.status(404).json({ success: false, message: 'Constituency not found' });
    const polling_stations = await db.query_safe(
      'SELECT * FROM polling_stations WHERE constituency_id = ?', [req.params.id]
    );
    res.json({ success: true, data: { constituency: { ...c, polling_stations } } });
  } catch (err) { next(err); }
});

// CREATE constituency (Admin only)
router.post('/', protect, restrictTo('ADMIN'), async (req, res, next) => {
  const { name, name_ur, code, province, assembly_type, total_seats, area_sq_km, description } = req.body;
  try {
    const [r] = await db.query_safe(
      `INSERT INTO constituencies (name, name_ur, code, province, assembly_type, total_seats, area_sq_km, description)
       VALUES (?,?,?,?,?,?,?,?)`,
      [name, name_ur, code, province, assembly_type, total_seats, area_sq_km, description]
    );
    res.status(201).json({ success: true, message: 'Constituency created.', data: { id: r.insertId } });
  } catch (err) { next(err); }
});

// UPDATE constituency
router.patch('/:id', protect, restrictTo('ADMIN'), async (req, res, next) => {
  const { name, name_ur, description } = req.body;
  try {
    await db.query_safe('UPDATE constituencies SET name=?, name_ur=?, description=? WHERE id=?', [name, name_ur, description, req.params.id]);
    res.json({ success: true, message: 'Constituency updated.' });
  } catch (err) { next(err); }
});

module.exports = router;
