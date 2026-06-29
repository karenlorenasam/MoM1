const db = require('../config/db');
const transcriptService = require('./transcriptService');
const participantTracker = require('./participantTrackingService');

const activeSimulations = new Map();

const getSimSpeakerPlaceholder = (name) => {
  if (!name) return 'Speaker 1';
  if (name.includes('Joyce')) return 'Speaker 1';
  if (name.includes('Rahul')) return 'Speaker 2';
  if (name.includes('Arun')) return 'Speaker 3';
  return name;
};

const SIMULATION_SCRIPTS = [
  { type: 'join', name: 'Prof. Rahul', email: 'rahul@college.edu' },
  { type: 'join', name: 'Mr. Arun', email: 'arun@college.edu' },
  { type: 'speaker', name: 'Dr. Joyce (HOD)' },
  { type: 'transcript', speaker: 'Dr. Joyce (HOD)', text: "Welcome everyone to our departmental budget planning session." },
  { type: 'speaker', name: 'Prof. Rahul' },
  { type: 'transcript', speaker: 'Prof. Rahul', text: "Thank you. I have compiled the draft expenditure for labs and teaching aids." },
  { type: 'speaker', name: 'Mr. Arun' },
  { type: 'transcript', speaker: 'Mr. Arun', text: "We need to ensure we allocate sufficient funds for our technical symposium." },
  { type: 'speaker', name: 'Dr. Joyce (HOD)' },
  { type: 'transcript', speaker: 'Dr. Joyce (HOD)', text: "Yes. Have we secured the sponsorship from MRF yet?" },
  { type: 'speaker', name: 'Mr. Arun' },
  { type: 'transcript', speaker: 'Mr. Arun', text: "Sponsorship approval is still pending, but we got verbal confirmation." },
  { type: 'speaker', name: 'Prof. Rahul' },
  { type: 'transcript', speaker: 'Prof. Rahul', text: "If that is the case, we should keep a 10% buffer in our logistics cost." },
  { type: 'speaker', name: 'Dr. Joyce (HOD)' },
  { type: 'transcript', speaker: 'Dr. Joyce (HOD)', text: "Agreed. Let's make that a formal resolution." },
  { type: 'leave', name: 'Mr. Arun' },
  { type: 'speaker', name: 'Prof. Rahul' },
  { type: 'transcript', speaker: 'Prof. Rahul', text: "I will update the draft template spreadsheet and share it with the department." },
  { type: 'speaker', name: 'Dr. Joyce (HOD)' },
  { type: 'transcript', speaker: 'Dr. Joyce (HOD)', text: "Excellent. Let's conclude this part of the meeting." }
];

const startRealtimeSimulation = (meetingId, io) => {
  if (activeSimulations.has(String(meetingId))) {
    clearInterval(activeSimulations.get(String(meetingId)).timer);
  }

  let index = 0;
  const room = `meeting:${meetingId}`;

  const timer = setInterval(async () => {
    if (index >= SIMULATION_SCRIPTS.length) {
      index = 0; // Loop simulation
    }

    const event = SIMULATION_SCRIPTS[index];
    index++;

    try {
      if (event.type === 'join') {
        const entry = await participantTracker.participantJoined(meetingId, {
          zoomUserId: `sim_${event.name.replace(/\s+/g, '_')}`,
          displayName: event.name,
          email: event.email,
          isHost: false
        });
        
        const enriched = {
          ...entry,
          id: entry.zoomUserId,
          name: entry.displayName,
          speaking: false,
          present: true
        };
        
        io.to(room).emit('participant_joined', enriched);
        console.log(`[Simulation] Participant joined: ${event.name}`);
      } else if (event.type === 'leave') {
        const zoomUserId = `sim_${event.name.replace(/\s+/g, '_')}`;
        const entry = await participantTracker.participantLeft(meetingId, zoomUserId);
        
        const enriched = {
          ...entry,
          id: zoomUserId,
          name: event.name,
          speaking: false,
          present: false
        };
        
        io.to(room).emit('participant_left', enriched);
        console.log(`[Simulation] Participant left: ${event.name}`);
      } else if (event.type === 'speaker') {
        const zoomUserId = `sim_${event.name.replace(/\s+/g, '_')}`;
        const activeName = participantTracker.setActiveSpeaker(meetingId, zoomUserId) || event.name;
        const placeholderSpeaker = getSimSpeakerPlaceholder(activeName);
        
        io.to(room).emit('active_speaker', { zoomUserId, name: placeholderSpeaker });
        io.to(room).emit('active_speaker_changed', { speaker: placeholderSpeaker });
        console.log(`[Simulation] Speaker changed: ${event.name}`);
      } else if (event.type === 'transcript') {
        const timestamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        const mappedSpeaker = getSimSpeakerPlaceholder(event.speaker);
        
        let insertedId = Date.now();
        // SQLite safe insert without relying solely on RETURNING clause
        try {
          const res = await db.query(
            `INSERT INTO transcripts (meeting_id, speaker_name, text, relative_time)
             VALUES ($1, $2, $3, $4)`,
            [meetingId, mappedSpeaker, event.text, timestamp]
          );
          insertedId = res.insertId || (res.rows && res.rows[0] ? res.rows[0].id : null) || Date.now();
        } catch (err) {
          console.error('[Simulation SQLite/MySQL] Error:', err.message);
        }

        // PostgreSQL safe insert via Prisma
        try {
          const saved = await transcriptService.saveTranscript({
            sessionId: String(meetingId),
            speaker: mappedSpeaker,
            text: event.text,
            timestamp
          });
          insertedId = saved.id;
        } catch (err) {
          console.error('[Simulation PostgreSQL] Error:', err.message);
        }
        
        const updatePayload = {
          id: insertedId,
          speaker: mappedSpeaker,
          text: event.text,
          timestamp,
        };
        
        io.to(room).emit('transcript_line', updatePayload);
        io.to(room).emit('transcript_update', updatePayload);
        io.to(room).emit('transcript_received', updatePayload);
        console.log(`[Simulation] Transcript: [${mappedSpeaker}]: ${event.text}`);
      }
    } catch (err) {
      console.error('[Simulation Error]:', err.message);
    }
  }, 4000);

  activeSimulations.set(String(meetingId), { timer });
};

const stopRealtimeSimulation = (meetingId) => {
  const sim = activeSimulations.get(String(meetingId));
  if (sim) {
    clearInterval(sim.timer);
    activeSimulations.delete(String(meetingId));
    console.log(`[Simulation] Stopped for meeting ${meetingId}`);
  }
};

module.exports = {
  startRealtimeSimulation,
  stopRealtimeSimulation,
  activeSimulations
};
