const db = require('../config/db');
const prisma = require('../config/prisma');
const participantTracker = require('../services/participantTrackingService');
const transcriptionService = require('../services/transcriptionService');
const transcriptService = require('../services/transcriptService');
const { startRealtimeSimulation, stopRealtimeSimulation } = require('../services/simulationService');

const initSockets = (io) => {
  io.on('connection', (socket) => {
    console.log(`[Socket.IO] Client connected: ${socket.id}`);

    // ── Join a meeting room ─────────────────────────────────────────────────────
    socket.on('join_meeting', async ({ meetingId, user }) => {
      if (!meetingId) return;
      const room = `meeting:${meetingId}`;
      socket.join(room);
      socket.data.meetingId = meetingId;
      socket.data.user = user;
      console.log(`[Socket.IO] ${user?.name || socket.id} joined room ${room}`);

      // Emit current roster to the joining client
      const roster = participantTracker.getRoster(meetingId);
      socket.emit('roster_sync', { participants: roster });

      // If user info provided, track as participant
      if (user?.zoom_id || user?.id) {
        const entry = await participantTracker.participantJoined(meetingId, {
          zoomUserId: user.zoom_id || String(user.id),
          displayName: user.name || 'Participant',
          email: user.email || '',
          isHost: user.isHost || false,
        });
        
        const enriched = {
          ...entry,
          id: entry.zoomUserId,
          name: entry.displayName,
          speaking: false,
          present: true
        };
        
        io.to(room).emit('participant_joined', enriched);
      }
    });

    // ── Leave meeting ───────────────────────────────────────────────────────────
    socket.on('leave_meeting', async ({ meetingId, zoomUserId }) => {
      if (!meetingId) return;
      const room = `meeting:${meetingId}`;
      stopRealtimeSimulation(meetingId);
      const entry = await participantTracker.participantLeft(meetingId, zoomUserId);
      
      const enriched = {
        ...entry,
        id: zoomUserId,
        speaking: false,
        present: false
      };
      
      io.to(room).emit('participant_left', enriched);
      io.to(room).emit('meeting_ended', { meetingId });
      socket.leave(room);
    });

    // ── Start live recording + transcription ───────────────────────────────────
    socket.on('start_recording', async ({ meetingId }) => {
      if (!meetingId) return;
      console.log(`[Socket.IO] Starting recording for meeting ${meetingId}`);

      try {
        await db.query('UPDATE meetings SET status = $1 WHERE id = $2', ['Live', meetingId]);
      } catch (e) {
        console.error('[Socket.IO] Error updating status to Live:', e.message);
      }

      const room = `meeting:${meetingId}`;
      io.to(room).emit('recording_started', { meetingId });
      io.to(room).emit('meeting_started', { meetingId });

      const deepgramKey = process.env.DEEPGRAM_API_KEY;
      if (!deepgramKey) {
        console.log(`[Socket.IO] Starting real-time simulation for meeting ${meetingId}`);
        startRealtimeSimulation(meetingId, io);
      } else {
        // Start Deepgram streaming session
        await transcriptionService.startSession(
          meetingId,
          async (speakerLabel, text, isFinal) => {
            if (!isFinal) {
              // Broadcast interim result (ephemeral, not saved)
              io.to(room).emit('transcript_interim', { speaker: speakerLabel, text });
              return;
            }

            // Final transcript — keep speaker label as Speaker X placeholder
            let resolvedSpeaker = speakerLabel;
            const speakerMatch = speakerLabel.match(/Speaker (\d+)/i);
            if (speakerMatch) {
              resolvedSpeaker = `Speaker ${speakerMatch[1]}`;
            }

            const timestamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

            // Save to DB
            try {
              const res = await db.query(
                `INSERT INTO transcripts (meeting_id, speaker_name, text, relative_time)
                 VALUES ($1, $2, $3, $4)`,
                [meetingId, resolvedSpeaker, text, timestamp]
              );
              
              const insertedId = res.insertId || (res.rows && res.rows[0] ? res.rows[0].id : null) || Date.now();
              const updatePayload = {
                id: insertedId,
                speaker: resolvedSpeaker,
                text,
                timestamp,
              };

              io.to(room).emit('transcript_line', updatePayload);
              io.to(room).emit('transcript_update', updatePayload);
            } catch (err) {
              console.error('[Transcript] DB insert error:', err.message);
              // Still broadcast even if DB fails
              const updatePayload = {
                id: Date.now(),
                speaker: resolvedSpeaker,
                text,
                timestamp,
              };
              io.to(room).emit('transcript_line', updatePayload);
              io.to(room).emit('transcript_update', updatePayload);
            }
          },
          (err) => {
            io.to(room).emit('transcription_error', { error: err.message });
          }
        );
      }
    });

    // ── Incoming audio chunk from browser ─────────────────────────────────────
    socket.on('audio_chunk', ({ meetingId, chunk }) => {
      if (!meetingId || !chunk) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      transcriptionService.sendAudioChunk(meetingId, buffer);
    });

    // ── Stop recording ──────────────────────────────────────────────────────────
    socket.on('stop_recording', async ({ meetingId }) => {
      if (!meetingId) return;
      console.log(`[Socket.IO] Stopping recording for meeting ${meetingId}`);

      const room = `meeting:${meetingId}`;
      stopRealtimeSimulation(meetingId);
      await transcriptionService.endSession(meetingId);
      try {
        await db.query('UPDATE meetings SET status = $1 WHERE id = $2', ['Completed', meetingId]);
      } catch (e) {
        console.error('[Socket.IO] Error updating status to Completed:', e.message);
      }

      io.to(room).emit('recording_stopped', { meetingId });
      io.to(room).emit('meeting_ended', { meetingId });
    });

    // ── Active speaker signal (from client-side SDK event) ────────────────────
    socket.on('active_speaker', ({ meetingId, zoomUserId, name }) => {
      if (!meetingId) return;
      const room = `meeting:${meetingId}`;
      const activeName = participantTracker.setActiveSpeaker(meetingId, zoomUserId) || name;
      
      io.to(room).emit('active_speaker', { zoomUserId, name: activeName });
      io.to(room).emit('active_speaker_changed', { speaker: activeName });
    });

    // ── Manual transcript line (for testing / Google Meet support) ────────────
    socket.on('manual_transcript', async ({ meetingId, speaker, text }) => {
      if (!meetingId || !text) return;
      const room = `meeting:${meetingId}`;
      const timestamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      try {
        const res = await db.query(
          `INSERT INTO transcripts (meeting_id, speaker_name, text, relative_time)
           VALUES ($1, $2, $3, $4)`,
          [meetingId, speaker || 'Unknown', text, timestamp]
        );
        
        const insertedId = res.insertId || (res.rows && res.rows[0] ? res.rows[0].id : null) || Date.now();
        const updatePayload = {
          id: insertedId,
          speaker: speaker || 'Unknown',
          text,
          timestamp,
        };

        io.to(room).emit('transcript_line', updatePayload);
        io.to(room).emit('transcript_update', updatePayload);
      } catch (err) {
        console.error('[Manual Transcript] Error:', err.message);
      }
    });    // ── Transcript Update (from Web Speech API) ──────────────────────────────────
    socket.on('transcript_update', async ({ sessionId, speaker, text, timestamp }) => {
      const meetingId = sessionId;
      if (!meetingId || !text) return;
      const room = `meeting:${meetingId}`;
      const timeStr = timestamp || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      
      console.log(`[Socket.IO] Transcript received: "${text}" from ${speaker}`);

      let insertedId = Date.now();

      // Dual-write: 1. SQLite/MySQL database
      try {
        const res = await db.query(
          `INSERT INTO transcripts (meeting_id, speaker_name, text, relative_time)
           VALUES ($1, $2, $3, $4)`,
          [meetingId, speaker || 'Unknown', text, timeStr]
        );
        insertedId = res.insertId || (res.rows && res.rows[0] ? res.rows[0].id : null) || Date.now();
      } catch (err) {
        console.error('[Socket transcript_update db.query] Error:', err.message);
      }

      // Dual-write: 2. PostgreSQL via Prisma
      try {
        const saved = await transcriptService.saveTranscript({
          sessionId,
          speaker: speaker || 'Unknown',
          text,
          timestamp: timeStr
        });
        insertedId = saved.id;
        console.log(`[Socket.IO] Transcript saved successfully to PostgreSQL`);
      } catch (err) {
        console.error('[Socket transcript_update Prisma] Error:', err.message);
      }

      const updatePayload = {
        id: insertedId,
        speaker: speaker || 'Unknown',
        text,
        timestamp: timeStr,
      };

      // Broadcast transcripts
      io.to(room).emit('transcript_line', updatePayload);
      io.to(room).emit('transcript_update', updatePayload);
      io.to(room).emit('transcript_received', updatePayload);

      // Mark speaker as active
      const zoomUserId = `sim_${(speaker || '').replace(/\s+/g, '_')}`;
      participantTracker.setActiveSpeaker(meetingId, zoomUserId);
      io.to(room).emit('active_speaker', { zoomUserId, name: speaker });
      io.to(room).emit('active_speaker_changed', { speaker });
    });
    // ── Transcript Interim typing broadcast ────────────────────────────────────
    socket.on('transcript_interim', ({ meetingId, speaker, text }) => {
      if (!meetingId) return;
      const room = `meeting:${meetingId}`;
      io.to(room).emit('transcript_interim', { speaker, text });

      // Also mark as active speaker
      const zoomUserId = `sim_${(speaker || '').replace(/\s+/g, '_')}`;
      io.to(room).emit('active_speaker', { zoomUserId, name: speaker });
      io.to(room).emit('active_speaker_changed', { speaker });
    });

    // ── Save live notes ────────────────────────────────────────────────────────
    socket.on('save_notes', async ({ meetingId, content }) => {
      if (!meetingId) return;
      
      // Dual-write: 1. SQLite/MySQL database
      try {
        const existing = await db.query('SELECT id FROM meeting_notes WHERE meeting_id = $1', [meetingId]);
        if (existing.rows.length > 0) {
          await db.query(
            'UPDATE meeting_notes SET content = $1, updated_at = CURRENT_TIMESTAMP WHERE meeting_id = $2',
            [content, meetingId]
          );
        } else {
          await db.query(
            'INSERT INTO meeting_notes (meeting_id, content, created_at, updated_at) VALUES ($1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)',
            [meetingId, content]
          );
        }
      } catch (err) {
        console.error('[Notes SQLite/MySQL] Save error:', err.message);
      }

      // Dual-write: 2. PostgreSQL via Prisma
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

        await prisma.meetingNote.upsert({
          where: { meetingId: String(meetingId) },
          update: { note: content },
          create: { meetingId: String(meetingId), note: content }
        });
        console.log(`[Socket.IO] Notes saved successfully to PostgreSQL`);
      } catch (err) {
        console.error('[Notes PostgreSQL] Save error:', err.message);
      }

      socket.emit('notes_saved', { ok: true });
    });

    // ── Disconnect ─────────────────────────────────────────────────────────────
    socket.on('disconnect', async () => {
      const { meetingId, user } = socket.data || {};
      const room = `meeting:${meetingId}`;
      if (meetingId && user?.zoom_id) {
        const entry = await participantTracker.participantLeft(meetingId, user.zoom_id);
        const enriched = {
          ...entry,
          id: user.zoom_id,
          speaking: false,
          present: false
        };
        io.to(room).emit('participant_left', enriched);
      }
      if (meetingId) {
        stopRealtimeSimulation(meetingId);
      }
      console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
    });
  });
};

module.exports = {
  initSockets
};
