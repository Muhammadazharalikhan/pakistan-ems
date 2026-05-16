const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { createAuditEvent } = require('../middleware/auditMiddleware');

// ─── FILE COMPLAINT ────────────────────────────────────────────────────────
exports.fileComplaint = async (req, res, next) => {
  const { election_id, constituency_id, category, subject, description, description_ur, against_user_id } = req.body;
  try {
    const trackingId = `ECP-${Date.now()}-${Math.random().toString(36).substr(2, 5).toUpperCase()}`;
    const documents = req.files ? req.files.map(f => f.filename) : [];

    await db.query_safe(
      `INSERT INTO complaints (tracking_id, filed_by, election_id, constituency_id, category,
        subject, description, description_ur, against_user_id, documents, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,'PENDING')`,
      [trackingId, req.user.id, election_id, constituency_id, category,
       subject, description, description_ur, against_user_id, JSON.stringify(documents)]
    );
    await createAuditEvent(req.user.id, 'COMPLAINT_FILED', 'complaint', trackingId, { category, subject });

    res.status(201).json({
      success: true,
      message: 'Complaint filed successfully.',
      message_ur: 'شکایت کامیابی سے درج کر دی گئی',
      data: { tracking_id: trackingId }
    });
  } catch (err) { next(err); }
};

// ─── GET ALL COMPLAINTS ────────────────────────────────────────────────────
exports.getAllComplaints = async (req, res, next) => {
  try {
    const { status, category, election_id, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    let where = ['1=1'];
    const params = [];

    // Non-admin users see only their own complaints
    if (!['ADMIN', 'RETURNING_OFFICER', 'OBSERVER'].includes(req.user.role)) {
      where.push('c.filed_by = ?'); params.push(req.user.id);
    }
    if (status)      { where.push('c.status = ?');      params.push(status); }
    if (category)    { where.push('c.category = ?');    params.push(category); }
    if (election_id) { where.push('c.election_id = ?'); params.push(election_id); }

    const complaints = await db.query_safe(
      `SELECT c.*, u.name as filed_by_name, e.title as election_title, con.name as constituency_name,
              a.name as assigned_to_name
       FROM complaints c
       JOIN users u ON c.filed_by = u.id
       LEFT JOIN elections e ON c.election_id = e.id
       LEFT JOIN constituencies con ON c.constituency_id = con.id
       LEFT JOIN users a ON c.assigned_to = a.id
       WHERE ${where.join(' AND ')}
       ORDER BY c.created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    const [{ total }] = await db.query_safe(
      `SELECT COUNT(*) as total FROM complaints c WHERE ${where.join(' AND ')}`, params
    );

    res.status(200).json({ success: true, data: { complaints, pagination: { total, page: parseInt(page) } } });
  } catch (err) { next(err); }
};

// ─── UPDATE COMPLAINT STATUS ───────────────────────────────────────────────
exports.updateComplaint = async (req, res, next) => {
  const { status, resolution, resolution_ur, assigned_to } = req.body;
  try {
    await db.query_safe(
      `UPDATE complaints SET status = ?, resolution = ?, resolution_ur = ?, assigned_to = ?,
        resolved_by = ?, resolved_at = ${status === 'RESOLVED' ? 'NOW()' : 'NULL'}, updated_at = NOW()
       WHERE tracking_id = ?`,
      [status, resolution, resolution_ur, assigned_to, req.user.id, req.params.trackingId]
    );
    await createAuditEvent(req.user.id, 'COMPLAINT_UPDATED', 'complaint', req.params.trackingId, { status, resolution });
    res.status(200).json({ success: true, message: 'Complaint updated.' });
  } catch (err) { next(err); }
};

// ─── GET COMPLAINT BY TRACKING ID ─────────────────────────────────────────
exports.getComplaintByTracking = async (req, res, next) => {
  try {
    const [complaint] = await db.query_safe(
      `SELECT c.*, u.name as filed_by_name, e.title as election_title, con.name as constituency_name
       FROM complaints c
       JOIN users u ON c.filed_by = u.id
       LEFT JOIN elections e ON c.election_id = e.id
       LEFT JOIN constituencies con ON c.constituency_id = con.id
       WHERE c.tracking_id = ?`, [req.params.trackingId]
    );
    if (!complaint) return next(new AppError('Complaint not found.', 404));
    res.status(200).json({ success: true, data: { complaint } });
  } catch (err) { next(err); }
};

// ─── ADMIN DASHBOARD STATS ─────────────────────────────────────────────────
exports.getDashboardStats = async (req, res, next) => {
  try {
    const [userStats] = await db.query_safe(
      `SELECT COUNT(*) as total, SUM(status='ACTIVE') as active, SUM(status='PENDING_VERIFICATION') as pending,
              SUM(nadra_verified=1) as nadra_verified, SUM(is_overseas=1) as overseas
       FROM users WHERE is_deleted = 0`
    );
    const [electionStats] = await db.query_safe(
      `SELECT COUNT(*) as total, SUM(status='VOTING_OPEN') as active, SUM(status='RESULTS_PUBLISHED') as completed
       FROM elections WHERE is_deleted = 0`
    );
    const [voteStats] = await db.query_safe('SELECT COUNT(*) as total_votes FROM votes');
    const [complaintStats] = await db.query_safe(
      `SELECT COUNT(*) as total, SUM(status='PENDING') as pending, SUM(status='RESOLVED') as resolved FROM complaints`
    );
    const recentActivity = await db.query_safe(
      `SELECT action, entity_type, created_at FROM audit_events ORDER BY created_at DESC LIMIT 10`
    );

    res.status(200).json({
      success: true,
      data: {
        users: userStats,
        elections: electionStats,
        votes: voteStats,
        complaints: complaintStats,
        recent_activity: recentActivity,
      }
    });
  } catch (err) { next(err); }
};
