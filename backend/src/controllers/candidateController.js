const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { createAuditEvent } = require('../middleware/auditMiddleware');
const { sendEmail } = require('../utils/emailService');
const path = require('path');

// ─── REGISTER CANDIDATE ────────────────────────────────────────────────────
exports.registerCandidate = async (req, res, next) => {
  const {
    election_id, constituency_id, party_id, symbol,
    education, profession, assets_declared, manifesto, manifesto_ur,
    criminal_record_declaration, tax_filer_declaration
  } = req.body;

  try {
    // User must be active & NADRA verified
    const [user] = await db.query_safe(
      'SELECT * FROM users WHERE id = ? AND status = "ACTIVE" AND nadra_verified = 1', [req.user.id]
    );
    if (!user) return next(new AppError('You must be NADRA-verified to register as candidate.', 403));

    // Check age requirement (25+ for NA, 25+ for PA)
    const age = Math.floor((new Date() - new Date(user.date_of_birth)) / (365.25 * 24 * 60 * 60 * 1000));
    if (age < 25) return next(new AppError('Must be at least 25 years old to register as candidate.', 400));

    // Check nomination period
    const [election] = await db.query_safe(
      'SELECT * FROM elections WHERE id = ? AND status IN ("SCHEDULED","NOMINATION_OPEN")', [election_id]
    );
    if (!election) return next(new AppError('Election not accepting nominations.', 400));

    const now = new Date();
    if (now < new Date(election.nomination_start) || now > new Date(election.nomination_end)) {
      return next(new AppError('Nomination period is not currently open.', 400, 'نامزدگی کا وقت نہیں ہے'));
    }

    // Check duplicate nomination
    const [existing] = await db.query_safe(
      'SELECT id FROM candidates WHERE user_id = ? AND election_id = ? AND constituency_id = ?',
      [req.user.id, election_id, constituency_id]
    );
    if (existing) return next(new AppError('You have already registered for this election in this constituency.', 409));

    // Handle document upload
    const documents = req.files ? req.files.map(f => f.filename) : [];

    const [result] = await db.query_safe(
      `INSERT INTO candidates (user_id, election_id, constituency_id, party_id, name, name_ur,
        cnic, symbol, education, profession, assets_declared, manifesto, manifesto_ur,
        criminal_record_declaration, tax_filer_declaration, documents, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'PENDING')`,
      [req.user.id, election_id, constituency_id, party_id, user.name, user.name_ur,
       user.cnic, symbol, education, profession, assets_declared, manifesto, manifesto_ur,
       criminal_record_declaration, tax_filer_declaration, JSON.stringify(documents)]
    );

    await createAuditEvent(req.user.id, 'CANDIDATE_REGISTERED', 'candidate', result.insertId, { election_id, constituency_id });

    res.status(201).json({
      success: true,
      message: 'Candidate registration submitted. Awaiting Returning Officer approval.',
      message_ur: 'امیدوار رجسٹریشن جمع کر دی گئی۔ ریٹرننگ افسر کی منظوری کا انتظار ہے۔',
      data: { candidate_id: result.insertId }
    });
  } catch (err) { next(err); }
};

// ─── GET ALL CANDIDATES ────────────────────────────────────────────────────
exports.getAllCandidates = async (req, res, next) => {
  try {
    const { election_id, constituency_id, status, party_id, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    let where = ['c.is_deleted = 0'];
    const params = [];

    if (election_id)     { where.push('c.election_id = ?');     params.push(election_id); }
    if (constituency_id) { where.push('c.constituency_id = ?'); params.push(constituency_id); }
    if (status)          { where.push('c.status = ?');          params.push(status); }
    if (party_id)        { where.push('c.party_id = ?');        params.push(party_id); }

    const candidates = await db.query_safe(
      `SELECT c.id, c.name, c.name_ur, c.cnic, c.symbol, c.photo_url, c.status,
              c.education, c.profession, c.manifesto, c.manifesto_ur,
              p.name as party_name, p.name_ur as party_name_ur, p.logo_url as party_logo, p.color as party_color,
              con.name as constituency_name, con.code, con.assembly_type,
              e.title as election_title, e.election_date,
              COALESCE(vt.vote_count, 0) as vote_count
       FROM candidates c
       LEFT JOIN political_parties p ON c.party_id = p.id
       JOIN constituencies con ON c.constituency_id = con.id
       JOIN elections e ON c.election_id = e.id
       LEFT JOIN vote_tallies vt ON c.id = vt.candidate_id AND c.election_id = vt.election_id
       WHERE ${where.join(' AND ')}
       ORDER BY c.name ASC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    const [{ total }] = await db.query_safe(
      `SELECT COUNT(*) as total FROM candidates c WHERE ${where.join(' AND ')}`, params
    );

    res.status(200).json({ success: true, data: { candidates, pagination: { total, page: parseInt(page), limit: parseInt(limit) } } });
  } catch (err) { next(err); }
};

// ─── APPROVE / REJECT CANDIDATE ────────────────────────────────────────────
exports.updateCandidateStatus = async (req, res, next) => {
  const { status, reason } = req.body;
  const validStatuses = ['APPROVED', 'REJECTED', 'DISQUALIFIED'];
  if (!validStatuses.includes(status)) return next(new AppError('Invalid status.', 400));

  try {
    const [candidate] = await db.query_safe(
      `SELECT c.*, u.email, u.name FROM candidates c JOIN users u ON c.user_id = u.id WHERE c.id = ?`,
      [req.params.id]
    );
    if (!candidate) return next(new AppError('Candidate not found.', 404));

    await db.query_safe(
      'UPDATE candidates SET status = ?, rejection_reason = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?',
      [status, reason || null, req.user.id, req.params.id]
    );

    // Notify candidate by email
    await sendEmail(candidate.email, 'candidateApproval', { name: candidate.name, status, reason });
    await createAuditEvent(req.user.id, `CANDIDATE_${status}`, 'candidate', req.params.id, { reason });

    res.status(200).json({
      success: true,
      message: `Candidate ${status.toLowerCase()} successfully.`,
      message_ur: `امیدوار کو ${status === 'APPROVED' ? 'منظور' : 'مسترد'} کر دیا گیا`
    });
  } catch (err) { next(err); }
};

// ─── GET CANDIDATE PROFILE ─────────────────────────────────────────────────
exports.getCandidateProfile = async (req, res, next) => {
  try {
    const [candidate] = await db.query_safe(
      `SELECT c.*, p.name as party_name, p.name_ur as party_name_ur, p.logo_url, p.color,
              con.name as constituency_name, con.code, con.assembly_type, con.province,
              e.title as election_title, e.election_date, e.status as election_status,
              COALESCE(vt.vote_count, 0) as vote_count
       FROM candidates c
       LEFT JOIN political_parties p ON c.party_id = p.id
       JOIN constituencies con ON c.constituency_id = con.id
       JOIN elections e ON c.election_id = e.id
       LEFT JOIN vote_tallies vt ON c.id = vt.candidate_id
       WHERE c.id = ?`, [req.params.id]
    );
    if (!candidate) return next(new AppError('Candidate not found.', 404));
    res.status(200).json({ success: true, data: { candidate } });
  } catch (err) { next(err); }
};
