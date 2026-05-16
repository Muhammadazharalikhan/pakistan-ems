const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const speakeasy = require('speakeasy');
const qrcode = require('qrcode');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { sendEmail } = require('../utils/emailService');
const { hashCNIC, generateSecureToken } = require('../utils/encryption');
const { createAuditEvent } = require('../middleware/auditMiddleware');
const logger = require('../utils/logger');

// ─── Token Helpers ─────────────────────────────────────────────────────────

const signToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '7d' });

const signRefreshToken = (id) => jwt.sign({ id }, process.env.JWT_REFRESH_SECRET, { expiresIn: process.env.JWT_REFRESH_EXPIRE || '30d' });

const sendTokenResponse = (user, statusCode, res, message = 'Success') => {
  const token = signToken(user.id);
  const refreshToken = signRefreshToken(user.id);

  const cookieOptions = {
    expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
  };

  res.cookie('jwt', token, cookieOptions);
  res.cookie('refreshToken', refreshToken, { ...cookieOptions, expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) });

  const { password, totp_secret, ...safeUser } = user;

  res.status(statusCode).json({
    success: true,
    message,
    token,
    refreshToken,
    data: { user: safeUser },
  });
};

// ─── REGISTER ──────────────────────────────────────────────────────────────

exports.register = async (req, res, next) => {
  const {
    name, name_ur, email, password, cnic, phone, date_of_birth,
    gender, address, province, city, role = 'VOTER',
    is_overseas = false, overseas_country = null
  } = req.body;

  try {
    // Validate CNIC format (00000-0000000-0)
    const cnicRegex = /^\d{5}-\d{7}-\d{1}$/;
    if (!cnicRegex.test(cnic)) {
      return next(new AppError('Invalid CNIC format. Use: 00000-0000000-0', 400, 'غلط شناختی کارڈ نمبر'));
    }

    // Check existing user
    const existing = await db.query_safe(
      'SELECT id FROM users WHERE email = ? OR cnic = ?', [email, cnic]
    );
    if (existing.length > 0) {
      return next(new AppError('User with this email or CNIC already exists.', 409, 'یہ ای میل یا شناختی کارڈ پہلے سے رجسٹرڈ ہے'));
    }

    const hashedPassword = await bcrypt.hash(password, parseInt(process.env.BCRYPT_ROUNDS) || 12);
    const voterId = `${process.env.ECP_REG_NUMBER_PREFIX || 'ECP'}-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    const emailVerifyToken = generateSecureToken();

    await db.query_safe(
      `INSERT INTO users (name, name_ur, email, password, cnic, phone, date_of_birth, gender,
        address, province, city, role, voter_id, email_verify_token, is_overseas, overseas_country, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [name, name_ur, email, hashedPassword, cnic, phone, date_of_birth, gender,
       address, province, city, role, voterId, emailVerifyToken, is_overseas, overseas_country, 'PENDING_VERIFICATION']
    );

    // Send welcome + verification email
    await sendEmail(email, 'welcome', { name, cnic });

    await createAuditEvent(null, 'USER_REGISTERED', 'user', cnic, { email, role });

    res.status(201).json({
      success: true,
      message: 'Registration successful. NADRA verification is in progress.',
      message_ur: 'رجسٹریشن کامیاب۔ نادرا تصدیق جاری ہے۔',
      data: { voter_id: voterId },
    });
  } catch (err) {
    next(err);
  }
};

// ─── LOGIN ─────────────────────────────────────────────────────────────────

exports.login = async (req, res, next) => {
  const { email, password, totp_token } = req.body;

  try {
    if (!email || !password) {
      return next(new AppError('Please provide email and password.', 400, 'ای میل اور پاس ورڈ درج کریں'));
    }

    const [user] = await db.query_safe(
      `SELECT * FROM users WHERE email = ? AND is_deleted = 0`, [email]
    );

    if (!user) return next(new AppError('Invalid credentials.', 401, 'غلط معلومات'));

    // Check account lock
    if (user.account_locked_until && new Date(user.account_locked_until) > new Date()) {
      return next(new AppError('Account locked due to too many failed attempts. Contact admin.', 423, 'اکاؤنٹ بند ہے'));
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      const attempts = (user.failed_login_attempts || 0) + 1;
      const lockUntil = attempts >= 5 ? new Date(Date.now() + 30 * 60 * 1000) : null;

      await db.query_safe(
        'UPDATE users SET failed_login_attempts = ?, account_locked_until = ? WHERE id = ?',
        [attempts, lockUntil, user.id]
      );
      await createAuditEvent(user.id, 'LOGIN_FAILED', 'user', user.id, { attempts, ip: req.ip });
      return next(new AppError(`Invalid credentials. ${5 - attempts} attempts remaining.`, 401, 'غلط معلومات'));
    }

    if (user.status === 'SUSPENDED') {
      return next(new AppError('Account suspended. Contact ECP.', 403, 'اکاؤنٹ معطل ہے'));
    }

    // 2FA check
    if (user.two_factor_enabled) {
      if (!totp_token) {
        return res.status(200).json({
          success: true,
          requires_2fa: true,
          message: 'Please provide your 2FA token.',
          temp_token: jwt.sign({ id: user.id, step: '2fa' }, process.env.JWT_SECRET, { expiresIn: '5m' }),
        });
      }

      const verified = speakeasy.totp.verify({
        secret: user.totp_secret,
        encoding: 'base32',
        token: totp_token,
        window: 2,
      });

      if (!verified) return next(new AppError('Invalid 2FA code.', 401, 'غلط تصدیقی کوڈ'));
    }

    // Reset failed attempts
    await db.query_safe(
      'UPDATE users SET failed_login_attempts = 0, account_locked_until = NULL, last_login = NOW() WHERE id = ?',
      [user.id]
    );

    await createAuditEvent(user.id, 'LOGIN_SUCCESS', 'user', user.id, { ip: req.ip, role: user.role });
    sendTokenResponse(user, 200, res, 'Login successful. Welcome back!');
  } catch (err) {
    next(err);
  }
};

// ─── LOGOUT ────────────────────────────────────────────────────────────────

exports.logout = async (req, res, next) => {
  res.cookie('jwt', 'logged_out', { expires: new Date(Date.now() + 1000), httpOnly: true });
  res.cookie('refreshToken', 'logged_out', { expires: new Date(Date.now() + 1000), httpOnly: true });

  await createAuditEvent(req.user?.id, 'LOGOUT', 'user', req.user?.id, { ip: req.ip });

  res.status(200).json({ success: true, message: 'Logged out successfully.', message_ur: 'کامیابی سے لاگ آؤٹ ہو گئے' });
};

// ─── SETUP 2FA ─────────────────────────────────────────────────────────────

exports.setup2FA = async (req, res, next) => {
  try {
    const secret = speakeasy.generateSecret({
      name: `PakistanEMS (${req.user.email})`,
      issuer: process.env.TOTP_ISSUER || 'PakistanEMS',
    });

    await db.query_safe(
      'UPDATE users SET totp_secret = ? WHERE id = ?',
      [secret.base32, req.user.id]
    );

    const qrCodeUrl = await qrcode.toDataURL(secret.otpauth_url);

    res.status(200).json({
      success: true,
      message: '2FA setup initiated. Scan QR code with your authenticator app.',
      data: { qr_code: qrCodeUrl, secret: secret.base32 },
    });
  } catch (err) {
    next(err);
  }
};

// ─── VERIFY & ENABLE 2FA ───────────────────────────────────────────────────

exports.verify2FA = async (req, res, next) => {
  try {
    const { token } = req.body;
    const [user] = await db.query_safe('SELECT totp_secret FROM users WHERE id = ?', [req.user.id]);

    const verified = speakeasy.totp.verify({
      secret: user.totp_secret,
      encoding: 'base32',
      token,
      window: 2,
    });

    if (!verified) return next(new AppError('Invalid verification code.', 400, 'غلط تصدیقی کوڈ'));

    await db.query_safe('UPDATE users SET two_factor_enabled = 1 WHERE id = ?', [req.user.id]);
    await createAuditEvent(req.user.id, '2FA_ENABLED', 'user', req.user.id, {});

    res.status(200).json({ success: true, message: '2FA enabled successfully.', message_ur: '2FA کامیابی سے فعال ہو گئی' });
  } catch (err) {
    next(err);
  }
};

// ─── FORGOT PASSWORD ───────────────────────────────────────────────────────

exports.forgotPassword = async (req, res, next) => {
  const { email } = req.body;
  try {
    const [user] = await db.query_safe('SELECT id, name FROM users WHERE email = ?', [email]);
    if (!user) {
      return res.status(200).json({ success: true, message: 'If account exists, reset email sent.' });
    }

    const resetToken = generateSecureToken();
    const resetExpiry = new Date(Date.now() + 10 * 60 * 1000); // 10 min
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    await db.query_safe(
      'UPDATE users SET password_reset_token = ?, password_reset_expires = ?, password_reset_otp = ? WHERE id = ?',
      [resetToken, resetExpiry, await bcrypt.hash(otp, 8), user.id]
    );

    await sendEmail(email, 'otpVerification', { otp, purpose: 'Password Reset' });
    await createAuditEvent(user.id, 'PASSWORD_RESET_REQUESTED', 'user', user.id, { email });

    res.status(200).json({ success: true, message: 'Password reset OTP sent to your email.', message_ur: 'پاس ورڈ ری سیٹ کوڈ آپ کی ای میل پر بھیج دیا گیا' });
  } catch (err) {
    next(err);
  }
};

// ─── RESET PASSWORD ────────────────────────────────────────────────────────

exports.resetPassword = async (req, res, next) => {
  const { email, otp, new_password } = req.body;
  try {
    const [user] = await db.query_safe(
      'SELECT id, password_reset_otp, password_reset_expires FROM users WHERE email = ?',
      [email]
    );

    if (!user || !user.password_reset_expires || new Date(user.password_reset_expires) < new Date()) {
      return next(new AppError('Reset token expired. Please request again.', 400, 'ری سیٹ ٹوکن ختم ہو گیا'));
    }

    const isOtpValid = await bcrypt.compare(otp, user.password_reset_otp);
    if (!isOtpValid) return next(new AppError('Invalid OTP.', 400, 'غلط کوڈ'));

    const hashedPassword = await bcrypt.hash(new_password, parseInt(process.env.BCRYPT_ROUNDS) || 12);
    await db.query_safe(
      'UPDATE users SET password = ?, password_reset_token = NULL, password_reset_expires = NULL, password_reset_otp = NULL, password_changed_at = NOW() WHERE id = ?',
      [hashedPassword, user.id]
    );

    await createAuditEvent(user.id, 'PASSWORD_RESET_SUCCESS', 'user', user.id, {});
    res.status(200).json({ success: true, message: 'Password reset successful.', message_ur: 'پاس ورڈ کامیابی سے تبدیل ہو گیا' });
  } catch (err) {
    next(err);
  }
};

// ─── REFRESH TOKEN ─────────────────────────────────────────────────────────

exports.refreshToken = async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken || req.body.refreshToken;
    if (!token) return next(new AppError('No refresh token provided.', 401));

    const decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET);
    const [user] = await db.query_safe('SELECT id, role, status FROM users WHERE id = ?', [decoded.id]);

    if (!user) return next(new AppError('User not found.', 401));

    const newToken = signToken(user.id);
    res.status(200).json({ success: true, token: newToken });
  } catch (err) {
    next(new AppError('Invalid or expired refresh token.', 401));
  }
};

// ─── NADRA VERIFY ──────────────────────────────────────────────────────────

exports.nadraVerify = async (req, res, next) => {
  const { cnic } = req.body;
  try {
    // Simulate NADRA API call
    const nadraResult = await simulateNadraVerification(cnic);

    if (nadraResult.verified) {
      await db.query_safe(
        'UPDATE users SET nadra_verified = 1, status = "ACTIVE", nadra_verified_at = NOW() WHERE cnic = ?',
        [cnic]
      );
      await createAuditEvent(req.user?.id, 'NADRA_VERIFIED', 'user', cnic, nadraResult);
    }

    res.status(200).json({ success: true, data: nadraResult });
  } catch (err) {
    next(err);
  }
};

// NADRA Simulation (replace with real API in production)
const simulateNadraVerification = async (cnic) => {
  await new Promise(r => setTimeout(r, 500)); // simulate latency
  const isValid = /^\d{5}-\d{7}-\d{1}$/.test(cnic);
  return {
    verified: isValid,
    cnic,
    source: 'NADRA_SIMULATED',
    message: isValid ? 'CNIC verified successfully' : 'CNIC not found in NADRA database',
    timestamp: new Date().toISOString(),
  };
};
