const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const complaintController = require('../controllers/complaintController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../../uploads/complaints')),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`)
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

router.get('/',   protect, complaintController.getAllComplaints);
router.post('/',  protect, upload.array('documents', 5), complaintController.fileComplaint);
router.get('/:trackingId',  protect, complaintController.getComplaintByTracking);
router.patch('/:trackingId', protect, restrictTo('ADMIN','RETURNING_OFFICER'), complaintController.updateComplaint);

// Admin dashboard
router.get('/admin/stats', protect, restrictTo('ADMIN'), complaintController.getDashboardStats);

module.exports = router;
