const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const db = require('../config/database');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../../uploads/parties')),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});
const upload = multer({ storage });

// GET all parties
router.get('/', async (req, res, next) => {
  try {
    const { status, page = 1, limit = 30 } = req.query;
    let where = ['1=1']; const params = [];
    if (status) { where.push('status = ?'); params.push(status); }
    const parties = await db.query_safe(
      `SELECT p.*, COUNT(DISTINCT c.id) as member_count
       FROM political_parties p
       LEFT JOIN candidates c ON c.party_id = p.id AND c.status = 'APPROVED'
       WHERE ${where.join(' AND ')}
       GROUP BY p.id ORDER BY p.name ASC`,
      params
    );
    res.json({ success: true, data: { parties } });
  } catch (err) { next(err); }
});

// GET single party
router.get('/:id', async (req, res, next) => {
  try {
    const [party] = await db.query_safe('SELECT * FROM political_parties WHERE id = ?', [req.params.id]);
    if (!party) return res.status(404).json({ success: false, message: 'Party not found' });
    const candidates = await db.query_safe(
      'SELECT id, name, name_ur, symbol, photo_url FROM candidates WHERE party_id = ? AND status = "APPROVED"', [req.params.id]
    );
    res.json({ success: true, data: { party: { ...party, candidates } } });
  } catch (err) { next(err); }
});

// CREATE party (Admin)
router.post('/', protect, restrictTo('ADMIN'), upload.fields([{ name: 'logo' }, { name: 'flag' }]), async (req, res, next) => {
  const { name, name_ur, abbreviation, founded_date, chairman, color, ecp_reg_number, ideology } = req.body;
  try {
    const logo_url = req.files?.logo?.[0]?.filename || null;
    const flag_url = req.files?.flag?.[0]?.filename || null;
    const [r] = await db.query_safe(
      `INSERT INTO political_parties (name, name_ur, abbreviation, founded_date, chairman, color, ecp_reg_number, ideology, logo_url, flag_url)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [name, name_ur, abbreviation, founded_date, chairman, color, ecp_reg_number, ideology, logo_url, flag_url]
    );
    res.status(201).json({ success: true, data: { id: r.insertId } });
  } catch (err) { next(err); }
});

module.exports = router;
