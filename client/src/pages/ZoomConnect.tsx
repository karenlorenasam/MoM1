import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';

const API_URL = 'http://localhost:5001';

export const ZoomConnect: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [meetingInput, setMeetingInput] = useState('');
  const [passcode, setPasscode] = useState('');
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [inputMode, setInputMode] = useState<'id' | 'link'>('id');

  useEffect(() => {
    document.title = 'Connect to Meeting — MeetingMind AI';
    const params = new URLSearchParams(window.location.search);
    if (params.get('error') === 'auth_failed') {
      setError('Zoom authorization failed. Please try again.');
    }
    if (params.get('authorized') === 'true') {
      setError('');
    }
  }, []);

  // Extract meeting ID from Zoom link
  const extractMeetingId = (input: string): string => {
    const linkMatch = input.match(/zoom\.us\/j\/(\d+)/);
    if (linkMatch) return linkMatch[1];
    const numMatch = input.match(/\d{9,11}/);
    if (numMatch) return numMatch[0];
    return input.trim();
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!meetingInput.trim()) {
      setError('Please enter a Zoom meeting ID or link.');
      return;
    }
    setLoading(true);
    try {
      const meetingId = extractMeetingId(meetingInput);
      const res = await axios.post(`${API_URL}/api/zoom/connect`, {
        meetingId,
        passcode,
        topic: topic || `Meeting ${meetingId}`,
        userId: user?.id,
      });
      const { meeting } = res.data;
      navigate(`/organizer/live/${meeting.id}`, {
        state: { meeting, zoomMeetingId: meetingId },
      });
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to connect to meeting.');
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/zoom/auth`);
      window.location.href = res.data.authUrl;
    } catch {
      setError('Could not get Zoom authorization URL.');
    }
  };

  return (
    <div className="zoom-connect-page">
      <div className="zoom-connect-bg" />

      <div className="zoom-connect-container">
        {/* Header */}
        <div className="zoom-connect-header">
          <div className="zoom-connect-icon-ring">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
              <path d="M15 10l4.553-2.277A1 1 0 0121 8.72v6.56a1 1 0 01-1.447.897L15 14M3 8a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <h1 className="zoom-connect-title">Connect to Live Meeting</h1>
          <p className="zoom-connect-subtitle">
            Enter your Zoom meeting details to start AI-powered live transcription and participant tracking
          </p>
        </div>

        {/* Input Mode Toggle */}
        <div className="input-mode-tabs">
          <button
            className={`mode-tab ${inputMode === 'id' ? 'active' : ''}`}
            onClick={() => setInputMode('id')}
          >
            Meeting ID
          </button>
          <button
            className={`mode-tab ${inputMode === 'link' ? 'active' : ''}`}
            onClick={() => setInputMode('link')}
          >
            Meeting Link
          </button>
        </div>

        {/* Form */}
        <form className="zoom-connect-form" onSubmit={handleConnect}>
          <div className="form-group">
            <label className="form-label">
              {inputMode === 'id' ? 'Meeting ID' : 'Zoom Meeting Link'}
            </label>
            <div className="form-input-wrapper">
              <svg className="form-input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M15 10l4.553-2.277A1 1 0 0121 8.72v6.56a1 1 0 01-1.447.897L15 14M3 8a2 2 0 012-2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <input
                className="form-input"
                type="text"
                placeholder={inputMode === 'id' ? 'e.g. 123 456 7890' : 'https://zoom.us/j/...'}
                value={meetingInput}
                onChange={e => setMeetingInput(e.target.value)}
                autoFocus
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Meeting Topic <span className="optional">(optional)</span></label>
            <div className="form-input-wrapper">
              <svg className="form-input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <input
                className="form-input"
                type="text"
                placeholder="e.g. Q3 Budget Review"
                value={topic}
                onChange={e => setTopic(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Passcode <span className="optional">(if required)</span></label>
            <div className="form-input-wrapper">
              <svg className="form-input-icon" width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <input
                className="form-input"
                type="password"
                placeholder="Enter meeting passcode"
                value={passcode}
                onChange={e => setPasscode(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <div className="error-banner">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              {error}
            </div>
          )}

          <button
            type="submit"
            className="connect-btn primary"
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="btn-spinner" />
                Connecting...
              </>
            ) : (
              <>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path d="M13 10V3L4 14h7v7l9-11h-7z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                Start AI Meeting Assistant
              </>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="divider">
          <span>or connect via</span>
        </div>

        {/* OAuth Button */}
        <button className="connect-btn oauth" onClick={handleOAuth}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
          </svg>
          Authorize with Zoom OAuth
        </button>

        {/* Feature Pills */}
        <div className="feature-pills">
          <span className="pill">🎙️ Live Transcription</span>
          <span className="pill">👥 Participant Tracking</span>
          <span className="pill">🤖 AI Speaker ID</span>
          <span className="pill">📋 Auto MoM</span>
        </div>
      </div>

      <style>{`
        .zoom-connect-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2rem;
          position: relative;
          overflow: hidden;
          background: #080b14;
        }

        .zoom-connect-bg {
          position: absolute;
          inset: 0;
          background:
            radial-gradient(ellipse 80% 60% at 20% 20%, rgba(59,130,246,0.12) 0%, transparent 60%),
            radial-gradient(ellipse 60% 80% at 80% 80%, rgba(139,92,246,0.1) 0%, transparent 60%),
            radial-gradient(ellipse 40% 40% at 50% 50%, rgba(16,185,129,0.06) 0%, transparent 70%);
          pointer-events: none;
        }

        .zoom-connect-container {
          position: relative;
          width: 100%;
          max-width: 520px;
          background: rgba(255,255,255,0.03);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 24px;
          padding: 2.5rem;
          backdrop-filter: blur(20px);
          box-shadow:
            0 0 0 1px rgba(59,130,246,0.1),
            0 40px 80px rgba(0,0,0,0.4);
        }

        .zoom-connect-header {
          text-align: center;
          margin-bottom: 2rem;
        }

        .zoom-connect-icon-ring {
          width: 72px;
          height: 72px;
          background: linear-gradient(135deg, rgba(59,130,246,0.2), rgba(139,92,246,0.2));
          border: 1px solid rgba(59,130,246,0.3);
          border-radius: 20px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 1.25rem;
          color: #60a5fa;
          box-shadow: 0 0 30px rgba(59,130,246,0.2);
        }

        .zoom-connect-title {
          font-size: 1.625rem;
          font-weight: 700;
          color: #f1f5f9;
          margin: 0 0 0.5rem;
          letter-spacing: -0.02em;
        }

        .zoom-connect-subtitle {
          font-size: 0.875rem;
          color: #64748b;
          margin: 0;
          line-height: 1.6;
        }

        .input-mode-tabs {
          display: flex;
          gap: 0.5rem;
          background: rgba(255,255,255,0.04);
          border-radius: 12px;
          padding: 4px;
          margin-bottom: 1.5rem;
        }

        .mode-tab {
          flex: 1;
          padding: 0.5rem;
          border: none;
          border-radius: 9px;
          font-size: 0.875rem;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s;
          background: transparent;
          color: #64748b;
        }

        .mode-tab.active {
          background: rgba(59,130,246,0.15);
          color: #60a5fa;
          box-shadow: 0 0 0 1px rgba(59,130,246,0.25);
        }

        .zoom-connect-form {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }

        .form-label {
          font-size: 0.8125rem;
          font-weight: 600;
          color: #94a3b8;
          letter-spacing: 0.02em;
          text-transform: uppercase;
        }

        .optional {
          font-weight: 400;
          color: #475569;
          text-transform: none;
        }

        .form-input-wrapper {
          position: relative;
        }

        .form-input-icon {
          position: absolute;
          left: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: #475569;
          pointer-events: none;
        }

        .form-input {
          width: 100%;
          background: rgba(255,255,255,0.05);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 12px;
          padding: 0.75rem 1rem 0.75rem 2.75rem;
          color: #f1f5f9;
          font-size: 0.9375rem;
          transition: all 0.2s;
          box-sizing: border-box;
          outline: none;
          font-family: inherit;
        }

        .form-input::placeholder { color: #334155; }

        .form-input:focus {
          border-color: rgba(59,130,246,0.5);
          background: rgba(59,130,246,0.06);
          box-shadow: 0 0 0 3px rgba(59,130,246,0.1);
        }

        .error-banner {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          background: rgba(239,68,68,0.1);
          border: 1px solid rgba(239,68,68,0.2);
          border-radius: 10px;
          padding: 0.75rem 1rem;
          color: #f87171;
          font-size: 0.875rem;
        }

        .connect-btn {
          width: 100%;
          padding: 0.9rem 1.5rem;
          border-radius: 14px;
          font-size: 0.9375rem;
          font-weight: 600;
          cursor: pointer;
          border: none;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.625rem;
          transition: all 0.25s;
          font-family: inherit;
          margin-top: 0.25rem;
        }

        .connect-btn.primary {
          background: linear-gradient(135deg, #3b82f6, #6366f1);
          color: white;
          box-shadow: 0 4px 20px rgba(59,130,246,0.35);
        }

        .connect-btn.primary:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 8px 28px rgba(59,130,246,0.5);
        }

        .connect-btn.primary:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .connect-btn.oauth {
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(255,255,255,0.1);
          color: #94a3b8;
        }

        .connect-btn.oauth:hover {
          background: rgba(255,255,255,0.07);
          color: #f1f5f9;
          border-color: rgba(255,255,255,0.15);
        }

        .btn-spinner {
          width: 16px;
          height: 16px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
          display: inline-block;
        }

        @keyframes spin { to { transform: rotate(360deg); } }

        .divider {
          display: flex;
          align-items: center;
          gap: 1rem;
          margin: 1.5rem 0 1rem;
          color: #334155;
          font-size: 0.8125rem;
        }

        .divider::before, .divider::after {
          content: '';
          flex: 1;
          height: 1px;
          background: rgba(255,255,255,0.06);
        }

        .feature-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
          justify-content: center;
          margin-top: 1.75rem;
        }

        .pill {
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(255,255,255,0.07);
          border-radius: 20px;
          padding: 0.3rem 0.75rem;
          font-size: 0.75rem;
          color: #64748b;
        }
      `}</style>
    </div>
  );
};
