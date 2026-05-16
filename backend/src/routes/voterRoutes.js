const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// Voter registration status & info
router.get('/me', protect, restrictTo('VOTER'), async (req, res, next) => {
  try {
    const [voter] = await db.query_safe(
      `SELECT u.id, u.name, u.name_ur, u.voter_id, u.cnic, u.province, u.city,
              u.status, u.nadra_verified, u.is_overseas, u.overseas_country,
              c.name as constituency_name, c.code as constituency_code, c.assembly_type,
              ps.name as polling_station_name, ps.address as polling_station_address
       FROM users u
       LEFT JOIN constituencies c ON u.constituency_id = c.id
       LEFT JOIN polling_stations ps ON u.polling_station_id = ps.id
       WHERE u.id = ?`, [req.user.id]
    );
    const vote_history = await db.query_safe(
      `SELECT vvs.election_id, vvs.voted_at, vvs.receipt_hash, e.title as election_title
       FROM voter_vote_status vvs JOIN elections e ON vvs.election_id = e.id
       WHERE vvs.user_id = ? ORDER BY vvs.voted_at DESC`, [req.user.id]
    );
    res.json({ success: true, data: { voter: { ...voter, vote_history } } });
  } catch (err) { next(err); }
});

// Check voter roll
router.get('/roll', async (req, res, next) => {
  try {
    const { cnic, voter_id } = req.query;
    if (!cnic && !voter_id) return res.status(400).json({ success: false, message: 'CNIC or Voter ID required' });
    let where = 'status != "SUSPENDED"'; const params = [];
    if (cnic)     { where += ' AND cnic = ?';     params.push(cnic); }
    if (voter_id) { where += ' AND voter_id = ?'; params.push(voter_id); }
    const [voter] = await db.query_safe(
      `SELECT name, voter_id, province, city, c.name as constituency, c.code, ps.name as polling_station
       FROM users u LEFT JOIN constituencies c ON u.constituency_id = c.id
       LEFT JOIN polling_stations ps ON u.polling_station_id = ps.id
       WHERE ${where}`, params
    );
    if (!voter) return res.status(404).json({ success: false, message: 'Voter not found in roll', message_ur: 'ووٹر رول میں نہیں ملا' });
    res.json({ success: true, data: { voter } });
  } catch (err) { next(err); }
});

module.exports = router;
