const express = require('express');
const router = express.Router();
const { body, param } = require('express-validator');
const authController = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const validateRegister = [
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
  body('password').isLength({ min: 8 }).matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/)
    .withMessage('Password must be 8+ chars with uppercase, lowercase, number & special char'),
  body('cnic').matches(/^\d{5}-\d{7}-\d{1}$/).withMessage('CNIC format: 00000-0000000-0'),
  body('phone').matches(/^(\+92|0)?[0-9]{10}$/).withMessage('Valid Pakistani phone required'),
  body('date_of_birth').isDate().withMessage('Valid date of birth required'),
  body('gender').isIn(['MALE','FEMALE','OTHER']).withMessage('Invalid gender'),
  body('province').notEmpty().withMessage('Province is required'),
];

const validateLogin = [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
];

router.post('/register', validateRegister, authController.register);
router.post('/login',    validateLogin,    authController.login);
router.post('/logout',   protect,          authController.logout);
router.post('/refresh-token',              authController.refreshToken);
router.post('/forgot-password', body('email').isEmail(), authController.forgotPassword);
router.post('/reset-password',  authController.resetPassword);
router.post('/setup-2fa',  protect, authController.setup2FA);
router.post('/verify-2fa', protect, body('token').isLength({ min: 6, max: 6 }), authController.verify2FA);
router.post('/nadra-verify', protect, body('cnic').matches(/^\d{5}-\d{7}-\d{1}$/), authController.nadraVerify);

module.exports = router;
