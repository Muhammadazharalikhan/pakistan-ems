const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { createAuditEvent } = require('../middleware/auditMiddleware');

// ─── GET ALL ELECTIONS ─────────────────────────────────────────────────────
exports.getAllElections = async (req, res, next) => {
  try {
    const { status, type, province, page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;
    let where = ['e.is_deleted = 0'];
    const params = [];

    if (status) { where.push('e.status = ?'); params.push(status); }
    if (type)   { where.push('e.election_type = ?'); params.push(type); }
    if (province){ where.push('e.province = ?'); params.push(province); }

    const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const elections = await db.query_safe(
      `SELECT e.*, 
        COUNT(DISTINCT ec.id) as constituency_count,
        COUNT(DISTINCT c.id) as candidate_count,
        COUNT(DISTINCT v.id) as total_votes
       FROM elections e
       LEFT JOIN election_constituencies ec ON e.id = ec.election_id
       LEFT JOIN candidates c ON e.id = c.election_id AND c.status = 'APPROVED'
       LEFT JOIN votes v ON e.id = v.election_id
       ${whereClause}
       GROUP BY e.id
       ORDER BY e.election_date DESC
       LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), offset]
    );

    const [{ total }] = await db.query_safe(
      `SELECT COUNT(*) as total FROM elections e ${whereClause}`, params
    );

    res.status(200).json({
      success: true,
      data: { elections, pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / limit) } }
    });
  } catch (err) { next(err); }
};

// ─── GET SINGLE ELECTION ───────────────────────────────────────────────────
exports.getElection = async (req, res, next) => {
  try {
    const [election] = await db.query_safe(
      `SELECT e.*,
        JSON_ARRAYAGG(JSON_OBJECT('id', ps.id,'name',ps.name,'code',ps.code,'address',ps.address,'capacity',ps.capacity)) as polling_stations
       FROM elections e
       LEFT JOIN election_polling_stations eps ON e.id = eps.election_id
       LEFT JOIN polling_stations ps ON eps.station_id = ps.id
       WHERE e.id = ? AND e.is_deleted = 0
       GROUP BY e.id`, [req.params.id]
    );
    if (!election) return next(new AppError('Election not found.', 404, 'الیکشن نہیں ملا'));
    res.status(200).json({ success: true, data: { election } });
  } catch (err) { next(err); }
};

// ─── CREATE ELECTION ───────────────────────────────────────────────────────
exports.createElection = async (req, res, next) => {
  const {
    title, title_ur, election_type, election_date, nomination_start,
    nomination_end, campaigning_start, campaigning_end, voting_start,
    voting_end, result_announcement, province, description, description_ur,
    constituency_ids, polling_station_ids
  } = req.body;

  try {
    await db.transaction(async (conn) => {
      const [result] = await conn.execute(
        `INSERT INTO elections (title, title_ur, election_type, election_date, nomination_start,
          nomination_end, campaigning_start, campaigning_end, voting_start, voting_end,
          result_announcement, province, description, description_ur, status, created_by)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'SCHEDULED',?)`,
        [title, title_ur, election_type, election_date, nomination_start,
         nomination_end, campaigning_start, campaigning_end, voting_start,
         voting_end, result_announcement, province, description, description_ur, req.user.id]
      );
      const electionId = result.insertId;

      // Attach constituencies
      if (constituency_ids?.length) {
        for (const cid of constituency_ids) {
          await conn.execute('INSERT INTO election_constituencies (election_id, constituency_id) VALUES (?,?)', [electionId, cid]);
        }
      }
      // Attach polling stations
      if (polling_station_ids?.length) {
        for (const sid of polling_station_ids) {
          await conn.execute('INSERT INTO election_polling_stations (election_id, station_id) VALUES (?,?)', [electionId, sid]);
        }
      }

      await createAuditEvent(req.user.id, 'ELECTION_CREATED', 'election', electionId, { title, election_type });
    });

    res.status(201).json({ success: true, message: 'Election created successfully.', message_ur: 'الیکشن کامیابی سے بنایا گیا' });
  } catch (err) { next(err); }
};

// ─── UPDATE ELECTION ───────────────────────────────────────────────────────
exports.updateElection = async (req, res, next) => {
  try {
    const allowed = ['title','title_ur','election_date','status','description','description_ur','voting_start','voting_end'];
    const updates = {};
    allowed.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });

    if (!Object.keys(updates).length) return next(new AppError('No valid fields to update.', 400));

    const setClause = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    await db.query_safe(
      `UPDATE elections SET ${setClause}, updated_at = NOW() WHERE id = ?`,
      [...Object.values(updates), req.params.id]
    );
    await createAuditEvent(req.user.id, 'ELECTION_UPDATED', 'election', req.params.id, updates);
    res.status(200).json({ success: true, message: 'Election updated.' });
  } catch (err) { next(err); }
};

// ─── PUBLISH RESULTS ───────────────────────────────────────────────────────
exports.publishResults = async (req, res, next) => {
  try {
    const [election] = await db.query_safe('SELECT * FROM elections WHERE id = ?', [req.params.id]);
    if (!election) return next(new AppError('Election not found.', 404));
    if (election.status !== 'VOTING_CLOSED') return next(new AppError('Voting must be closed before publishing results.', 400));

    await db.query_safe('UPDATE elections SET status = "RESULTS_PUBLISHED", results_published_at = NOW() WHERE id = ?', [req.params.id]);

    // Emit real-time update
    const io = req.app.get('io');
    if (io) io.to(`election_${req.params.id}`).emit('results_published', { election_id: req.params.id });

    await createAuditEvent(req.user.id, 'RESULTS_PUBLISHED', 'election', req.params.id, {});
    res.status(200).json({ success: true, message: 'Results published successfully.', message_ur: 'نتائج کامیابی سے شائع کر دیے گئے' });
  } catch (err) { next(err); }
};

// ─── GET ELECTION SCHEDULE ─────────────────────────────────────────────────
exports.getSchedule = async (req, res, next) => {
  try {
    const elections = await db.query_safe(
      `SELECT id, title, title_ur, election_type, election_date, status, province,
              nomination_start, nomination_end, voting_start, voting_end, result_announcement
       FROM elections WHERE is_deleted = 0 ORDER BY election_date ASC`
    );
    res.status(200).json({ success: true, data: { schedule: elections } });
  } catch (err) { next(err); }
};
