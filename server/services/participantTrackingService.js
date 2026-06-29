/**
 * ParticipantTrackingService
 * Maintains an in-memory roster of meeting participants keyed by meetingId.
 * Syncs events to DB and exposes state for socket broadcasts.
 */

const db = require('../config/db');
const prisma = require('../config/prisma');

// Map: meetingId -> Map(zoomUserId -> participantObject)
const rosterMap = new Map();

const getOrCreateRoster = (meetingId) => {
  if (!rosterMap.has(String(meetingId))) {
    rosterMap.set(String(meetingId), new Map());
  }
  return rosterMap.get(String(meetingId));
};

/**
 * Initialize roster from DB for a given meeting (for reconnections).
 */
const loadRosterFromDB = async (meetingId) => {
  const result = await db.query(
    'SELECT * FROM participants WHERE meeting_id = $1',
    [meetingId]
  );
  const roster = getOrCreateRoster(meetingId);
  result.rows.forEach(p => {
    roster.set(p.zoom_id || String(p.id), {
      id: p.id,
      zoomUserId: p.zoom_id || String(p.id),
      displayName: p.name,
      email: p.email,
      joinTime: p.join_time,
      leaveTime: p.leave_time,
      isHost: p.is_host || false,
      isSpeaking: false,
    });
  });
  return [...roster.values()];
};

/**
 * Record a participant joining. Upserts DB record.
 */
const participantJoined = async (meetingId, participant) => {
  const roster = getOrCreateRoster(meetingId);
  const joinTime = participant.joinTime || new Date().toISOString();

  const entry = {
    zoomUserId: participant.zoomUserId || participant.id,
    displayName: participant.displayName || participant.name || 'Unknown',
    email: participant.email || '',
    joinTime,
    leaveTime: null,
    isHost: participant.isHost || false,
    isSpeaking: false,
  };

  roster.set(entry.zoomUserId, entry);

  try {
    const existing = await db.query(
      'SELECT id FROM participants WHERE meeting_id = $1 AND zoom_id = $2',
      [meetingId, entry.zoomUserId]
    );
    if (existing.rows.length === 0) {
      const ins = await db.query(
        `INSERT INTO participants (meeting_id, zoom_id, name, email, join_time, attendance_status)
         VALUES ($1, $2, $3, $4, $5, 'Present')`,
        [meetingId, entry.zoomUserId, entry.displayName, entry.email, joinTime]
      );
      entry.id = ins.insertId || (ins.rows && ins.rows[0] ? ins.rows[0].id : null) || Date.now();
    } else {
      entry.id = existing.rows[0].id;
      await db.query(
        `UPDATE participants SET join_time = $1, attendance_status = 'Present', leave_time = NULL
         WHERE meeting_id = $2 AND zoom_id = $3`,
        [joinTime, meetingId, entry.zoomUserId]
      );
    }
  } catch (err) {
    console.error('[ParticipantTracking] DB error on join:', err.message);
  }

  // Dual-write to PostgreSQL via Prisma
  try {
    let meeting = await prisma.meeting.findUnique({ where: { sessionId: String(meetingId) } });
    if (!meeting) {
      meeting = await prisma.meeting.create({
        data: {
          sessionId: String(meetingId),
          title: `Meeting ${meetingId}`,
          status: 'Live'
        }
      });
    }

    await prisma.participant.create({
      data: {
        meetingId: String(meetingId),
        displayName: entry.displayName,
        joinedAt: new Date(joinTime)
      }
    });
    console.log(`[ParticipantTracking] Participant joined saved to PostgreSQL: ${entry.displayName}`);
  } catch (pgErr) {
    console.warn('[ParticipantTracking] Prisma PG join error:', pgErr.message);
  }

  return entry;
};

/**
 * Record a participant leaving. Updates DB record.
 */
const participantLeft = async (meetingId, zoomUserId) => {
  const roster = getOrCreateRoster(meetingId);
  const entry = roster.get(String(zoomUserId));
  const leaveTime = new Date().toISOString();

  if (entry) {
    entry.leaveTime = leaveTime;
    entry.isSpeaking = false;

    try {
      const joined = entry.joinTime ? new Date(entry.joinTime) : new Date();
      const duration = Math.round((new Date(leaveTime) - joined) / 60000);
      await db.query(
        `UPDATE participants SET leave_time = $1, duration = $2
         WHERE meeting_id = $3 AND zoom_id = $4`,
        [leaveTime, duration, meetingId, zoomUserId]
      );
    } catch (err) {
      console.error('[ParticipantTracking] DB error on leave:', err.message);
    }

    // Dual-write to PostgreSQL via Prisma
    try {
      await prisma.participant.updateMany({
        where: {
          meetingId: String(meetingId),
          displayName: entry.displayName,
          leftAt: null
        },
        data: {
          leftAt: new Date(leaveTime)
        }
      });
      console.log(`[ParticipantTracking] Participant left updated in PostgreSQL: ${entry.displayName}`);
    } catch (pgErr) {
      console.warn('[ParticipantTracking] Prisma PG leave error:', pgErr.message);
    }
  }

  return entry || { zoomUserId, leaveTime };
};

/**
 * Mark a participant as the active speaker, clear others.
 */
const setActiveSpeaker = (meetingId, zoomUserId) => {
  const roster = getOrCreateRoster(meetingId);
  let activeName = null;

  roster.forEach((p) => {
    p.isSpeaking = p.zoomUserId === String(zoomUserId);
    if (p.isSpeaking) activeName = p.displayName;
  });

  return activeName;
};

/**
 * Get the full current roster as an array.
 */
const getRoster = (meetingId) => {
  const roster = rosterMap.get(String(meetingId));
  return roster ? [...roster.values()] : [];
};

/**
 * Look up a participant's display name by their zoomUserId.
 */
const getDisplayName = (meetingId, zoomUserId) => {
  const roster = rosterMap.get(String(meetingId));
  if (!roster) return null;
  const p = roster.get(String(zoomUserId));
  return p ? p.displayName : null;
};

/**
 * Clear the in-memory roster for a meeting (on end).
 */
const clearRoster = (meetingId) => {
  rosterMap.delete(String(meetingId));
};

module.exports = {
  loadRosterFromDB,
  participantJoined,
  participantLeft,
  setActiveSpeaker,
  getRoster,
  getDisplayName,
  clearRoster,
};
