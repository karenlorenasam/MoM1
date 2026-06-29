/**
 * TranscriptionService — Handles real-time audio transcription.
 *
 * Strategy:
 * 1. Primary: Deepgram Nova-2 streaming WebSocket (best for realtime)
 * 2. Fallback: Google Gemini File API (for chunked uploads)
 *
 * Usage: browser sends audio chunks over socket.io → this service
 * streams them to Deepgram → broadcasts transcript events back.
 */

const { createClient, LiveTranscriptionEvents } = require('@deepgram/sdk');

// Per-meeting transcription sessions
const sessions = new Map(); // meetingId -> DeepgramLiveConnection

/**
 * Open a Deepgram live transcription session for a meeting.
 * @param {string} meetingId
 * @param {function} onTranscript - callback(speakerLabel, text, isFinal)
 * @param {function} onError - callback(error)
 */
const startSession = async (meetingId, onTranscript, onError) => {
  const deepgramKey = process.env.DEEPGRAM_API_KEY;

  if (!deepgramKey) {
    console.warn('[TranscriptionService] No DEEPGRAM_API_KEY set — transcription unavailable.');
    // Return a mock session for development/demo purposes
    sessions.set(String(meetingId), { mock: true });
    return;
  }

  const deepgram = createClient(deepgramKey);
  const connection = deepgram.listen.live({
    model: 'nova-2',
    language: 'en',
    encoding: 'webm-opus',
    sample_rate: 48000,
    channels: 1,
    interim_results: true,
    utterance_end_ms: 1000,
    endpointing: 300,
    diarize: true,
    smart_format: true,
    punctuate: true,
  });

  connection.on(LiveTranscriptionEvents.Open, () => {
    console.log(`[TranscriptionService] Session opened for meeting ${meetingId}`);
  });

  connection.on(LiveTranscriptionEvents.Transcript, (data) => {
    const alt = data?.channel?.alternatives?.[0];
    if (!alt || !alt.transcript.trim()) return;

    const text = alt.transcript.trim();
    const isFinal = data.is_final;
    const speakerIdx = alt.words?.[0]?.speaker ?? null;
    const speakerLabel = speakerIdx !== null ? `Speaker ${speakerIdx + 1}` : 'Unknown';

    onTranscript(speakerLabel, text, isFinal);
  });

  connection.on(LiveTranscriptionEvents.Error, (err) => {
    console.error('[TranscriptionService] Deepgram error:', err);
    onError(err);
  });

  connection.on(LiveTranscriptionEvents.Close, () => {
    console.log(`[TranscriptionService] Session closed for meeting ${meetingId}`);
    sessions.delete(String(meetingId));
  });

  sessions.set(String(meetingId), connection);
};

/**
 * Feed an audio chunk to the active Deepgram session.
 * @param {string} meetingId
 * @param {Buffer} audioChunk
 */
const sendAudioChunk = (meetingId, audioChunk) => {
  const session = sessions.get(String(meetingId));
  if (!session) return;
  if (session.mock) return; // no-op in mock mode

  try {
    session.send(audioChunk);
  } catch (err) {
    console.error('[TranscriptionService] Error sending chunk:', err.message);
  }
};

/**
 * Close and clean up a transcription session.
 * @param {string} meetingId
 */
const endSession = async (meetingId) => {
  const session = sessions.get(String(meetingId));
  if (!session || session.mock) {
    sessions.delete(String(meetingId));
    return;
  }
  try {
    session.requestClose();
  } catch (_) {}
  sessions.delete(String(meetingId));
};

module.exports = {
  startSession,
  sendAudioChunk,
  endSession,
};

