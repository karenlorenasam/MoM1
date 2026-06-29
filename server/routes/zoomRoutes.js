/**
 * Zoom Routes — handles OAuth flow, meeting connection, webhooks,
 * audio streaming ingest, and live notes.
 */
const express = require('express');
const router = express.Router();
const db = require('../config/db');
const zoomService = require('../services/zoomService');
const participantTracker = require('../services/participantTrackingService');
const transcriptionService = require('../services/transcriptionService');

// ─── OAuth ────────────────────────────────────────────────────────────────────
/** Redirect user to Zoom OAuth consent screen */
router.get('/auth', (req, res) => {
  const url = zoomService.getOAuthUrl();
  res.json({ authUrl: url });
});

/** Handle Zoom OAuth callback — exchange code for tokens */
router.get('/callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    if (!code) return res.status(400).json({ error: 'Missing authorization code' });

    const tokens = await zoomService.exchangeCodeForTokens(code);
    const userId = req.user?.id || 1; // replace with real auth when available
    zoomService.storeTokens(userId, tokens);

    // Redirect back to the connect page
    res.redirect(`${process.env.CLIENT_URL || 'http://localhost:5173'}/organizer/zoom-connect?authorized=true`);
  } catch (err) {
    console.error('[Zoom Callback] Error:', err.message);
    res.redirect(`${process.env.CLIENT_URL || 'http://localhost:5173'}/organizer/zoom-connect?error=auth_failed`);
  }
});

// ─── Meeting Connection ───────────────────────────────────────────────────────
/**
 * POST /api/zoom/connect
 * Connect to a Zoom meeting: create DB record, load roster, return SDK JWT.
 * Body: { meetingId, passcode, topic, userId }
 */
router.post('/connect', async (req, res) => {
  try {
    const { meetingId: zoomMeetingId, passcode, topic, userId } = req.body;
    if (!zoomMeetingId) return res.status(400).json({ error: 'meetingId is required' });

    const meetingTopic = topic || `Zoom Meeting ${zoomMeetingId}`;
    const now = new Date();
    const scheduledTime = now.toISOString();
    const dateOnly = now.toISOString().split('T')[0];            // e.g. 2026-05-27
    const timeOnly = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }); // e.g. 07:39 AM

    // Create or find existing meeting row
    let meetingRow;
    const existing = await db.query('SELECT * FROM meetings WHERE zoom_meeting_id = $1', [String(zoomMeetingId)]);
    if (existing.rows.length > 0) {
      meetingRow = existing.rows[0];
      await db.query('UPDATE meetings SET status = $1 WHERE id = $2', ['Live', meetingRow.id]);
      // Re-fetch to get updated row
      const refetch = await db.query('SELECT * FROM meetings WHERE id = $1', [meetingRow.id]);
      meetingRow = refetch.rows[0];
    } else {
      const ins = await db.query(
        `INSERT INTO meetings (title, date, time, scheduled_time, status, zoom_meeting_id, organizer_id, agenda)
         VALUES ($1, $2, $3, $4, 'Live', $5, $6, $7)`,
        [meetingTopic, dateOnly, timeOnly, scheduledTime, String(zoomMeetingId), userId || 1, 'Live Zoom Meeting']
      );
      // SQLite doesn't support RETURNING — fetch by insertId or zoom_meeting_id
      const insertedId = ins.insertId;
      let refetch;
      if (insertedId) {
        refetch = await db.query('SELECT * FROM meetings WHERE id = $1', [insertedId]);
      } else {
        refetch = await db.query('SELECT * FROM meetings WHERE zoom_meeting_id = $1 ORDER BY id DESC LIMIT 1', [String(zoomMeetingId)]);
      }
      meetingRow = refetch.rows[0];
    }

    if (!meetingRow) {
      return res.status(500).json({ error: 'Failed to create or retrieve meeting record.' });
    }

    // Load existing roster from DB
    await participantTracker.loadRosterFromDB(meetingRow.id);

    // Generate SDK JWT for browser SDK (may be null if no SDK keys)
    const sdkJwt = zoomService.generateSDKJwt(zoomMeetingId, 0);

    res.json({
      success: true,
      meeting: meetingRow,
      sdkJwt,
      message: 'Meeting connected successfully',
    });
  } catch (err) {
    console.error('[Zoom Connect] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Participant Info ─────────────────────────────────────────────────────────
/** GET /api/zoom/participants/:meetingId — fetch live roster from tracker */
router.get('/participants/:meetingId', async (req, res) => {
  try {
    const roster = participantTracker.getRoster(req.params.meetingId);
    res.json({ participants: roster });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Webhooks ─────────────────────────────────────────────────────────────────
/**
 * POST /api/zoom/webhooks
 * Receives Zoom webhook events (participant join/leave, active speaker, etc.)
 */
router.post('/webhooks', async (req, res) => {
  try {
    // Zoom URL validation challenge
    if (req.body.event === 'endpoint.url_validation') {
      const crypto = require('crypto');
      const hashForValidate = crypto
        .createHmac('sha256', process.env.ZOOM_WEBHOOK_SECRET || '')
        .update(req.body.payload.plainToken)
        .digest('hex');
      return res.json({ plainToken: req.body.payload.plainToken, encryptedToken: hashForValidate });
    }

    if (!zoomService.validateWebhook(req)) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const { eventType, meetingId, participant } = zoomService.parseWebhookEvent(req.body);
    const io = req.app.get('io');

    if (!meetingId) return res.sendStatus(200);

    // Resolve internal DB meeting id from zoom_meeting_id
    const meetingResult = await db.query('SELECT id FROM meetings WHERE zoom_meeting_id = $1', [String(meetingId)]);
    const dbMeetingId = meetingResult.rows[0]?.id;
    if (!dbMeetingId) return res.sendStatus(200);

    switch (eventType) {
      case 'meeting.participant_joined': {
        const entry = await participantTracker.participantJoined(dbMeetingId, {
          zoomUserId: participant.user_id || participant.id,
          displayName: participant.user_name || participant.name,
          email: participant.email,
          isHost: participant.is_host || false,
        });
        if (io) io.to(`meeting:${dbMeetingId}`).emit('participant_joined', entry);
        break;
      }
      case 'meeting.participant_left': {
        const entry = await participantTracker.participantLeft(dbMeetingId, participant.user_id || participant.id);
        if (io) io.to(`meeting:${dbMeetingId}`).emit('participant_left', entry);
        break;
      }
      case 'meeting.active_speaker': {
        const activeName = participantTracker.setActiveSpeaker(dbMeetingId, participant.user_id);
        if (io) io.to(`meeting:${dbMeetingId}`).emit('active_speaker', { zoomUserId: participant.user_id, name: activeName });
        break;
      }
      case 'meeting.ended': {
        await db.query('UPDATE meetings SET status = $1 WHERE id = $2', ['Completed', dbMeetingId]);
        if (io) io.to(`meeting:${dbMeetingId}`).emit('meeting_ended', { meetingId: dbMeetingId });
        participantTracker.clearRoster(dbMeetingId);
        break;
      }
    }

    res.sendStatus(200);
  } catch (err) {
    console.error('[Zoom Webhook] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Meeting Notes ────────────────────────────────────────────────────────────
/** GET /api/zoom/meetings/:id/notes */
router.get('/meetings/:id/notes', async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM meeting_notes WHERE meeting_id = $1 ORDER BY created_at ASC',
      [req.params.id]
    );
    res.json({ notes: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** POST /api/zoom/meetings/:id/notes — save/upsert live notes */
router.post('/meetings/:id/notes', async (req, res) => {
  try {
    const { content, author } = req.body;
    const result = await db.query(
      `INSERT INTO meeting_notes (meeting_id, content, author, created_at)
       VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
       ON CONFLICT (meeting_id) DO UPDATE SET content = $2, updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [req.params.id, content, author || 'AI Assistant']
    );
    res.json({ note: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
