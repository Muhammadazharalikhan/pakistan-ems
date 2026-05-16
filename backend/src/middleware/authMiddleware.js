const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { AppError } = require('./errorHandler');

/**
 * Protect routes - JWT authentication
 */
const protect = async (req, res, next) => {
  try {
    let token;

    if (req.headers.authorization?.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.jwt) {
      token = req.cookies.jwt;
    }

    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401, 'لاگ ان کریں'));
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Check if user still exists and is active
    const [user] = await db.query_safe(
      `SELECT id, name, email, cnic, role, status, two_factor_enabled, failed_login_attempts, account_locked_until
       FROM users WHERE id = ? AND is_deleted = 0`,
      [decoded.id]
    );

    if (!user) {
      return next(new AppError('User no longer exists.', 401));
    }

    // Check account lock
    if (user.account_locked_until && new Date(user.account_locked_until) > new Date()) {
      return next(new AppError('Account is locked. Please contact admin.', 403, 'اکاؤنٹ بند ہے'));
    }

    // Check if account is active
    if (user.status === 'SUSPENDED') {
      return next(new AppError('Account suspended. Contact ECP.', 403, 'اکاؤنٹ معطل ہے'));
    }

    // Check if token was issued before password change
    if (user.password_changed_at) {
      const changedAt = parseInt(new Date(user.password_changed_at).getTime() / 1000, 10);
      if (decoded.iat < changedAt) {
        return next(new AppError('Password changed recently. Please log in again.', 401));
      }
    }

    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid token. Please log in again.', 401));
    }
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Session expired. Please log in again.', 401));
    }
    next(err);
  }
};

/**
 * Restrict to specific roles
 */
const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new AppError(
        'You do not have permission to perform this action.',
        403,
        'آپ کو یہ کام کرنے کی اجازت نہیں ہے'
      ));
    }
    next();
  };
};

/**
 * Verify 2FA token
 */
const verify2FA = async (req, res, next) => {
  if (!req.user.two_factor_enabled) return next();

  const { totp_token } = req.body;
  if (!totp_token) {
    return next(new AppError('Two-factor authentication token required.', 403));
  }

  const speakeasy = require('speakeasy');
  const [secret] = await db.query_safe(
    'SELECT totp_secret FROM users WHERE id = ?', [req.user.id]
  );

  const verified = speakeasy.totp.verify({
    secret: secret.totp_secret,
    encoding: 'base32',
    token: totp_token,
    window: 2,
  });

  if (!verified) {
    return next(new AppError('Invalid 2FA token.', 401, 'غلط تصدیقی کوڈ'));
  }
  next();
};

/**
 * Verify voter has not already voted in election
 */
const verifyNotVoted = async (req, res, next) => {
  const { election_id } = req.body || req.params;
  const hashedCnic = require('../utils/encryption').hashCNIC(req.user.cnic);

  const [existing] = await db.query_safe(
    `SELECT id FROM votes WHERE voter_cnic_hash = ? AND election_id = ?`,
    [hashedCnic, election_id]
  );

  if (existing) {
    return next(new AppError('You have already voted in this election.', 403, 'آپ اس الیکشن میں پہلے سے ووٹ دے چکے ہیں'));
  }
  next();
};

module.exports = { protect, restrictTo, verify2FA, verifyNotVoted };
