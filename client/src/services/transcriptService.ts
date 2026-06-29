import { socketService } from './socketService';

export interface LiveTranscriptPayload {
  sessionId: string;
  speaker: string;
  text: string;
  timestamp: string;
}

export class TranscriptService {
  public sendTranscriptUpdate(payload: LiveTranscriptPayload) {
    socketService.emit('transcript_update', payload);
  }

  public sendTranscriptInterim(sessionId: string, speaker: string, text: string) {
    socketService.emit('transcript_interim', {
      meetingId: sessionId,
      speaker,
      text
    });
  }
}

export const transcriptService = new TranscriptService();
