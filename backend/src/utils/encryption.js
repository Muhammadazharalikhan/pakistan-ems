const crypto = require('crypto');

const ALGORITHM = 'aes-256-cbc';
const KEY = Buffer.from(process.env.VOTE_ENCRYPTION_KEY || 'your_32_char_vote_encryption_key!!', 'utf8').slice(0, 32);
const IV_LENGTH = 16;

/**
 * Encrypt vote data for anonymous ballot storage
 */
const encryptVote = (voteData) => {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  let encrypted = cipher.update(JSON.stringify(voteData), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return `${iv.toString('hex')}:${encrypted}`;
};

/**
 * Decrypt vote data (admin/audit only)
 */
const decryptVote = (encryptedData) => {
  const [ivHex, encrypted] = encryptedData.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return JSON.parse(decrypted);
};

/**
 * Generate a secure random token (for ballot receipts)
 */
const generateSecureToken = (length = 32) => {
  return crypto.randomBytes(length).toString('hex');
};

/**
 * Hash CNIC for anonymous storage
 */
const hashCNIC = (cnic) => {
  return crypto.createHmac('sha256', process.env.JWT_SECRET || 'secret')
    .update(cnic.replace(/-/g, ''))
    .digest('hex');
};

/**
 * Generate vote receipt hash (verifiable without revealing candidate)
 */
const generateVoteReceipt = (voterId, electionId, timestamp) => {
  const data = `${voterId}|${electionId}|${timestamp}|${crypto.randomBytes(16).toString('hex')}`;
  return crypto.createHash('sha256').update(data).digest('hex');
};

/**
 * Verify data integrity using HMAC
 */
const createHMAC = (data) => {
  return crypto.createHmac('sha256', process.env.JWT_SECRET || 'secret')
    .update(JSON.stringify(data))
    .digest('hex');
};

const verifyHMAC = (data, hmac) => {
  const expected = createHMAC(data);
  return crypto.timingSafeEqual(Buffer.from(hmac, 'hex'), Buffer.from(expected, 'hex'));
};

module.exports = { encryptVote, decryptVote, generateSecureToken, hashCNIC, generateVoteReceipt, createHMAC, verifyHMAC };
