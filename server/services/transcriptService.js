const prisma = require('../config/prisma');

/**
 * Validate a transcript chunk payload.
 */
const validateTranscriptChunk = (chunk) => {
  const sessionIdStr = chunk.sessionId ? String(chunk.sessionId) : '';
  if (!sessionIdStr) {
    throw new Error('Invalid or missing sessionId');
  }
  if (!chunk.speaker || typeof chunk.speaker !== 'string') {
    throw new Error('Invalid or missing speaker');
  }
  if (!chunk.text || typeof chunk.text !== 'string' || !chunk.text.trim()) {
    throw new Error('Invalid or empty text payload');
  }
  return true;
};

/**
 * Save transcript chunk to PostgreSQL database.
 * Auto-creates the meeting record if it is missing in Postgres.
 */
const saveTranscript = async (chunk) => {
  validateTranscriptChunk(chunk);

  const sessionId = String(chunk.sessionId);
  const { speaker, text, timestamp } = chunk;
  const timeStr = timestamp || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  // Ensure the meeting exists in PostgreSQL database
  let meeting = await prisma.meeting.findUnique({
    where: { sessionId }
  });

  if (!meeting) {
    console.log(`[TranscriptService] Creating missing meeting record in PostgreSQL for sessionId: ${sessionId}`);
    meeting = await prisma.meeting.create({
      data: {
        sessionId,
        title: `Meeting ${sessionId}`,
        status: 'Live'
      }
    });
  }

  // Create the transcript chunk in PostgreSQL
  const saved = await prisma.transcriptChunk.create({
    data: {
      meetingId: sessionId,
      speakerName: speaker,
      text: text.trim(),
      timestamp: timeStr
    }
  });

  console.log(`[TranscriptService] Transcript saved successfully to PostgreSQL: id=${saved.id}`);
  return saved;
};

/**
 * Fetch transcript history from PostgreSQL.
 */
const fetchTranscriptHistory = async (sessionId) => {
  if (!sessionId) {
    throw new Error('sessionId is required to fetch history');
  }

  const sessionStr = String(sessionId);
  return await prisma.transcriptChunk.findMany({
    where: { meetingId: sessionStr },
    orderBy: { createdAt: 'asc' }
  });
};

module.exports = {
  saveTranscript,
  fetchTranscriptHistory,
  validateTranscriptChunk
};
