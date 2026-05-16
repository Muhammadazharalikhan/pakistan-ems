const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { encryptVote, hashCNIC, generateVoteReceipt } = require('../utils/encryption');
const { createAuditEvent } = require('../middleware/auditMiddleware');
const { sendEmail } = require('../utils/emailService');

// ─── CAST VOTE ─────────────────────────────────────────────────────────────
exports.castVote = async (req, res, next) => {
  const { election_id, candidate_id, constituency_id, polling_station_id } = req.body;

  try {
    await db.transaction(async (conn) => {
      // 1. Validate election is open
      const [[election]] = await conn.execute(
        `SELECT id, title, status, voting_start, voting_end FROM elections WHERE id = ?`, [election_id]
      );
      if (!election) throw new AppError('Election not found.', 404);
      if (election.status !== 'VOTING_OPEN') throw new AppError('Voting is not currently open.', 403, 'ووٹنگ ابھی کھلی نہیں ہے');

      const now = new Date();
      if (now < new Date(election.voting_start) || now > new Date(election.voting_end)) {
        throw new AppError('Voting period has not started or has ended.', 403, 'ووٹنگ کا وقت نہیں ہے');
      }

      // 2. Check voter is registered & verified
      const [[voter]] = await conn.execute(
        `SELECT id, cnic, status, nadra_verified, constituency_id FROM users WHERE id = ?`, [req.user.id]
      );
      if (!voter.nadra_verified) throw new AppError('NADRA verification required before voting.', 403, 'نادرا تصدیق ضروری ہے');
      if (voter.status !== 'ACTIVE') throw new AppError('Your account is not active.', 403);

      // 3. Verify voter belongs to this constituency
      if (voter.constituency_id && voter.constituency_id !== constituency_id) {
        throw new AppError('You are not registered in this constituency.', 403, 'آپ اس حلقے میں رجسٹرڈ نہیں ہیں');
      }

      // 4. Double-vote check (using anonymous CNIC hash)
      const cnicHash = hashCNIC(voter.cnic);
      const [[existingVote]] = await conn.execute(
        'SELECT id FROM votes WHERE voter_cnic_hash = ? AND election_id = ?', [cnicHash, election_id]
      );
      if (existingVote) throw new AppError('You have already voted in this election.', 403, 'آپ اس الیکشن میں پہلے سے ووٹ دے چکے ہیں');

      // 5. Validate candidate is approved & in constituency
      const [[candidate]] = await conn.execute(
        `SELECT c.id, c.name, c.constituency_id FROM candidates c WHERE c.id = ? AND c.election_id = ? AND c.status = 'APPROVED'`,
        [candidate_id, election_id]
      );
      if (!candidate) throw new AppError('Invalid candidate selection.', 400, 'غلط امیدوار انتخاب');

      // 6. Encrypt vote data (ballot anonymity)
      const timestamp = new Date().toISOString();
      const encryptedVote = encryptVote({
        candidate_id,
        election_id,
        constituency_id,
        timestamp,
        salt: Math.random().toString(36),
      });

      // 7. Generate receipt hash (verifiable but anonymous)
      const receiptHash = generateVoteReceipt(req.user.id, election_id, timestamp);

      // 8. Insert vote (anonymous – no direct voter ID link)
      await conn.execute(
        `INSERT INTO votes (election_id, constituency_id, candidate_id, voter_cnic_hash, 
          encrypted_ballot, receipt_hash, polling_station_id, voted_at)
         VALUES (?,?,?,?,?,?,?,NOW())`,
        [election_id, constituency_id, candidate_id, cnicHash, encryptedVote, receiptHash, polling_station_id]
      );

      // 9. Update vote tally atomically
      await conn.execute(
        `INSERT INTO vote_tallies (election_id, constituency_id, candidate_id, vote_count)
         VALUES (?,?,?,1)
         ON DUPLICATE KEY UPDATE vote_count = vote_count + 1`,
        [election_id, constituency_id, candidate_id]
      );

      // 10. Mark voter as voted (without linking to specific candidate)
      await conn.execute(
        `INSERT INTO voter_vote_status (user_id, election_id, voted_at, receipt_hash)
         VALUES (?,?,NOW(),?)`,
        [req.user.id, election_id, receiptHash]
      );

      // 11. Audit log
      await createAuditEvent(req.user.id, 'VOTE_CAST', 'vote', receiptHash, {
        election_id, constituency_id, polling_station_id
      });

      // 12. Send confirmation email (async, non-blocking)
      sendEmail(req.user.email, 'voteConfirmation', { receiptHash, electionName: election.title }).catch(() => {});

      // 13. Emit real-time update
      const io = req.app.get('io');
      if (io) {
        const [[tally]] = await conn.execute(
          'SELECT vote_count FROM vote_tallies WHERE election_id = ? AND candidate_id = ?',
          [election_id, candidate_id]
        );
        io.to(`election_${election_id}`).emit('vote_update', {
          election_id, candidate_id, constituency_id,
          vote_count: tally?.vote_count,
        });
      }

      return receiptHash;
    }).then(receiptHash => {
      res.status(201).json({
        success: true,
        message: 'Vote cast successfully. Thank you for participating!',
        message_ur: 'ووٹ کامیابی سے ڈال دیا گیا۔ شرکت کا شکریہ!',
        data: { receipt_hash: receiptHash },
      });
    });
  } catch (err) { next(err); }
};

// ─── VERIFY VOTE RECEIPT ───────────────────────────────────────────────────
exports.verifyReceipt = async (req, res, next) => {
  try {
    const { receipt_hash } = req.params;
    const [vote] = await db.query_safe(
      `SELECT v.receipt_hash, v.election_id, v.voted_at, e.title as election_title
       FROM votes v JOIN elections e ON v.election_id = e.id
       WHERE v.receipt_hash = ?`, [receipt_hash]
    );
    if (!vote) return next(new AppError('Receipt not found. Invalid hash.', 404, 'رسید نہیں ملی'));
    res.status(200).json({
      success: true,
      data: { valid: true, election: vote.election_title, voted_at: vote.voted_at }
    });
  } catch (err) { next(err); }
};

// ─── GET VOTER STATUS ──────────────────────────────────────────────────────
exports.getVoterStatus = async (req, res, next) => {
  try {
    const { election_id } = req.params;
    const [status] = await db.query_safe(
      'SELECT * FROM voter_vote_status WHERE user_id = ? AND election_id = ?',
      [req.user.id, election_id]
    );
    res.status(200).json({
      success: true,
      data: { has_voted: !!status, voted_at: status?.voted_at, receipt_hash: status?.receipt_hash }
    });
  } catch (err) { next(err); }
};

// ─── GET LIVE RESULTS ──────────────────────────────────────────────────────
exports.getLiveResults = async (req, res, next) => {
  try {
    const { election_id } = req.params;
    const { constituency_id } = req.query;

    let whereClause = 'WHERE vt.election_id = ?';
    const params = [election_id];
    if (constituency_id) { whereClause += ' AND vt.constituency_id = ?'; params.push(constituency_id); }

    const results = await db.query_safe(
      `SELECT 
        vt.candidate_id, vt.constituency_id, vt.vote_count,
        c.name as candidate_name, c.name_ur, c.symbol, c.photo_url,
        p.name as party_name, p.name_ur as party_name_ur, p.logo_url as party_logo,
        con.name as constituency_name, con.code as constituency_code,
        con.assembly_type,
        ROUND(vt.vote_count * 100.0 / NULLIF(SUM(vt.vote_count) OVER(PARTITION BY vt.constituency_id), 0), 2) as vote_percentage
       FROM vote_tallies vt
       JOIN candidates c ON vt.candidate_id = c.id
       LEFT JOIN political_parties p ON c.party_id = p.id
       JOIN constituencies con ON vt.constituency_id = con.id
       ${whereClause}
       ORDER BY vt.constituency_id, vt.vote_count DESC`,
      params
    );

    const [{ total_votes }] = await db.query_safe(
      'SELECT COALESCE(SUM(vote_count), 0) as total_votes FROM vote_tallies WHERE election_id = ?', [election_id]
    );

    res.status(200).json({
      success: true,
      data: { results, total_votes, last_updated: new Date().toISOString() }
    });
  } catch (err) { next(err); }
};

// ─── GET ELECTION SUMMARY ──────────────────────────────────────────────────
exports.getElectionSummary = async (req, res, next) => {
  try {
    const { election_id } = req.params;
    const winners = await db.query_safe(
      `SELECT 
        con.name as constituency, con.code, con.assembly_type,
        c.name as winner_name, c.name_ur as winner_name_ur, c.symbol,
        p.name as party_name,
        vt.vote_count as winning_votes,
        MAX(vt.vote_count) OVER(PARTITION BY vt.constituency_id) as max_votes
       FROM vote_tallies vt
       JOIN candidates c ON vt.candidate_id = c.id
       LEFT JOIN political_parties p ON c.party_id = p.id
       JOIN constituencies con ON vt.constituency_id = con.id
       WHERE vt.election_id = ?
         AND vt.vote_count = (SELECT MAX(v2.vote_count) FROM vote_tallies v2 WHERE v2.constituency_id = vt.constituency_id AND v2.election_id = ?)
       ORDER BY con.code`, [election_id, election_id]
    );

    const partySummary = await db.query_safe(
      `SELECT p.name, p.name_ur, p.logo_url, SUM(vt.vote_count) as total_votes, COUNT(*) as seats_won
       FROM vote_tallies vt
       JOIN candidates c ON vt.candidate_id = c.id
       JOIN political_parties p ON c.party_id = p.id
       WHERE vt.election_id = ?
         AND vt.vote_count = (SELECT MAX(v2.vote_count) FROM vote_tallies v2 WHERE v2.constituency_id = vt.constituency_id AND v2.election_id = ?)
       GROUP BY p.id ORDER BY seats_won DESC`, [election_id, election_id]
    );

    res.status(200).json({ success: true, data: { winners, party_summary: partySummary } });
  } catch (err) { next(err); }
};
