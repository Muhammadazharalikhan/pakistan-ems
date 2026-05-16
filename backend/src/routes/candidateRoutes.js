const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const candidateController = require('../controllers/candidateController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../../uploads/candidates')),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

router.get('/',        protect, candidateController.getAllCandidates);
router.get('/:id',     protect, candidateController.getCandidateProfile);
router.post('/',       protect, restrictTo('VOTER','CANDIDATE'), upload.array('documents', 10), candidateController.registerCandidate);
router.patch('/:id/status', protect, restrictTo('ADMIN','RETURNING_OFFICER'), candidateController.updateCandidateStatus);

module.exports = router;
