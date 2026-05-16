const express = require('express');
const router = express.Router();
const db = require('../config/database');
const multer = require('multer');
const path = require('path');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../../uploads/forms')),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// Upload Form-45 / Form-47
router.post('/upload', protect, restrictTo('RETURNING_OFFICER','ADMIN'), upload.single('form_file'), async (req, res, next) => {
  try {
    const { election_id, constituency_id, form_type, remarks } = req.body;
    const file_url = req.file?.filename;
    if (!file_url) return res.status(400).json({ success: false, message: 'File is required' });

    await db.query_safe(
      `INSERT INTO election_forms (election_id, constituency_id, form_type, file_url, uploaded_by, remarks)
       VALUES (?,?,?,?,?,?)`,
      [election_id, constituency_id, form_type, file_url, req.user.id, remarks]
    );
    res.status(201).json({ success: true, message: `${form_type} uploaded successfully.` });
  } catch (err) { next(err); }
});

// Get forms for election
router.get('/', protect, async (req, res, next) => {
  try {
    const { election_id, form_type, constituency_id } = req.query;
    let where = ['1=1']; const params = [];
    if (election_id)    { where.push('election_id = ?');    params.push(election_id); }
    if (form_type)      { where.push('form_type = ?');      params.push(form_type); }
    if (constituency_id){ where.push('constituency_id = ?'); params.push(constituency_id); }

    const forms = await db.query_safe(
      `SELECT ef.*, u.name as uploaded_by_name, c.name as constituency_name
       FROM election_forms ef
       JOIN users u ON ef.uploaded_by = u.id
       JOIN constituencies c ON ef.constituency_id = c.id
       WHERE ${where.join(' AND ')} ORDER BY ef.created_at DESC`,
      params
    );
    res.json({ success: true, data: { forms } });
  } catch (err) { next(err); }
});

// Voter routes
router.get('/', require('./voterRoutes'));
router.get('/', require('./nadraRoutes'));
router.get('/', require('./notificationRoutes'));

module.exports = router;
