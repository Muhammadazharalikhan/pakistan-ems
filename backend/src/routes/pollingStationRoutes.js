const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// Polling Stations
router.get('/', async (req, res, next) => {
  try {
    const { constituency_id, district, page = 1, limit = 50 } = req.query;
    let where = ['1=1']; const params = [];
    if (constituency_id) { where.push('constituency_id = ?'); params.push(constituency_id); }
    if (district)        { where.push('district = ?');        params.push(district); }
    const stations = await db.query_safe(
      `SELECT ps.*, c.name as constituency_name, c.code as constituency_code
       FROM polling_stations ps JOIN constituencies c ON ps.constituency_id = c.id
       WHERE ${where.join(' AND ')} ORDER BY ps.name ASC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), (page-1)*limit]
    );
    res.json({ success: true, data: { stations } });
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const [station] = await db.query_safe('SELECT * FROM polling_stations WHERE id = ?', [req.params.id]);
    if (!station) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: { station } });
  } catch (err) { next(err); }
});

router.post('/', protect, restrictTo('ADMIN','RETURNING_OFFICER'), async (req, res, next) => {
  const { name, name_ur, code, constituency_id, address, district, latitude, longitude, capacity, presiding_officer } = req.body;
  try {
    const [r] = await db.query_safe(
      `INSERT INTO polling_stations (name, name_ur, code, constituency_id, address, district, latitude, longitude, capacity, presiding_officer)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [name, name_ur, code, constituency_id, address, district, latitude, longitude, capacity, presiding_officer]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  } catch (err) { next(err); }
});

module.exports = router;
