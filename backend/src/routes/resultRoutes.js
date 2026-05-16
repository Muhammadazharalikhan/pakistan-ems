const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// Result routes (alias for voting results)
router.get('/election/:election_id',          require('../controllers/votingController').getLiveResults);
router.get('/election/:election_id/summary',  require('../controllers/votingController').getElectionSummary);
router.get('/verify/:receipt_hash',           require('../controllers/votingController').verifyReceipt);

// Form-45 / Form-47 results by constituency
router.get('/constituency/:constituency_id/election/:election_id', protect, async (req, res, next) => {
  try {
    const results = await db.query_safe(
      `SELECT c.name, c.name_ur, c.symbol, p.name as party_name, p.color,
              vt.vote_count,
              ROUND(vt.vote_count * 100.0 / NULLIF(SUM(vt.vote_count) OVER(PARTITION BY vt.constituency_id),0),2) as percentage
       FROM vote_tallies vt
       JOIN candidates c ON vt.candidate_id = c.id
       LEFT JOIN political_parties p ON c.party_id = p.id
       WHERE vt.election_id = ? AND vt.constituency_id = ?
       ORDER BY vt.vote_count DESC`,
      [req.params.election_id, req.params.constituency_id]
    );
    res.json({ success: true, data: { results } });
  } catch (err) { next(err); }
});

module.exports = router;
