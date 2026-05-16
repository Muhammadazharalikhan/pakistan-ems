const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const votingController = require('../controllers/votingController');
const { protect, restrictTo, verifyNotVoted } = require('../middleware/authMiddleware');

router.post('/cast',
  protect,
  restrictTo('VOTER'),
  verifyNotVoted,
  votingController.castVote
);

router.get('/status/:election_id',    protect, votingController.getVoterStatus);
router.get('/verify/:receipt_hash',   protect, votingController.verifyReceipt);
router.get('/results/:election_id',            votingController.getLiveResults);
router.get('/summary/:election_id',            votingController.getElectionSummary);

module.exports = router;
