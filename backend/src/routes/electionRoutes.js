const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const electionController = require('../controllers/electionController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

router.get('/',           protect, electionController.getAllElections);
router.get('/schedule',            electionController.getSchedule);
router.get('/:id',        protect, electionController.getElection);
router.post('/',          protect, restrictTo('ADMIN'), electionController.createElection);
router.patch('/:id',      protect, restrictTo('ADMIN'), electionController.updateElection);
router.post('/:id/publish-results', protect, restrictTo('ADMIN'), electionController.publishResults);

module.exports = router;
