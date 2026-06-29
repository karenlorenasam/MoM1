const db = require('../config/db');
const prisma = require('../config/prisma');
const transcriptService = require('../services/transcriptService');

// GET /api/meetings
const getMeetings = async (req, res) => {
  try {
    const { search, department_id, status } = req.query;
    let queryText = `
      SELECT m.id, m.title, m.date, m.time, m.venue, m.agenda, m.status, m.organizer_id,
             d.name as department_name, u.name as organizer_name
      FROM meetings m
      LEFT JOIN departments d ON m.department_id = d.id
      LEFT JOIN users u ON m.organizer_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      queryText += ` AND (m.title LIKE ? OR m.agenda LIKE ?)`;
      params.push(`%${search}%`);
    }

    if (department_id) {
      params.push(parseInt(department_id));
      queryText += ` AND m.department_id = ?`;
    }

    if (status) {
      params.push(status);
      queryText += ` AND m.status = ?`;
    }

    queryText += ' ORDER BY m.date DESC, m.time DESC';

    const result = await db.query(queryText, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error in getMeetings:', error);
    res.status(500).json({ message: 'Error retrieving meetings list.', error: error.message });
  }
};

// GET /api/meetings/calendar
const getCalendarMeetings = async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, title, date, time, status, venue FROM meetings ORDER BY date ASC'
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error in getCalendarMeetings:', error);
    res.status(500).json({ message: 'Error fetching calendar details.', error: error.message });
  }
};

// GET /api/meetings/:id
const getMeetingById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query(
      `SELECT m.id, m.title, m.date, m.time, m.venue, m.agenda, m.status, m.organizer_id,
              d.name as department_name, u.name as organizer_name, m.department_id
       FROM meetings m
       LEFT JOIN departments d ON m.department_id = d.id
       LEFT JOIN users u ON m.organizer_id = u.id
       WHERE m.id = ?`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Meeting room not found.' });
    }

    const meeting = result.rows[0];

    // Fetch associated participants
    const participants = await db.query(
      `SELECT p.id, p.user_id, p.attendance_status, p.speaking_duration, u.name, u.email
       FROM participants p
       LEFT JOIN users u ON p.user_id = u.id
       WHERE p.meeting_id = ?`,
      [id]
    );

    meeting.participants = participants.rows;

    // Fetch any minutes detail
    const minutesRes = await db.query(
      'SELECT id, status, summary, decisions FROM minutes_of_meeting WHERE meeting_id = ?',
      [id]
    );
    const minutes = minutesRes.rows[0] || null;
    if (minutes && typeof minutes.decisions === 'string') {
      try { minutes.decisions = JSON.parse(minutes.decisions); } catch (e) {}
    }
    meeting.generatedMinutes = minutes;

    res.json(meeting);
  } catch (error) {
    console.error('Error in getMeetingById:', error);
    res.status(500).json({ message: 'Error retrieving meeting details.', error: error.message });
  }
};

// POST /api/meetings
const createMeeting = async (req, res) => {
  try {
    const { title, department_id, date, time, venue, agenda } = req.body;
    const organizerId = req.user.id;

    if (!title || !date || !time) {
      return res.status(400).json({ message: 'Title, date, and time are required.' });
    }

    const deptId = department_id ? parseInt(department_id) : null;

    const result = await db.query(
      `INSERT INTO meetings (title, department_id, date, time, venue, organizer_id, agenda, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [title.trim(), deptId, date, time, venue || 'Zoom', organizerId, agenda ? agenda.trim() : '', 'Scheduled']
    );

    const meetingId = result.insertId;

    // Auto add organizer as a Present participant
    await db.query(
      'INSERT INTO participants (meeting_id, user_id, attendance_status) VALUES (?, ?, ?)',
      [meetingId, organizerId, 'Present']
    );

    // Track Audit Log
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [organizerId, 'Create Meeting', `Organizer scheduled meeting: "${title}" (ID: ${meetingId})`]
    );

    res.status(201).json({ message: 'Meeting scheduled successfully.', meetingId });
  } catch (error) {
    console.error('Error in createMeeting:', error);
    res.status(500).json({ message: 'Error scheduling meeting.', error: error.message });
  }
};

// PUT /api/meetings/:id
const updateMeeting = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, department_id, date, time, venue, agenda, status, template_id } = req.body;

    const check = await db.query('SELECT id FROM meetings WHERE id = ?', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ message: 'Meeting not found.' });
    }

    const deptId = department_id ? parseInt(department_id) : null;

    await db.query(
      `UPDATE meetings 
       SET title = COALESCE(?, title),
           department_id = COALESCE(?, department_id),
           date = COALESCE(?, date),
           time = COALESCE(?, time),
           venue = COALESCE(?, venue),
           agenda = COALESCE(?, agenda),
           status = COALESCE(?, status),
           template_id = COALESCE(?, template_id)
       WHERE id = ?`,
      [title ? title.trim() : null, deptId, date, time, venue, agenda ? agenda.trim() : null, status, template_id, id]
    );

    // Track Audit Log
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'Update Meeting', `Meeting details updated for ID: ${id}`]
    );

    res.json({ message: 'Meeting details updated successfully.' });
  } catch (error) {
    console.error('Error in updateMeeting:', error);
    res.status(500).json({ message: 'Error updating meeting details.', error: error.message });
  }
};

// DELETE /api/meetings/:id
const deleteMeeting = async (req, res) => {
  try {
    const { id } = req.params;

    const check = await db.query('SELECT title FROM meetings WHERE id = ?', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ message: 'Meeting not found.' });
    }

    const meetingTitle = check.rows[0].title;

    await db.query('DELETE FROM transcripts WHERE meeting_id = ?', [id]);
    await db.query('DELETE FROM participants WHERE meeting_id = ?', [id]);
    await db.query('DELETE FROM minutes_of_meeting WHERE meeting_id = ?', [id]);
    await db.query('DELETE FROM recordings WHERE meeting_id = ?', [id]);
    await db.query('DELETE FROM meetings WHERE id = ?', [id]);

    // Track Audit Log
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'Delete Meeting', `Deleted meeting: "${meetingTitle}" (ID: ${id})`]
    );

    res.json({ message: 'Meeting deleted successfully.' });
  } catch (error) {
    console.error('Error in deleteMeeting:', error);
    res.status(500).json({ message: 'Error deleting meeting.', error: error.message });
  }
};

// POST /api/meetings/:id/participants
const syncParticipants = async (req, res) => {
  try {
    const { id } = req.params;
    const { user_ids } = req.body; // Array of user IDs to associate as invited participants

    if (!Array.isArray(user_ids)) {
      return res.status(400).json({ message: 'user_ids must be a valid array of integers.' });
    }

    // Clear current participant links except organizer
    const meetingRes = await db.query('SELECT organizer_id FROM meetings WHERE id = ?', [id]);
    if (meetingRes.rows.length === 0) {
      return res.status(404).json({ message: 'Meeting not found.' });
    }
    const organizerId = meetingRes.rows[0].organizer_id;

    await db.query('DELETE FROM participants WHERE meeting_id = ? AND user_id != ?', [id, organizerId]);

    // Insert new links
    for (const uid of user_ids) {
      if (parseInt(uid) === organizerId) continue;
      
      // Check if already in participants
      const checkPart = await db.query('SELECT id FROM participants WHERE meeting_id = ? AND user_id = ?', [id, uid]);
      if (checkPart.rows.length === 0) {
        await db.query(
          'INSERT INTO participants (meeting_id, user_id, attendance_status) VALUES (?, ?, ?)',
          [id, uid, 'Absent'] // Defaults to absent until they join or are marked present
        );
      }
    }

    res.json({ message: 'Participants synchronized successfully.', count: user_ids.length });
  } catch (error) {
    console.error('Error in syncParticipants:', error);
    res.status(500).json({ message: 'Error synchronizing participants roster.', error: error.message });
  }
};

// GET /api/meetings/:id/attendance
const getAttendanceStats = async (req, res) => {
  try {
    const { id } = req.params;

    const meetingResult = await db.query('SELECT title, date FROM meetings WHERE id = ?', [id]);
    if (meetingResult.rows.length === 0) {
      return res.status(404).json({ message: 'Meeting not found.' });
    }

    const participantsResult = await db.query(
      `SELECT p.id, p.user_id, p.attendance_status, p.speaking_duration, u.name, u.email
       FROM participants p
       LEFT JOIN users u ON p.user_id = u.id
       WHERE p.meeting_id = ?`,
      [id]
    );

    const list = participantsResult.rows;
    const total = list.length;
    const present = list.filter(p => p.attendance_status === 'Present').length;
    const absent = total - present;
    const attendanceRate = total > 0 ? Math.round((present / total) * 100) : 0;

    // Aggregate speaking statistics
    const totalSpeakingSecs = list.reduce((acc, p) => acc + (p.speaking_duration || 0), 0);
    const speakingTimes = list.map(p => ({
      name: p.name || 'Unknown Speaker',
      durationMins: Math.round(((p.speaking_duration || 0) / 60) * 10) / 10,
      sharePercentage: totalSpeakingSecs > 0 ? Math.round(((p.speaking_duration || 0) / totalSpeakingSecs) * 100) : 0
    }));

    res.json({
      meeting: meetingResult.rows[0],
      stats: {
        total,
        present,
        absent,
        attendanceRate
      },
      attendance: list,
      speakingTimes
    });
  } catch (error) {
    console.error('Error in getAttendanceStats:', error);
    res.status(500).json({ message: 'Error calculating attendance report statistics.', error: error.message });
  }
};

// POST /api/meetings/:id/start-recording
const startRecording = async (req, res) => {
  try {
    const { id } = req.params;
    await db.query('UPDATE meetings SET status = ? WHERE id = ?', ['Live', id]);

    // Track Audit Log
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'Start Recording', `Meeting ID ${id} recording started via HTTP API`]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`meeting:${id}`).emit('meeting_started', { meetingId: id });
    }

    res.json({ message: 'Meeting recording started successfully.', meetingId: id });
  } catch (error) {
    console.error('Error starting recording:', error);
    res.status(500).json({ message: 'Error starting meeting recording.', error: error.message });
  }
};

// POST /api/meetings/start-recording
const startRecordingBody = async (req, res) => {
  try {
    const { meetingId } = req.body;
    if (!meetingId) {
      return res.status(400).json({ message: 'meetingId is required in request body.' });
    }

    await db.query('UPDATE meetings SET status = ? WHERE id = ?', ['Live', meetingId]);

    // Track Audit Log
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'Start Recording', `Meeting ID ${meetingId} recording started via HTTP API`]
    );

    const io = req.app.get('io');
    if (io) {
      io.to(`meeting:${meetingId}`).emit('meeting_started', { meetingId });
    }

    res.json({ message: 'Meeting recording started successfully.', meetingId });
  } catch (error) {
    console.error('Error starting recording:', error);
    res.status(500).json({ message: 'Error starting meeting recording.', error: error.message });
  }
};

// GET /api/meetings/:id/transcripts
const getMeetingTranscripts = async (req, res) => {
  try {
    const { id } = req.params;
    const history = await transcriptService.fetchTranscriptHistory(id);
    const mapped = history.map(x => ({
      id: x.id,
      speaker: x.speakerName,
      text: x.text,
      timestamp: x.timestamp,
      createdAt: x.createdAt
    }));
    res.json(mapped);
  } catch (error) {
    console.error('Error in getMeetingTranscripts:', error);
    res.status(500).json({ message: 'Error fetching transcripts history.', error: error.message });
  }
};

// GET /api/meetings/:id/notes
const getMeetingNotes = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Fallback SQLite/MySQL read in case it was created there first
    let content = '';
    const result = await db.query('SELECT content FROM meeting_notes WHERE meeting_id = ?', [id]);
    if (result.rows.length > 0) {
      content = result.rows[0].content || '';
    }

    // Try reading from PostgreSQL
    try {
      const noteRecord = await prisma.meetingNote.findUnique({
        where: { meetingId: String(id) }
      });
      if (noteRecord) {
        content = noteRecord.note || '';
      }
    } catch (pgErr) {
      console.warn('[Prisma getMeetingNotes PG Error]:', pgErr.message);
    }

    res.json({ content });
  } catch (error) {
    console.error('Error in getMeetingNotes:', error);
    res.status(500).json({ message: 'Error retrieving meeting notes.', error: error.message });
  }
};

// POST /api/meetings/:id/notes
const saveMeetingNotes = async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    // Dual-write: 1. SQLite/MySQL database
    const existing = await db.query('SELECT id FROM meeting_notes WHERE meeting_id = ?', [id]);
    if (existing.rows.length > 0) {
      await db.query(
        'UPDATE meeting_notes SET content = ?, updated_at = CURRENT_TIMESTAMP WHERE meeting_id = ?',
        [content, id]
      );
    } else {
      await db.query(
        'INSERT INTO meeting_notes (meeting_id, content, created_at, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)',
        [id, content]
      );
    }

    // Dual-write: 2. PostgreSQL via Prisma
    try {
      let meeting = await prisma.meeting.findUnique({ where: { sessionId: String(id) } });
      if (!meeting) {
        meeting = await prisma.meeting.create({
          data: {
            sessionId: String(id),
            title: `Meeting ${id}`,
            status: 'Live'
          }
        });
      }

      await prisma.meetingNote.upsert({
        where: { meetingId: String(id) },
        update: { note: content },
        create: { meetingId: String(id), note: content }
      });
    } catch (pgErr) {
      console.warn('[Prisma saveMeetingNotes PG Error]:', pgErr.message);
    }

    res.json({ message: 'Notes saved successfully.' });
  } catch (error) {
    console.error('Error in saveMeetingNotes:', error);
    res.status(500).json({ message: 'Error saving meeting notes.', error: error.message });
  }
};

// POST /api/meetings/keynotes
const createFromKeynotes = async (req, res) => {
  try {
    const { title, date, time, attendees, keynotes, templateId } = req.body;
    const organizerId = req.user.id;

    if (!title || !date || !attendees || !Array.isArray(attendees) || !keynotes || !Array.isArray(keynotes)) {
      return res.status(400).json({ message: 'Title, date, attendees, and keynotes list are required.' });
    }

    // 1. Create the meeting in SQLite
    const meetingResult = await db.query(
      `INSERT INTO meetings (title, date, time, venue, organizer_id, agenda, status, template_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [title.trim(), date, time || '12:00 PM', 'Keynotes Workflow', organizerId, 'Keynotes summary generation', 'Completed', templateId || 'mcc-faculty-default']
    );
    const meetingId = meetingResult.insertId;

    // 2. Create the meeting in PostgreSQL via Prisma
    try {
      await prisma.meeting.create({
        data: {
          sessionId: String(meetingId),
          title: title.trim(),
          status: 'Completed',
          createdAt: new Date(date)
        }
      });
    } catch (pgErr) {
      console.warn('[Prisma createFromKeynotes PG Error]:', pgErr.message);
    }

    // 3. Insert participants
    // Auto-add organizer first
    await db.query(
      'INSERT INTO participants (meeting_id, user_id, attendance_status) VALUES (?, ?, ?)',
      [meetingId, organizerId, 'Present']
    );

    // Add other attendees
    for (const attendee of attendees) {
      const name = attendee.trim();
      if (!name) continue;
      const zoomId = `keynote_${name.toLowerCase().replace(/\s+/g, '_')}`;
      try {
        await db.query(
          `INSERT INTO participants (meeting_id, zoom_id, name, attendance_status, join_time)
           VALUES (?, ?, ?, 'Present', CURRENT_TIMESTAMP)`,
          [meetingId, zoomId, name]
        );
      } catch (err) {
        console.error('[SQLite Participant Insert] Error:', err.message);
      }

      try {
        await prisma.participant.create({
          data: {
            meetingId: String(meetingId),
            displayName: name,
            joinedAt: new Date()
          }
        });
      } catch (pgErr) {
        console.warn('[Prisma Participant Insert] Error:', pgErr.message);
      }
    }

    // 4. Insert keynotes as transcripts
    for (const kp of keynotes) {
      if (!kp.speaker || !kp.text || !kp.text.trim()) continue;
      const speakerName = kp.speaker.trim();
      const text = kp.text.trim();
      const timeStr = kp.timestamp || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

      try {
        await db.query(
          `INSERT INTO transcripts (meeting_id, speaker_name, text, relative_time)
           VALUES (?, ?, ?, ?)`,
          [meetingId, speakerName, text, timeStr]
        );
      } catch (err) {
        console.error('[SQLite Transcript Insert] Error:', err.message);
      }

      try {
        await prisma.transcriptChunk.create({
          data: {
            meetingId: String(meetingId),
            speakerName,
            text,
            timestamp: timeStr
          }
        });
      } catch (pgErr) {
        console.warn('[Prisma Transcript Insert] Error:', pgErr.message);
      }
    }

    // 5. Generate MoM automatically
    const { generateMomInternal } = require('./momController');
    const momResult = await generateMomInternal(meetingId);

    // Track Audit Log
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [organizerId, 'Create Meeting via Keynotes', `Organizer created meeting via Keynotes workflow: "${title}" (ID: ${meetingId})`]
    );

    res.status(201).json({
      message: 'Meeting and Minutes of Meeting generated successfully from Keynotes.',
      meetingId,
      momId: momResult.id
    });
  } catch (error) {
    console.error('Error in createFromKeynotes:', error);
    res.status(500).json({ message: 'Error creating meeting from Keynotes workflow.', error: error.message });
  }
};

module.exports = {
  getMeetings,
  getCalendarMeetings,
  getMeetingById,
  createMeeting,
  updateMeeting,
  deleteMeeting,
  syncParticipants,
  getAttendanceStats,
  startRecording,
  startRecordingBody,
  getMeetingNotes,
  saveMeetingNotes,
  getMeetingTranscripts,
  createFromKeynotes
};

