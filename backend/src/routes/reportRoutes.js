const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// Reports: voter turnout by constituency
router.get('/turnout', protect, restrictTo('ADMIN','RETURNING_OFFICER','OBSERVER'), async (req, res, next) => {
  try {
    const { election_id } = req.query;
    const data = await db.query_safe(
      `SELECT con.name, con.code, con.assembly_type, con.province,
              COUNT(DISTINCT u.id) as registered_voters,
              COALESCE(SUM(vt.vote_count),0) as votes_cast,
              ROUND(COALESCE(SUM(vt.vote_count),0)*100.0/NULLIF(COUNT(DISTINCT u.id),0),2) as turnout_pct
       FROM constituencies con
       LEFT JOIN users u ON u.constituency_id = con.id AND u.status = 'ACTIVE'
       LEFT JOIN vote_tallies vt ON vt.constituency_id = con.id AND vt.election_id = ?
       GROUP BY con.id ORDER BY con.code`, [election_id]
    );
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

// Reports: party performance
router.get('/parties', protect, restrictTo('ADMIN','OBSERVER'), async (req, res, next) => {
  try {
    const { election_id } = req.query;
    const data = await db.query_safe(
      `SELECT p.name, p.name_ur, p.abbreviation, p.color,
              SUM(vt.vote_count) as total_votes,
              COUNT(DISTINCT vt.constituency_id) as constituencies_contested,
              SUM(CASE WHEN vt.vote_count = (
                SELECT MAX(v2.vote_count) FROM vote_tallies v2 WHERE v2.constituency_id = vt.constituency_id AND v2.election_id = vt.election_id
              ) THEN 1 ELSE 0 END) as seats_won
       FROM vote_tallies vt
       JOIN candidates c ON vt.candidate_id = c.id
       JOIN political_parties p ON c.party_id = p.id
       WHERE vt.election_id = ?
       GROUP BY p.id ORDER BY seats_won DESC, total_votes DESC`, [election_id]
    );
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

// Reports: gender participation
router.get('/gender', protect, restrictTo('ADMIN','OBSERVER'), async (req, res, next) => {
  try {
    const data = await db.query_safe(
      `SELECT gender, COUNT(*) as count FROM users WHERE status = 'ACTIVE' AND is_deleted = 0 GROUP BY gender`
    );
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

// Reports: overseas voters
router.get('/overseas', protect, restrictTo('ADMIN'), async (req, res, next) => {
  try {
    const data = await db.query_safe(
      `SELECT overseas_country, COUNT(*) as count FROM users WHERE is_overseas = 1 AND status = 'ACTIVE' GROUP BY overseas_country ORDER BY count DESC`
    );
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

module.exports = router;
