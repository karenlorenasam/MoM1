import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { Socket } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import { speechRecognitionService } from '../services/speechRecognition';
import { socketService } from '../services/socketService';
import { transcriptService } from '../services/transcriptService';

const API_BASE = 'http://localhost:5001/api';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Participant {
  zoomUserId: string;
  displayName: string;
  email?: string;
  isHost?: boolean;
  isSpeaking?: boolean;
  joinTime?: string;
  leaveTime?: string | null;
}

interface TranscriptLine {
  id?: number;
  speaker: string;
  text: string;
  timestamp: string;
  interim?: boolean;
}

interface Template {
  id: number;
  name: string;
  description: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const COLORS = ['#3b82f6','#8b5cf6','#10b981','#f59e0b','#ef4444','#06b6d4','#ec4899','#14b8a6','#f97316','#6366f1'];
const getColor = (name: string) => { let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffffffff; return COLORS[Math.abs(h) % COLORS.length]; };
const getInitials = (name: string) => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
const fmtDur = (s: number) => { const h = Math.floor(s/3600), m = Math.floor((s%3600)/60), sc = s%60; return h>0?`${h}:${String(m).padStart(2,'0')}:${String(sc).padStart(2,'0')}`:`${String(m).padStart(2,'0')}:${String(sc).padStart(2,'0')}`; };

const getAuthHeaders = () => { const t = localStorage.getItem('zoom_mom_token'); return { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}), 'X-OpenAI-API-Key': localStorage.getItem('openai_api_key') || '' }; };

// ─── Component ────────────────────────────────────────────────────────────────
export const LiveMeetingRoom: React.FC = () => {
  const { id: meetingId } = useParams<{ id: string }>();
  const { state } = useLocation();
  const { user } = useAuth();
  const navigate = useNavigate();

  const meeting = (state as any)?.meeting;
  const zoomMeetingId = (state as any)?.zoomMeetingId;

  // ── Core State ───────────────────────────────────────────────────────────
  const [, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [meetingEnded, setMeetingEnded] = useState(false);

  // ── Participant State ────────────────────────────────────────────────────
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [activeSpeaker, setActiveSpeaker] = useState<string | null>(null);
  const [showAddParticipant, setShowAddParticipant] = useState(false);
  const [newParticipantName, setNewParticipantName] = useState('');

  // ── Transcript State ─────────────────────────────────────────────────────
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [interimText, setInterimText] = useState<{ speaker: string; text: string } | null>(null);

  // ── Notes ────────────────────────────────────────────────────────────────
  const [notes, setNotes] = useState('');
  const [notesSaved, setNotesSaved] = useState(false);

  // ── Post-Meeting MoM Flow ────────────────────────────────────────────────
  const [showMomModal, setShowMomModal] = useState(false);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<number | null>(null);
  const [generatingMom, setGeneratingMom] = useState(false);
  const [momDone, setMomDone] = useState(false);

  // ── Panel / UI ───────────────────────────────────────────────────────────
  const [activePanel, setActivePanel] = useState<'transcript' | 'participants' | 'notes'>('transcript');
  const [error, setError] = useState('');

  // ── AI Statuses ──────────────────────────────────────────────────────────
  const [aiStatuses, setAiStatuses] = useState({
    micCapture: false,
    liveTranscription: false,
    speakerDiarization: false,
    participantTracking: false,
    autoMomReady: false
  });

  // ── Refs ─────────────────────────────────────────────────────────────────
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const notesTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const socketRef = useRef<Socket | null>(null);

  // ── Auto-scroll ───────────────────────────────────────────────────────────
  useEffect(() => { transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [transcript, interimText]);

  // ── Timer ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (recording) { timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000); }
    else { if (timerRef.current) clearInterval(timerRef.current); }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [recording]);

  // ── Load templates, notes, and transcript on mount ─────────────────────────
  useEffect(() => {
    fetch(`${API_BASE}/templates`, { headers: getAuthHeaders() })
      .then(r => r.json()).then(setTemplates).catch(() => {});

    if (meetingId) {
      // Local persistence fallback load
      const localNotes = localStorage.getItem(`meeting_notes_${meetingId}`);
      if (localNotes) setNotes(localNotes);

      // Fetch initial notes from DB
      fetch(`${API_BASE}/meetings/${meetingId}/notes`, { headers: getAuthHeaders() })
        .then(r => r.json())
        .then(data => {
          if (data && data.content !== undefined) {
            setNotes(data.content || '');
          }
        })
        .catch(() => {});

      // Fetch initial transcript list from DB
      fetch(`${API_BASE}/meetings/${meetingId}/transcripts`, { headers: getAuthHeaders() })
        .then(r => r.json())
        .then(data => {
          if (Array.isArray(data)) {
            const mapped = data.map((x: any) => ({
              id: x.id,
              speaker: x.speaker || x.speakerName || 'Speaker',
              text: x.text,
              timestamp: x.timestamp || x.relative_time || ''
            }));
            setTranscript(mapped);
          }
        })
        .catch(() => {});
    }
  }, [meetingId]);

  // ── AI Status Progressive Activation ──────────────────────────────────────
  useEffect(() => {
    setAiStatuses(prev => ({
      ...prev,
      participantTracking: connected
    }));
  }, [connected]);

  useEffect(() => {
    if (recording) {
      setAiStatuses(prev => ({ ...prev, micCapture: true }));
      
      const t1 = setTimeout(() => {
        setAiStatuses(prev => ({ ...prev, liveTranscription: true }));
      }, 1500);

      const t2 = setTimeout(() => {
        setAiStatuses(prev => ({ ...prev, speakerDiarization: true }));
      }, 3000);

      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    } else {
      setAiStatuses(prev => ({
        ...prev,
        micCapture: false,
        liveTranscription: false,
        speakerDiarization: false
      }));
    }
  }, [recording]);

  useEffect(() => {
    setAiStatuses(prev => ({
      ...prev,
      autoMomReady: transcript.length > 0
    }));
  }, [transcript]);

  // ── Auto-add speaker to roster ────────────────────────────────────────────
  const autoAddSpeaker = useCallback((speaker: string) => {
    if (!speaker || speaker === 'Unknown') return;
    setParticipants(prev => {
      const exists = prev.find(p => p.displayName === speaker);
      if (exists) return prev;
      const newP: Participant = {
        zoomUserId: `speaker_${speaker.replace(/\s+/g, '_')}_${Date.now()}`,
        displayName: speaker,
        isSpeaking: false,
        joinTime: new Date().toISOString(),
      };
      return [...prev, newP];
    });
  }, []);

  // ── Socket.IO ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!meetingId) return;
    const sock = socketService.connect();
    socketRef.current = sock;
    setSocket(sock);

    sock.on('connect', () => {
      setConnected(true);
      // Add the current user (organizer/host) as first participant
      const myEntry: Participant = {
        zoomUserId: `host_${user?.id || Date.now()}`,
        displayName: user?.name || 'You (Host)',
        isHost: true,
        joinTime: new Date().toISOString(),
        isSpeaking: false,
      };
      setParticipants([myEntry]);

      sock.emit('join_meeting', {
        meetingId,
        user: {
          id: user?.id,
          zoom_id: `host_${user?.id || Date.now()}`,
          name: user?.name || 'Host',
          email: user?.email || '',
          isHost: true,
        },
      });
    });

    sock.on('disconnect', () => setConnected(false));

    sock.on('participant_joined', (p: any) => {
      const targetUserId = p.zoomUserId || p.id;
      const targetName = p.displayName || p.name || 'Participant';
      setParticipants(prev => {
        if (prev.find(x => x.zoomUserId === targetUserId)) return prev;
        return [...prev, {
          zoomUserId: targetUserId,
          displayName: targetName,
          email: p.email || '',
          isHost: p.isHost || false,
          isSpeaking: p.isSpeaking || p.speaking || false,
          joinTime: p.joinTime || p.joinedAt || new Date().toISOString(),
          leaveTime: p.leaveTime || null
        }];
      });
    });

    sock.on('participant_left', (p: any) => {
      const targetUserId = p.zoomUserId || p.id;
      setParticipants(prev =>
        prev.map(x => x.zoomUserId === targetUserId ? { ...x, leaveTime: new Date().toISOString() } : x)
      );
    });

    const handleActiveSpeaker = (data: any) => {
      const name = data.name || data.speaker;
      if (!name) return;
      setActiveSpeaker(name);
      setParticipants(prev => prev.map(p => ({ ...p, isSpeaking: p.displayName === name })));
    };

    sock.on('active_speaker', handleActiveSpeaker);
    sock.on('active_speaker_changed', handleActiveSpeaker);

    const handleTranscriptAdd = (line: TranscriptLine) => {
      setTranscript(prev => {
        // Prevent duplicate appends if both transcript_line and transcript_update are emitted
        if (prev.find(x => (x.id && x.id === line.id) || (x.text === line.text && x.speaker === line.speaker && x.timestamp === line.timestamp))) return prev;
        return [...prev, { ...line, interim: false }];
      });
      setInterimText(null);
      autoAddSpeaker(line.speaker);
      setActiveSpeaker(line.speaker);
      setParticipants(prev => prev.map(p => ({ ...p, isSpeaking: p.displayName === line.speaker })));
    };

    sock.on('transcript_line', handleTranscriptAdd);
    sock.on('transcript_update', handleTranscriptAdd);
    sock.on('transcript_received', handleTranscriptAdd);

    sock.on('transcript_interim', ({ speaker, text }: { speaker: string; text: string }) => {
      setInterimText({ speaker, text });
      autoAddSpeaker(speaker);
    });

    sock.on('recording_started', () => { setRecording(true); });
    sock.on('recording_stopped', () => { setRecording(false); });
    sock.on('meeting_started', () => { setRecording(true); });
    sock.on('meeting_ended', () => { setMeetingEnded(true); setRecording(false); });
    sock.on('notes_saved', () => { setNotesSaved(true); setTimeout(() => setNotesSaved(false), 2000); });
    sock.on('notes_sync', ({ content }: { content: string }) => {
      if (content !== undefined) setNotes(content || '');
    });

    return () => {
      sock.off();
      socketService.disconnect();
    };
  }, [meetingId, user, autoAddSpeaker]);



  // ── Manual add participant ────────────────────────────────────────────────
  const addParticipantManually = () => {
    if (!newParticipantName.trim()) return;
    const name = newParticipantName.trim();
    setParticipants(prev => {
      if (prev.find(p => p.displayName === name)) return prev;
      return [...prev, {
        zoomUserId: `manual_${Date.now()}`,
        displayName: name,
        joinTime: new Date().toISOString(),
        isSpeaking: false,
      }];
    });
    // Broadcast to other clients
    socketRef.current?.emit('join_meeting', {
      meetingId,
      user: { zoom_id: `manual_${Date.now()}`, name, isHost: false },
    });
    setNewParticipantName('');
    setShowAddParticipant(false);
  };

  // ── Rename speaker label ─────────────────────────────────────────────────
  const renameSpeaker = (oldName: string, newName: string) => {
    if (!newName.trim()) return;
    setParticipants(prev => prev.map(p => p.displayName === oldName ? { ...p, displayName: newName.trim() } : p));
    setTranscript(prev => prev.map(t => t.speaker === oldName ? { ...t, speaker: newName.trim() } : t));
  };

  // ── Start recording ────────────────────────────────────────────────────────
  const startRecording = useCallback(async () => {
    setError('');
    try {
      // Check browser support
      if (!speechRecognitionService.isSupported()) {
        throw new Error('Web Speech API is not supported in this browser. Please use Google Chrome, Safari, or Microsoft Edge.');
      }

      // 1. Call backend API to transition meeting to Live in DB
      const resApi = await fetch(`${API_BASE}/meeting/start-recording`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ meetingId })
      });
      if (!resApi.ok) {
        throw new Error('Failed to start recording session on backend.');
      }

      // 2. Request mic permission and start SpeechRecognition
      const speakerName = user?.name || 'Dr. Joyce (HOD)';

      speechRecognitionService.start(
        (result) => {
          const timestamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
          if (result.isFinal) {
            transcriptService.sendTranscriptUpdate({
              sessionId: meetingId || '',
              speaker: speakerName,
              text: result.text,
              timestamp
            });
          } else {
            transcriptService.sendTranscriptInterim(meetingId || '', speakerName, result.text);
          }
        },
        (errorMsg) => {
          setError(errorMsg);
        }
      );

      // 3. Connect microphone locally for raw backup stream if available
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 48000 }
        });
      } catch (err) {
        console.warn('Microphone stream raw backup not started:', err);
      }

      if (stream) {
        streamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
        const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64000 });
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0 && socketRef.current?.connected) {
            event.data.arrayBuffer().then(buf => {
              socketRef.current?.emit('audio_chunk', { meetingId, chunk: new Uint8Array(buf) });
            });
          }
        };
        recorder.start(250);
      }

      // 4. Emit start_recording to sync backend meeting status
      socketRef.current?.emit('start_recording', { meetingId });
      setRecording(true);
    } catch (err: any) {
      setError(err.message || 'Error starting meeting room recording.');
    }
  }, [meetingId, user]);

  // ── Stop recording ─────────────────────────────────────────────────────────
  const stopRecording = useCallback(() => {
    speechRecognitionService.stop();
    if (mediaRecorderRef.current) { mediaRecorderRef.current.stop(); mediaRecorderRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
    socketRef.current?.emit('stop_recording', { meetingId });
    setRecording(false);
    // After stopping, prompt MoM generation
    setTimeout(() => setShowMomModal(true), 600);
  }, [meetingId]);

  // ── Auto-save notes ────────────────────────────────────────────────────────
  const handleNotesChange = (value: string) => {
    setNotes(value);

    // Save to local storage for offline protection
    if (meetingId) {
      localStorage.setItem(`meeting_notes_${meetingId}`, value);
    }

    if (notesTimerRef.current) clearTimeout(notesTimerRef.current);
    notesTimerRef.current = setTimeout(() => {
      socketRef.current?.emit('save_notes', { meetingId, content: value });
    }, 1500);
  };

  // ── Generate MoM ──────────────────────────────────────────────────────────
  const generateMom = async () => {
    setGeneratingMom(true);
    setError('');
    try {
      // 1. Optionally set template_id on the meeting
      if (selectedTemplate) {
        await fetch(`${API_BASE}/meetings/${meetingId}`, {
          method: 'PUT',
          headers: getAuthHeaders(),
          body: JSON.stringify({ template_id: selectedTemplate }),
        });
      }
      // 2. Call the MoM generation endpoint
      const res = await fetch(`${API_BASE}/mom/${meetingId}/generate`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error('Generation failed');
      setMomDone(true);
      setTimeout(() => {
        navigate('/organizer');
      }, 2500);
    } catch (err: any) {
      setError('Failed to generate MoM. Please try from the dashboard.');
    } finally {
      setGeneratingMom(false);
    }
  };

  // ── Leave ─────────────────────────────────────────────────────────────────
  const leaveMeeting = () => {
    if (recording) stopRecording();
    socketRef.current?.disconnect();
    navigate('/organizer');
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  const activeParticipants = participants.filter(p => !p.leaveTime);

  return (
    <div className="lmr-root">
      <div className="lmr-bg" />

      {/* ── Top Bar ─────────────────────────────────────────────────────── */}
      <header className="lmr-topbar">
        <div className="lmr-topbar-left">
          <div className="lmr-logo-dot" />
          <div>
            <h2 className="lmr-title">{meeting?.title || `Meeting ${zoomMeetingId}`}</h2>
            <span className="lmr-subtitle">AI Recording Bot Active · ID: {zoomMeetingId || meetingId}</span>
          </div>
        </div>
        <div className="lmr-topbar-center">
          {recording && (
            <div className="lmr-timer">
              <span className="lmr-rec-dot" />
              <span className="lmr-rec-label">REC</span>
              <span className="lmr-rec-time">{fmtDur(elapsed)}</span>
            </div>
          )}
        </div>
        <div className="lmr-topbar-right">
          <div className={`lmr-badge ${connected ? 'live' : 'offline'}`}>
            <span className="lmr-badge-dot" />
            {connected ? 'Connected' : 'Connecting…'}
          </div>
          <button className="lmr-leave-btn" onClick={leaveMeeting}>✕ Leave</button>
        </div>
      </header>

      {/* ── Bot Status Banner ────────────────────────────────────────────── */}
      <div className={`lmr-bot-banner ${recording ? 'recording' : 'standby'}`}>
        <div className="lmr-bot-icon">🤖</div>
        <div className="lmr-bot-info">
          <span className="lmr-bot-title">
            {meetingEnded ? 'Meeting has ended' : recording ? 'AI Bot is recording & transcribing your meeting' : 'AI Bot is connected and standing by'}
          </span>
          <span className="lmr-bot-sub">
            {recording
              ? `Capturing audio · ${transcript.length} lines transcribed · Speaker diarization ON`
              : 'Click "Start Bot Recording" to begin live transcription and participant tracking'}
          </span>
        </div>
        {activeSpeaker && recording && (
          <div className="lmr-active-speaker-pill">
            <div className="lmr-sp-avatar-sm" style={{ background: getColor(activeSpeaker) }}>{getInitials(activeSpeaker)}</div>
            <div className="lmr-sound-bars">
              {[...Array(4)].map((_, i) => <div key={i} className="lmr-bar" style={{ animationDelay: `${i*0.12}s` }} />)}
            </div>
            <span>{activeSpeaker}</span>
          </div>
        )}
      </div>

      {/* ── Error ────────────────────────────────────────────────────────── */}
      {error && (
        <div className="lmr-error">⚠️ {error} <button onClick={() => setError('')}>✕</button></div>
      )}

      {/* ── Main 3-col Layout ────────────────────────────────────────────── */}
      <div className="lmr-body">

        {/* ── LEFT: Participants ──────────────────────────────────────────── */}
        <aside className="lmr-sidebar">
          <div className="lmr-sidebar-hd">
            <span>👥 Participants</span>
            <span className="lmr-count-pill">{activeParticipants.length}</span>
            <button className="lmr-add-btn" onClick={() => setShowAddParticipant(v => !v)} title="Add participant">＋</button>
          </div>

          {/* Add participant input */}
          {showAddParticipant && (
            <div className="lmr-add-form">
              <input
                className="lmr-add-input"
                placeholder="Participant name…"
                value={newParticipantName}
                onChange={e => setNewParticipantName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addParticipantManually()}
                autoFocus
              />
              <button className="lmr-add-confirm" onClick={addParticipantManually}>Add</button>
            </div>
          )}

          <div className="lmr-p-list">
            {activeParticipants.length === 0 ? (
              <div className="lmr-empty">
                <p>No participants yet</p>
                <p className="lmr-empty-sub">They'll appear automatically as they speak, or add them manually ＋</p>
              </div>
            ) : (
              activeParticipants.map(p => (
                <ParticipantCard
                  key={p.zoomUserId}
                  participant={p}
                  onRename={(oldName, newName) => renameSpeaker(oldName, newName)}
                />
              ))
            )}
          </div>

          {/* Controls */}
          <div className="lmr-ctrl-wrap">
            {!recording ? (
              <button className="lmr-ctrl start" onClick={startRecording} disabled={!connected}>
                <span className="lmr-ctrl-dot" />
                Start Bot Recording
              </button>
            ) : (
              <button className="lmr-ctrl stop" onClick={stopRecording}>
                <span className="lmr-ctrl-sq" />
                Stop &amp; Generate MoM
              </button>
            )}
          </div>
        </aside>

        {/* ── CENTER: Transcript / Participants / Notes ───────────────────── */}
        <main className="lmr-main">
          <div className="lmr-tabs">
            {(['transcript','participants','notes'] as const).map(tab => (
              <button key={tab} className={`lmr-tab ${activePanel === tab ? 'active' : ''}`} onClick={() => setActivePanel(tab)}>
                {tab === 'transcript' && '🎙️ Live Transcript'}
                {tab === 'participants' && '👥 Participants'}
                {tab === 'notes' && '📋 Notes'}
              </button>
            ))}
          </div>

          {/* ── Transcript ───────────────────────────────────────────────── */}
          {activePanel === 'transcript' && (
            <div className="lmr-transcript-wrap">
              {transcript.length === 0 && !interimText ? (
                <div className="lmr-empty-state">
                  <div className={`lmr-mic-icon ${recording ? 'pulse' : ''}`}>🎙️</div>
                  <p className="lmr-empty-title">{recording ? 'Listening…' : 'Transcript will appear here'}</p>
                  <p className="lmr-empty-sub">{recording ? 'Speak into your mic — AI is transcribing in real time' : 'Start recording to begin live transcription'}</p>
                </div>
              ) : (
                <div className="lmr-transcript-msgs">
                  {transcript.map((line, idx) => {
                    const prevSpeaker = idx > 0 ? transcript[idx - 1].speaker : null;
                    const showHeader = line.speaker !== prevSpeaker;
                    return (
                      <div key={line.id || idx} className="lmr-entry">
                        {showHeader && (
                          <div className="lmr-entry-hd">
                            <div className="lmr-e-avatar" style={{ background: getColor(line.speaker) }}>{getInitials(line.speaker)}</div>
                            <span className="lmr-e-name">{line.speaker}</span>
                            <span className="lmr-e-time">{line.timestamp}</span>
                          </div>
                        )}
                        <div className={`lmr-bubble ${!showHeader ? 'cont' : ''}`}>{line.text}</div>
                      </div>
                    );
                  })}
                  {interimText && (
                    <div className="lmr-entry interim">
                      <div className="lmr-entry-hd">
                        <div className="lmr-e-avatar" style={{ background: getColor(interimText.speaker) }}>{getInitials(interimText.speaker)}</div>
                        <span className="lmr-e-name">{interimText.speaker}</span>
                        <span className="lmr-e-time">…</span>
                      </div>
                      <div className="lmr-bubble interim-bubble">{interimText.text}<span className="lmr-cursor" /></div>
                    </div>
                  )}
                  <div ref={transcriptEndRef} />
                </div>
              )}
            </div>
          )}

          {/* ── Participants (full panel) ─────────────────────────────────── */}
          {activePanel === 'participants' && (
            <div className="lmr-panel-scroll">
              <div className="lmr-p-tip">💡 Participants are auto-detected from speaker diarization. You can rename "Speaker 1", "Speaker 2" etc.</div>
              <div className="lmr-p-grid">
                {participants.map(p => (
                  <ParticipantCard
                    key={p.zoomUserId}
                    participant={p}
                    onRename={(oldName, newName) => renameSpeaker(oldName, newName)}
                    expanded
                  />
                ))}
              </div>
              <div className="lmr-add-full">
                <input
                  className="lmr-add-input"
                  placeholder="Add participant by name…"
                  value={newParticipantName}
                  onChange={e => setNewParticipantName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addParticipantManually()}
                />
                <button className="lmr-add-confirm" onClick={addParticipantManually}>＋ Add</button>
              </div>
            </div>
          )}

          {/* ── Notes ────────────────────────────────────────────────────── */}
          {activePanel === 'notes' && (
            <div className="lmr-notes-panel">
              <div className="lmr-notes-bar">
                <span className="lmr-notes-lbl">📋 Live Meeting Notes</span>
                {notesSaved && <span className="lmr-notes-saved">✓ Auto-saved</span>}
              </div>
              <textarea
                className="lmr-notes-ta"
                value={notes}
                onChange={e => handleNotesChange(e.target.value)}
                placeholder="Type notes here… auto-saved every 1.5s"
              />
            </div>
          )}
        </main>

        {/* ── RIGHT: AI Status ─────────────────────────────────────────────── */}
        <aside className="lmr-right">
          <div className="lmr-ai-card">
            <div className="lmr-ai-hd">
              <div className={`lmr-ai-orb ${recording ? 'active' : ''}`}>✨</div>
              <div>
                <p className="lmr-ai-title">AI Bot Status</p>
                <p className={`lmr-ai-sub ${recording ? 'on' : 'off'}`}>{recording ? '● Recording live' : '○ Standby'}</p>
              </div>
            </div>
            <div className="lmr-stats-grid">
              <div className="lmr-stat"><span className="lmr-stat-v">{transcript.length}</span><span className="lmr-stat-l">Lines</span></div>
              <div className="lmr-stat"><span className="lmr-stat-v">{activeParticipants.length}</span><span className="lmr-stat-l">Participants</span></div>
              <div className="lmr-stat"><span className="lmr-stat-v">{fmtDur(elapsed)}</span><span className="lmr-stat-l">Duration</span></div>
            </div>
            <div className="lmr-features">
              {[
                { label: 'Microphone Capture', status: aiStatuses.micCapture ? 'on' : 'off' },
                { label: 'Live Transcription', status: aiStatuses.liveTranscription ? 'on' : 'off' },
                { label: 'Speaker Diarization', status: recording ? 'pending' : 'off' },
                { label: 'Participant Tracking', status: aiStatuses.participantTracking ? 'on' : 'off' },
                { label: 'Auto MoM Ready', status: aiStatuses.autoMomReady ? 'on' : 'off' },
              ].map(f => (
                <div key={f.label} className="lmr-feat-row">
                  <span className={`lmr-feat-dot ${f.status}`} />
                  <span className="lmr-feat-lbl">{f.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Speaker breakdown */}
          {transcript.length > 0 && (
            <div className="lmr-spk-card">
              <p className="lmr-spk-title">Speaking Time</p>
              {Array.from(new Set(transcript.map(t => t.speaker))).map(spk => {
                const cnt = transcript.filter(t => t.speaker === spk).length;
                const pct = Math.round((cnt / transcript.length) * 100);
                return (
                  <div key={spk} className="lmr-spk-row">
                    <div className="lmr-sp-av" style={{ background: getColor(spk) }}>{getInitials(spk)}</div>
                    <div className="lmr-sp-det">
                      <div className="lmr-sp-top"><span className="lmr-sp-nm">{spk}</span><span className="lmr-sp-pc">{pct}%</span></div>
                      <div className="lmr-sp-bar"><div className="lmr-sp-fill" style={{ width: `${pct}%`, background: getColor(spk) }} /></div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick actions */}
          <div className="lmr-quick-actions">
            <button className="lmr-qa-btn" onClick={() => setShowMomModal(true)} disabled={transcript.length === 0}>
              📄 Generate MoM
            </button>
            <button className="lmr-qa-btn secondary" onClick={leaveMeeting}>
              🚪 Leave Meeting
            </button>
          </div>
        </aside>
      </div>

      {/* ── Post-Meeting MoM Modal ───────────────────────────────────────────── */}
      {showMomModal && (
        <div className="lmr-modal-overlay">
          <div className="lmr-modal">
            {momDone ? (
              <div className="lmr-modal-success">
                <div className="lmr-success-icon">✅</div>
                <h3>Minutes of Meeting Generated!</h3>
                <p>Redirecting to your dashboard…</p>
              </div>
            ) : (
              <>
                <div className="lmr-modal-hd">
                  <h3>📄 Generate Minutes of Meeting</h3>
                  <p>Your transcript has <strong>{transcript.length} lines</strong> from <strong>{new Set(transcript.map(t => t.speaker)).size} speakers</strong>. Select a template and let AI create the MoM.</p>
                </div>

                <div className="lmr-modal-section">
                  <label className="lmr-modal-lbl">Choose Template</label>
                  <div className="lmr-template-list">
                    <div
                      className={`lmr-template-card ${selectedTemplate === null ? 'selected' : ''}`}
                      onClick={() => setSelectedTemplate(null)}
                    >
                      <div className="lmr-t-icon">📝</div>
                      <div>
                        <p className="lmr-t-name">Default Template</p>
                        <p className="lmr-t-desc">Standard MoM format with summary, decisions, and action items</p>
                      </div>
                    </div>
                    {templates.map(t => (
                      <div
                        key={t.id}
                        className={`lmr-template-card ${selectedTemplate === t.id ? 'selected' : ''}`}
                        onClick={() => setSelectedTemplate(t.id)}
                      >
                        <div className="lmr-t-icon">📋</div>
                        <div>
                          <p className="lmr-t-name">{t.name}</p>
                          <p className="lmr-t-desc">{t.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Transcript preview */}
                <div className="lmr-modal-section">
                  <label className="lmr-modal-lbl">Transcript Preview</label>
                  <div className="lmr-transcript-preview">
                    {transcript.slice(-6).map((line, i) => (
                      <div key={i} className="lmr-prev-line">
                        <span className="lmr-prev-spk" style={{ color: getColor(line.speaker) }}>{line.speaker}</span>
                        <span className="lmr-prev-txt">{line.text}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {error && <div className="lmr-modal-err">⚠️ {error}</div>}

                <div className="lmr-modal-actions">
                  <button className="lmr-modal-cancel" onClick={() => setShowMomModal(false)}>Later</button>
                  <button className="lmr-modal-generate" onClick={generateMom} disabled={generatingMom}>
                    {generatingMom ? (
                      <><span className="lmr-spinner" /> Generating with AI…</>
                    ) : (
                      '✨ Generate MoM'
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Styles ──────────────────────────────────────────────────────────── */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

        .lmr-root { font-family: 'Inter', sans-serif; min-height: 100vh; display: flex; flex-direction: column; background: #070b13; color: #e2e8f0; position: relative; overflow: hidden; }
        .lmr-bg { position: fixed; inset: 0; background: radial-gradient(ellipse 50% 40% at 15% 15%, rgba(59,130,246,.08) 0%, transparent 70%), radial-gradient(ellipse 40% 50% at 85% 85%, rgba(139,92,246,.06) 0%, transparent 70%); pointer-events: none; z-index: 0; }
        .lmr-root > * { position: relative; z-index: 1; }

        /* Topbar */
        .lmr-topbar { display: flex; align-items: center; justify-content: space-between; padding: .875rem 1.5rem; background: rgba(255,255,255,.03); border-bottom: 1px solid rgba(255,255,255,.06); gap: 1rem; flex-shrink: 0; }
        .lmr-topbar-left { display: flex; align-items: center; gap: .75rem; }
        .lmr-topbar-center { flex: 1; display: flex; justify-content: center; }
        .lmr-topbar-right { display: flex; align-items: center; gap: .625rem; }
        .lmr-logo-dot { width: 10px; height: 10px; background: linear-gradient(135deg,#3b82f6,#8b5cf6); border-radius: 50%; box-shadow: 0 0 12px rgba(59,130,246,.6); flex-shrink: 0; }
        .lmr-title { font-size: .9375rem; font-weight: 700; color: #f1f5f9; margin: 0; }
        .lmr-subtitle { font-size: .75rem; color: #475569; }
        .lmr-timer { display: flex; align-items: center; gap: .5rem; background: rgba(239,68,68,.1); border: 1px solid rgba(239,68,68,.2); border-radius: 20px; padding: .3rem .875rem; }
        .lmr-rec-dot { width: 8px; height: 8px; background: #ef4444; border-radius: 50%; animation: pulse-r 1.2s ease-in-out infinite; }
        @keyframes pulse-r { 0%,100%{opacity:1} 50%{opacity:.5} }
        .lmr-rec-label { font-size: .7rem; color: #f87171; font-weight: 700; letter-spacing: .05em; }
        .lmr-rec-time { font-size: .875rem; color: #fca5a5; font-weight: 600; font-variant-numeric: tabular-nums; }
        .lmr-badge { display: flex; align-items: center; gap: .375rem; padding: .3rem .75rem; border-radius: 20px; font-size: .8125rem; font-weight: 500; }
        .lmr-badge.live { background: rgba(16,185,129,.1); border: 1px solid rgba(16,185,129,.25); color: #34d399; }
        .lmr-badge.offline { background: rgba(100,116,139,.1); border: 1px solid rgba(100,116,139,.2); color: #64748b; }
        .lmr-badge-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; animation: pulse-r 2s infinite; }
        .lmr-leave-btn { background: rgba(239,68,68,.1); border: 1px solid rgba(239,68,68,.2); color: #f87171; padding: .4rem 1rem; border-radius: 10px; font-size: .875rem; font-weight: 500; cursor: pointer; font-family: inherit; transition: all .2s; }
        .lmr-leave-btn:hover { background: rgba(239,68,68,.2); }

        /* Bot Banner */
        .lmr-bot-banner { display: flex; align-items: center; gap: 1rem; padding: .75rem 1.5rem; border-bottom: 1px solid rgba(255,255,255,.05); transition: all .3s; flex-shrink: 0; flex-wrap: wrap; }
        .lmr-bot-banner.recording { background: linear-gradient(90deg,rgba(239,68,68,.07),rgba(59,130,246,.05),transparent); border-bottom-color: rgba(239,68,68,.12); }
        .lmr-bot-banner.standby { background: rgba(255,255,255,.02); }
        .lmr-bot-icon { font-size: 1.5rem; }
        .lmr-bot-info { display: flex; flex-direction: column; flex: 1; min-width: 200px; }
        .lmr-bot-title { font-size: .875rem; color: #f1f5f9; font-weight: 600; }
        .lmr-bot-sub { font-size: .75rem; color: #64748b; }
        .lmr-active-speaker-pill { display: flex; align-items: center; gap: .5rem; background: rgba(59,130,246,.1); border: 1px solid rgba(59,130,246,.2); border-radius: 20px; padding: .35rem .875rem; font-size: .8125rem; color: #93c5fd; font-weight: 500; }
        .lmr-sp-avatar-sm { width: 24px; height: 24px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-size: .625rem; font-weight: 700; color: white; }
        .lmr-sound-bars { display: flex; align-items: center; gap: 2px; }
        .lmr-bar { width: 3px; border-radius: 2px; background: #60a5fa; animation: sb .7s ease-in-out infinite alternate; }
        .lmr-bar:nth-child(1){height:8px} .lmr-bar:nth-child(2){height:14px} .lmr-bar:nth-child(3){height:10px} .lmr-bar:nth-child(4){height:16px}
        @keyframes sb { from{transform:scaleY(.3)} to{transform:scaleY(1)} }

        /* Error */
        .lmr-error { display: flex; justify-content: space-between; align-items: center; padding: .625rem 1.5rem; background: rgba(239,68,68,.1); border-bottom: 1px solid rgba(239,68,68,.2); color: #fca5a5; font-size: .875rem; flex-shrink: 0; }
        .lmr-error button { background: none; border: none; color: #f87171; cursor: pointer; font-size: 1rem; }

        /* Body */
        .lmr-body { flex: 1; display: grid; grid-template-columns: 260px 1fr 280px; overflow: hidden; min-height: 0; }

        /* Sidebar */
        .lmr-sidebar { border-right: 1px solid rgba(255,255,255,.06); display: flex; flex-direction: column; overflow: hidden; background: rgba(255,255,255,.015); }
        .lmr-sidebar-hd { display: flex; align-items: center; gap: .5rem; padding: .875rem 1rem; border-bottom: 1px solid rgba(255,255,255,.05); font-size: .8rem; color: #64748b; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; }
        .lmr-count-pill { background: rgba(59,130,246,.15); color: #60a5fa; border-radius: 10px; padding: .1rem .45rem; font-size: .75rem; margin-left: auto; }
        .lmr-add-btn { width: 22px; height: 22px; border-radius: 6px; background: rgba(59,130,246,.15); border: 1px solid rgba(59,130,246,.25); color: #60a5fa; cursor: pointer; font-size: .9rem; display: flex; align-items: center; justify-content: center; transition: all .2s; }
        .lmr-add-btn:hover { background: rgba(59,130,246,.25); }
        .lmr-add-form { display: flex; gap: .5rem; padding: .625rem .875rem; border-bottom: 1px solid rgba(255,255,255,.05); }
        .lmr-add-input { flex: 1; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.1); border-radius: 8px; padding: .45rem .625rem; color: #f1f5f9; font-size: .8125rem; outline: none; font-family: inherit; }
        .lmr-add-input:focus { border-color: rgba(59,130,246,.5); }
        .lmr-add-confirm { background: rgba(59,130,246,.2); border: 1px solid rgba(59,130,246,.3); color: #60a5fa; border-radius: 8px; padding: .45rem .75rem; font-size: .8125rem; font-weight: 600; cursor: pointer; font-family: inherit; white-space: nowrap; }
        .lmr-p-list { flex: 1; overflow-y: auto; padding: .5rem .625rem; }
        .lmr-p-list::-webkit-scrollbar { width: 4px; }
        .lmr-p-list::-webkit-scrollbar-thumb { background: rgba(255,255,255,.08); border-radius: 4px; }
        .lmr-empty { padding: 1.5rem 1rem; text-align: center; color: #334155; }
        .lmr-empty p { margin: 0 0 .375rem; font-size: .8125rem; color: #475569; }
        .lmr-empty-sub { font-size: .75rem !important; color: #334155 !important; }
        .lmr-ctrl-wrap { padding: .75rem; border-top: 1px solid rgba(255,255,255,.05); display: flex; flex-direction: column; gap: .5rem; }
        .lmr-ctrl { display: flex; align-items: center; justify-content: center; gap: .5rem; padding: .7rem 1rem; border-radius: 10px; font-size: .8125rem; font-weight: 600; cursor: pointer; border: none; font-family: inherit; transition: all .2s; width: 100%; }
        .lmr-ctrl.start { background: linear-gradient(135deg,rgba(59,130,246,.2),rgba(99,102,241,.2)); border: 1px solid rgba(59,130,246,.3); color: #60a5fa; }
        .lmr-ctrl.start:hover:not(:disabled) { background: linear-gradient(135deg,rgba(59,130,246,.3),rgba(99,102,241,.3)); }
        .lmr-ctrl.start:disabled { opacity: .4; cursor: not-allowed; }
        .lmr-ctrl.stop { background: rgba(239,68,68,.15); border: 1px solid rgba(239,68,68,.3); color: #f87171; }
        .lmr-ctrl.stop:hover { background: rgba(239,68,68,.25); }
        .lmr-ctrl-dot { width: 8px; height: 8px; border-radius: 50%; background: #60a5fa; animation: pulse-r 1.5s infinite; }
        .lmr-ctrl-sq { width: 8px; height: 8px; border-radius: 2px; background: #f87171; }

        /* Main panel */
        .lmr-main { display: flex; flex-direction: column; overflow: hidden; }
        .lmr-tabs { display: flex; border-bottom: 1px solid rgba(255,255,255,.06); flex-shrink: 0; }
        .lmr-tab { flex: 1; padding: .875rem 1rem; background: none; border: none; border-bottom: 2px solid transparent; color: #475569; font-size: .875rem; font-weight: 500; cursor: pointer; font-family: inherit; transition: all .2s; }
        .lmr-tab.active { color: #60a5fa; border-bottom-color: #3b82f6; }
        .lmr-tab:hover:not(.active) { color: #94a3b8; }

        /* Transcript */
        .lmr-transcript-wrap { flex: 1; overflow-y: auto; padding: 1.25rem; display: flex; flex-direction: column; }
        .lmr-transcript-wrap::-webkit-scrollbar { width: 5px; }
        .lmr-transcript-wrap::-webkit-scrollbar-thumb { background: rgba(255,255,255,.06); border-radius: 4px; }
        .lmr-empty-state { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .875rem; text-align: center; }
        .lmr-mic-icon { font-size: 3rem; opacity: .3; }
        .lmr-mic-icon.pulse { animation: pulse-r 1.5s ease-in-out infinite; opacity: 1; }
        .lmr-empty-title { font-size: 1rem; color: #64748b; font-weight: 500; margin: 0; }
        .lmr-empty-sub { font-size: .875rem; color: #334155; margin: 0; max-width: 300px; }
        .lmr-transcript-msgs { display: flex; flex-direction: column; gap: .625rem; }
        .lmr-entry { display: flex; flex-direction: column; gap: .3rem; }
        .lmr-entry.interim { opacity: .7; }
        .lmr-entry-hd { display: flex; align-items: center; gap: .5rem; margin-top: .25rem; }
        .lmr-e-avatar { width: 26px; height: 26px; border-radius: 7px; display: flex; align-items: center; justify-content: center; font-size: .6875rem; font-weight: 700; color: white; flex-shrink: 0; }
        .lmr-e-name { font-size: .875rem; color: #94a3b8; font-weight: 600; }
        .lmr-e-time { font-size: .75rem; color: #334155; margin-left: auto; }
        .lmr-bubble { background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.06); border-radius: 12px 12px 12px 4px; padding: .625rem .875rem; font-size: .9375rem; color: #cbd5e1; line-height: 1.6; margin-left: 2rem; word-wrap: break-word; }
        .lmr-bubble.cont { border-top-left-radius: 4px; margin-top: -.25rem; }
        .interim-bubble { border-style: dashed; border-color: rgba(59,130,246,.2); color: #64748b; }
        .lmr-cursor { display: inline-block; width: 2px; height: 14px; background: #60a5fa; margin-left: 2px; vertical-align: text-bottom; animation: blink 1s step-end infinite; }
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }

        /* Panel scroll */
        .lmr-panel-scroll { flex: 1; overflow-y: auto; padding: 1.25rem; }
        .lmr-p-tip { background: rgba(59,130,246,.07); border: 1px solid rgba(59,130,246,.15); border-radius: 10px; padding: .75rem 1rem; font-size: .8125rem; color: #93c5fd; margin-bottom: 1rem; line-height: 1.5; }
        .lmr-p-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px,1fr)); gap: .75rem; margin-bottom: 1rem; }
        .lmr-add-full { display: flex; gap: .75rem; }

        /* Notes */
        .lmr-notes-panel { flex: 1; display: flex; flex-direction: column; padding: 1.25rem; overflow: hidden; }
        .lmr-notes-bar { display: flex; align-items: center; justify-content: space-between; margin-bottom: .75rem; font-size: .875rem; }
        .lmr-notes-lbl { color: #64748b; font-weight: 600; }
        .lmr-notes-saved { color: #34d399; font-size: .8125rem; }
        .lmr-notes-ta { flex: 1; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.07); border-radius: 14px; padding: 1rem; color: #cbd5e1; font-size: .9375rem; font-family: inherit; resize: none; outline: none; line-height: 1.7; }
        .lmr-notes-ta::placeholder { color: #334155; }
        .lmr-notes-ta:focus { border-color: rgba(59,130,246,.3); }

        /* Right panel */
        .lmr-right { border-left: 1px solid rgba(255,255,255,.06); overflow-y: auto; padding: 1rem; display: flex; flex-direction: column; gap: 1rem; background: rgba(255,255,255,.015); }
        .lmr-right::-webkit-scrollbar { width: 4px; }
        .lmr-right::-webkit-scrollbar-thumb { background: rgba(255,255,255,.06); border-radius: 4px; }
        .lmr-ai-card { background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.07); border-radius: 16px; padding: 1.125rem; }
        .lmr-ai-hd { display: flex; align-items: center; gap: .75rem; margin-bottom: 1rem; }
        .lmr-ai-orb { width: 44px; height: 44px; border-radius: 12px; background: rgba(59,130,246,.1); border: 1px solid rgba(59,130,246,.2); display: flex; align-items: center; justify-content: center; font-size: 1.25rem; transition: all .3s; }
        .lmr-ai-orb.active { background: rgba(59,130,246,.2); border-color: rgba(59,130,246,.4); box-shadow: 0 0 20px rgba(59,130,246,.3); animation: orb-p 2s ease-in-out infinite; }
        @keyframes orb-p { 0%,100%{box-shadow:0 0 20px rgba(59,130,246,.3)} 50%{box-shadow:0 0 35px rgba(59,130,246,.5)} }
        .lmr-ai-title { font-size: .875rem; color: #f1f5f9; font-weight: 600; margin: 0; }
        .lmr-ai-sub { font-size: .75rem; margin: 0; }
        .lmr-ai-sub.on { color: #34d399; }
        .lmr-ai-sub.off { color: #475569; }
        .lmr-stats-grid { display: grid; grid-template-columns: repeat(3,1fr); gap: .5rem; margin-bottom: 1rem; }
        .lmr-stat { display: flex; flex-direction: column; align-items: center; background: rgba(255,255,255,.03); border-radius: 10px; padding: .625rem .25rem; }
        .lmr-stat-v { font-size: 1rem; font-weight: 700; color: #f1f5f9; font-variant-numeric: tabular-nums; }
        .lmr-stat-l { font-size: .6875rem; color: #475569; text-transform: uppercase; letter-spacing: .04em; }
        .lmr-features { display: flex; flex-direction: column; gap: .5rem; }
        .lmr-feat-row { display: flex; align-items: center; gap: .5rem; }
        .lmr-feat-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
        .lmr-feat-dot.on { background: #34d399; box-shadow: 0 0 6px rgba(52,211,153,.5); }
        .lmr-feat-dot.pending { background: #f59e0b; box-shadow: 0 0 6px rgba(245,158,11,.5); }
        .lmr-feat-dot.off { background: #1e293b; }
        .lmr-feat-lbl { font-size: .8125rem; color: #64748b; }
        .lmr-spk-card { background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.07); border-radius: 16px; padding: 1.125rem; }
        .lmr-spk-title { font-size: .8125rem; color: #64748b; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; margin: 0 0 .875rem; }
        .lmr-spk-row { display: flex; align-items: center; gap: .625rem; margin-bottom: .75rem; }
        .lmr-sp-av { width: 30px; height: 30px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: .6875rem; font-weight: 700; color: white; flex-shrink: 0; }
        .lmr-sp-det { flex: 1; min-width: 0; }
        .lmr-sp-top { display: flex; justify-content: space-between; margin-bottom: .25rem; }
        .lmr-sp-nm { font-size: .8125rem; color: #94a3b8; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .lmr-sp-pc { font-size: .75rem; color: #64748b; flex-shrink: 0; }
        .lmr-sp-bar { height: 3px; background: rgba(255,255,255,.06); border-radius: 2px; overflow: hidden; }
        .lmr-sp-fill { height: 100%; border-radius: 2px; transition: width .5s ease; }
        .lmr-quick-actions { display: flex; flex-direction: column; gap: .5rem; }
        .lmr-qa-btn { padding: .7rem 1rem; border-radius: 10px; font-size: .8125rem; font-weight: 600; cursor: pointer; border: none; font-family: inherit; transition: all .2s; background: rgba(16,185,129,.1); border: 1px solid rgba(16,185,129,.2); color: #34d399; }
        .lmr-qa-btn:disabled { opacity: .4; cursor: not-allowed; }
        .lmr-qa-btn:not(:disabled):hover { background: rgba(16,185,129,.2); }
        .lmr-qa-btn.secondary { background: rgba(100,116,139,.08); border-color: rgba(100,116,139,.2); color: #64748b; }
        .lmr-qa-btn.secondary:hover { background: rgba(100,116,139,.15); color: #94a3b8; }

        /* Modal */
        .lmr-modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.7); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 1rem; }
        .lmr-modal { background: #0f172a; border: 1px solid rgba(255,255,255,.1); border-radius: 20px; width: 100%; max-width: 600px; max-height: 90vh; overflow-y: auto; padding: 2rem; display: flex; flex-direction: column; gap: 1.5rem; box-shadow: 0 40px 80px rgba(0,0,0,.5); }
        .lmr-modal::-webkit-scrollbar { width: 5px; }
        .lmr-modal::-webkit-scrollbar-thumb { background: rgba(255,255,255,.08); border-radius: 4px; }
        .lmr-modal-hd h3 { font-size: 1.25rem; font-weight: 700; color: #f1f5f9; margin: 0 0 .5rem; }
        .lmr-modal-hd p { font-size: .875rem; color: #64748b; margin: 0; line-height: 1.6; }
        .lmr-modal-hd strong { color: #93c5fd; }
        .lmr-modal-section { display: flex; flex-direction: column; gap: .75rem; }
        .lmr-modal-lbl { font-size: .8125rem; color: #64748b; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; }
        .lmr-template-list { display: flex; flex-direction: column; gap: .625rem; }
        .lmr-template-card { display: flex; align-items: flex-start; gap: .875rem; padding: .875rem 1rem; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.07); border-radius: 12px; cursor: pointer; transition: all .2s; }
        .lmr-template-card:hover { border-color: rgba(59,130,246,.3); background: rgba(59,130,246,.05); }
        .lmr-template-card.selected { border-color: rgba(59,130,246,.5); background: rgba(59,130,246,.08); box-shadow: 0 0 0 2px rgba(59,130,246,.2); }
        .lmr-t-icon { font-size: 1.5rem; flex-shrink: 0; }
        .lmr-t-name { font-size: .9375rem; color: #f1f5f9; font-weight: 600; margin: 0 0 .25rem; }
        .lmr-t-desc { font-size: .8125rem; color: #64748b; margin: 0; }
        .lmr-transcript-preview { background: rgba(0,0,0,.3); border-radius: 10px; padding: 1rem; display: flex; flex-direction: column; gap: .5rem; max-height: 150px; overflow-y: auto; }
        .lmr-prev-line { display: flex; gap: .625rem; font-size: .8125rem; }
        .lmr-prev-spk { font-weight: 700; flex-shrink: 0; min-width: 80px; }
        .lmr-prev-txt { color: #94a3b8; }
        .lmr-modal-err { background: rgba(239,68,68,.1); border: 1px solid rgba(239,68,68,.2); border-radius: 10px; padding: .75rem 1rem; color: #fca5a5; font-size: .875rem; }
        .lmr-modal-actions { display: flex; gap: .75rem; justify-content: flex-end; }
        .lmr-modal-cancel { background: transparent; border: 1px solid rgba(255,255,255,.1); color: #64748b; padding: .75rem 1.25rem; border-radius: 12px; font-size: .9375rem; font-weight: 500; cursor: pointer; font-family: inherit; transition: all .2s; }
        .lmr-modal-cancel:hover { border-color: rgba(255,255,255,.2); color: #94a3b8; }
        .lmr-modal-generate { background: linear-gradient(135deg,#3b82f6,#6366f1); border: none; color: white; padding: .75rem 1.5rem; border-radius: 12px; font-size: .9375rem; font-weight: 600; cursor: pointer; font-family: inherit; display: flex; align-items: center; gap: .5rem; transition: all .25s; box-shadow: 0 4px 20px rgba(59,130,246,.3); }
        .lmr-modal-generate:hover:not(:disabled) { box-shadow: 0 8px 30px rgba(59,130,246,.5); transform: translateY(-1px); }
        .lmr-modal-generate:disabled { opacity: .6; cursor: not-allowed; }
        .lmr-spinner { width: 16px; height: 16px; border: 2px solid rgba(255,255,255,.3); border-top-color: white; border-radius: 50%; animation: spin .8s linear infinite; display: inline-block; }
        @keyframes spin { to{transform:rotate(360deg)} }
        .lmr-modal-success { display: flex; flex-direction: column; align-items: center; gap: 1rem; padding: 2rem; text-align: center; }
        .lmr-success-icon { font-size: 3rem; }
        .lmr-modal-success h3 { font-size: 1.25rem; color: #34d399; margin: 0; }
        .lmr-modal-success p { color: #64748b; margin: 0; }

        @media (max-width: 1100px) { .lmr-body { grid-template-columns: 220px 1fr; } .lmr-right { display: none; } }
        @media (max-width: 768px) { .lmr-body { grid-template-columns: 1fr; } .lmr-sidebar { display: none; } }
      `}</style>
    </div>
  );
};

// ─── Participant Card (reusable) ──────────────────────────────────────────────
const ParticipantCard: React.FC<{
  participant: Participant;
  onRename: (old: string, newName: string) => void;
  expanded?: boolean;
}> = ({ participant: p, onRename, expanded }) => {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(p.displayName);

  const submit = () => {
    if (val.trim() && val !== p.displayName) onRename(p.displayName, val.trim());
    setEditing(false);
  };

  if (expanded) {
    return (
      <div className={`lmr-pcard ${p.isSpeaking ? 'speaking' : ''} ${p.leaveTime ? 'left' : ''}`}
        style={{ background: p.isSpeaking ? 'rgba(59,130,246,.07)' : 'rgba(255,255,255,.03)', border: `1px solid ${p.isSpeaking ? 'rgba(59,130,246,.25)' : 'rgba(255,255,255,.06)'}`, borderRadius: 14, padding: '1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '.5rem', cursor: 'default' }}>
        <div style={{ width: 48, height: 48, borderRadius: 13, background: p.leaveTime ? '#1e293b' : getColor(p.displayName), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1rem', fontWeight: 700, color: 'white', position: 'relative', boxShadow: p.isSpeaking ? `0 0 20px ${getColor(p.displayName)}55` : 'none' }}>
          {getInitials(p.displayName)}
          {p.isSpeaking && <span style={{ position: 'absolute', inset: -4, borderRadius: 16, border: `2px solid ${getColor(p.displayName)}`, animation: 'ring-p 1.5s ease-in-out infinite' }} />}
        </div>
        {editing ? (
          <input value={val} onChange={e => setVal(e.target.value)} onBlur={submit} onKeyDown={e => e.key === 'Enter' && submit()} autoFocus
            style={{ background: 'rgba(255,255,255,.07)', border: '1px solid rgba(59,130,246,.4)', borderRadius: 6, padding: '.25rem .5rem', color: '#f1f5f9', fontSize: '.8125rem', outline: 'none', width: '100%', textAlign: 'center', fontFamily: 'inherit' }} />
        ) : (
          <span onClick={() => setEditing(true)} title="Click to rename" style={{ fontSize: '.875rem', color: '#cbd5e1', fontWeight: 500, cursor: 'pointer', textAlign: 'center' }}>
            {p.displayName} {p.isHost && <span style={{ fontSize: '.625rem', background: 'rgba(251,191,36,.1)', color: '#fbbf24', borderRadius: 4, padding: '0 .3rem' }}>HOST</span>}
          </span>
        )}
        <span style={{ fontSize: '.75rem', color: p.leaveTime ? '#475569' : p.isSpeaking ? '#34d399' : '#64748b' }}>
          {p.leaveTime ? 'Left' : p.isSpeaking ? '🎙️ Speaking' : 'Present'}
        </span>
        {p.displayName.startsWith('Speaker ') && !editing && (
          <button onClick={() => setEditing(true)} style={{ fontSize: '.6875rem', background: 'rgba(59,130,246,.1)', border: '1px solid rgba(59,130,246,.2)', color: '#60a5fa', borderRadius: 6, padding: '.2rem .5rem', cursor: 'pointer', fontFamily: 'inherit' }}>✏️ Rename</button>
        )}
      </div>
    );
  }

  // Compact version for sidebar
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '.625rem', padding: '.5rem .625rem', borderRadius: 10, marginBottom: '.25rem', background: p.isSpeaking ? 'rgba(59,130,246,.08)' : 'transparent', border: `1px solid ${p.isSpeaking ? 'rgba(59,130,246,.15)' : 'transparent'}`, transition: 'all .2s' }}>
      <div style={{ width: 30, height: 30, borderRadius: 8, background: p.leaveTime ? '#1e293b' : getColor(p.displayName), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '.6875rem', fontWeight: 700, color: 'white', flexShrink: 0, position: 'relative' }}>
        {getInitials(p.displayName)}
        {p.isSpeaking && <span style={{ position: 'absolute', inset: -3, borderRadius: 10, border: `2px solid ${getColor(p.displayName)}`, animation: 'ring-p 1.5s ease-in-out infinite' }} />}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
        {editing ? (
          <input value={val} onChange={e => setVal(e.target.value)} onBlur={submit} onKeyDown={e => e.key === 'Enter' && submit()} autoFocus
            style={{ background: 'rgba(255,255,255,.07)', border: '1px solid rgba(59,130,246,.4)', borderRadius: 6, padding: '.2rem .4rem', color: '#f1f5f9', fontSize: '.8125rem', outline: 'none', fontFamily: 'inherit', width: '100%' }} />
        ) : (
          <span style={{ fontSize: '.875rem', color: '#cbd5e1', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.displayName} {p.isHost && '👑'}</span>
        )}
        <span style={{ fontSize: '.6875rem', color: p.isSpeaking ? '#34d399' : '#475569' }}>
          {p.leaveTime ? 'Left' : p.isSpeaking ? '🎙️ Speaking' : 'Present'}
        </span>
      </div>
      {p.displayName.startsWith('Speaker ') && !editing && (
        <button onClick={() => setEditing(true)} style={{ fontSize: '.625rem', background: 'none', border: '1px solid rgba(255,255,255,.08)', color: '#475569', borderRadius: 4, padding: '.15rem .375rem', cursor: 'pointer', fontFamily: 'inherit' }}>✏️</button>
      )}
    </div>
  );
};
