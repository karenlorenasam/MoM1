import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api, Meeting, TranscriptLine, MoM, ActionItem, MoMComment } from '../services/api';
import {
  ArrowLeft,
  Wand2,
  Check,
  Loader,
  FileText,
  AlertTriangle,
  Edit2
} from 'lucide-react';


interface MomSection {
  id: string;
  label: string;
  romeral?: string;
  content: string;
  visible: boolean;
}

interface MomTemplate {
  id: string;
  name: string;
  institution: string;
  department: string;
  address: string;
  meetingType: string;
  isDefault: boolean;
  sections: MomSection[];
}

const DEFAULT_MCC_TEMPLATE: MomTemplate = {
  id: 'mcc-faculty-default',
  name: 'MCC Faculty Meeting (Default)',
  institution: 'MADRAS CHRISTIAN COLLEGE (Autonomous)',
  department: 'DEPARTMENT OF BOTANY',
  address: 'Tambaram, Chennai – 600 059',
  meetingType: 'FACULTY MEETING',
  isDefault: true,
  sections: [
    { id: 'members', label: 'Members Present', romeral: 'MEMBERS PRESENT', content: '', visible: true },
    { id: 'prayer', label: 'Prayer', romeral: 'I PRAYER', content: '', visible: true },
    { id: 'welcome', label: 'Welcome and Greetings', romeral: 'II WELCOME AND GREETINGS', content: '', visible: true },
    { id: 'leave', label: 'Leave of Absence', romeral: 'III LEAVE OF ABSENCE', content: '', visible: true },
    { id: 'business', label: 'Business Arising from Minutes', romeral: 'IV BUSINESS ARISING FROM THE MINUTES', content: '', visible: true },
    { id: 'agenda', label: 'Agenda Discussion', romeral: 'V AGENDA', content: '', visible: true },
    { id: 'other', label: 'Any Other Points', romeral: 'ANY OTHER POINTS', content: '', visible: true },
    { id: 'signatures', label: 'Signatures Block', romeral: 'SIGNATURE', content: '', visible: true }
  ]
};

const DEFAULT_ACADEMIC_TEMPLATE: MomTemplate = {
  id: 'academic',
  name: 'Academic Senate Format',
  institution: 'MADRAS CHRISTIAN COLLEGE (Autonomous)',
  department: 'DEPARTMENT OF COMPUTER SCIENCE',
  address: 'Tambaram, Chennai – 600 059',
  meetingType: 'SENATE MEETING',
  isDefault: false,
  sections: [
    { id: 'members', label: 'Members Present', romeral: 'MEMBERS PRESENT', content: '', visible: true },
    { id: 'prayer', label: 'Prayer', romeral: 'I PRAYER', content: '', visible: true },
    { id: 'welcome', label: 'Welcome', romeral: 'II WELCOME AND GREETINGS', content: '', visible: true },
    { id: 'business', label: 'Curriculum Revision', romeral: 'III CURRICULUM REVISION', content: '', visible: true },
    { id: 'agenda', label: 'Accreditation', romeral: 'IV ACCREDITATION STATUS', content: '', visible: true },
    { id: 'signatures', label: 'Signatures', romeral: 'SIGNATURE', content: '', visible: true }
  ]
};

const DEFAULT_EXECUTIVE_TEMPLATE: MomTemplate = {
  id: 'executive',
  name: 'Executive Summary Only',
  institution: 'MADRAS CHRISTIAN COLLEGE (Autonomous)',
  department: 'DEPARTMENT OF MANAGEMENT STUDIES',
  address: 'Tambaram, Chennai – 600 059',
  meetingType: 'EXECUTIVE COMMITTEE',
  isDefault: false,
  sections: [
    { id: 'summary', label: 'Executive Summary', romeral: 'EXECUTIVE SUMMARY', content: '', visible: true },
    { id: 'resolutions', label: 'Key Resolutions', romeral: 'KEY RESOLUTIONS', content: '', visible: true }
  ]
};

// Custom rich editor with selection formatting toolbar
interface RichEditorProps {
  sectionId: string;
  initialContent: string;
  onChange: (id: string, content: string) => void;
}

const SectionRichEditor: React.FC<RichEditorProps> = ({ sectionId, initialContent, onChange }) => {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== initialContent) {
      editorRef.current.innerHTML = initialContent;
    }
  }, [initialContent]);

  const executeCommand = (command: string, value: string = '') => {
    document.execCommand(command, false, value);
    if (editorRef.current) {
      onChange(sectionId, editorRef.current.innerHTML);
    }
  };

  return (
    <div className="rich-editor-box">
      <div className="rich-editor-toolbar">
        <button type="button" onClick={() => executeCommand('bold')} className="toolbar-btn" title="Bold"><b>B</b></button>
        <button type="button" onClick={() => executeCommand('italic')} className="toolbar-btn" title="Italic"><i>I</i></button>
        <button type="button" onClick={() => executeCommand('underline')} className="toolbar-btn" title="Underline"><u>U</u></button>
        <button type="button" onClick={() => executeCommand('insertUnorderedList')} className="toolbar-btn" title="Bullet List">• List</button>
        <button type="button" onClick={() => executeCommand('formatBlock', 'H3')} className="toolbar-btn text-xs font-bold" title="H3">H3</button>
      </div>
      <div
        ref={editorRef}
        contentEditable
        className="rich-editor-content"
        onBlur={() => {
          if (editorRef.current) {
            onChange(sectionId, editorRef.current.innerHTML);
          }
        }}
        onInput={() => {
          if (editorRef.current) {
            onChange(sectionId, editorRef.current.innerHTML);
          }
        }}
      />
    </div>
  );
};

interface LeftPaneProps {
  speakerMapping: Record<string, any>;
  mom: MoM | null;
  transcripts: TranscriptLine[];
  applyingMapping: boolean;
  handleSpeakerMapChange: (spKey: string, val: string) => void;
  handleApplySpeakerMapping: () => void;
  handleTranscriptLineChange: (id: number, idx: number, val: string) => void;
  replacePlaceholders: (text: string) => string;
}

const LeftPane = React.memo(({
  speakerMapping,
  mom,
  transcripts,
  applyingMapping,
  handleSpeakerMapChange,
  handleApplySpeakerMapping,
  handleTranscriptLineChange,
  replacePlaceholders
}: LeftPaneProps) => {
  // Helper to check if name is a generic speaker placeholder (e.g. "Speaker 1")
  const isSpeakerPlaceholder = (name: string) => {
    if (!name || typeof name !== 'string') return false;
    return /^speaker\s*\d+/i.test(name.trim());
  };

  // Get original placeholders from speakerMapping keys and current/detected speakers
  const placeholders = new Set<string>();
  
  // 1. Add all keys from existing mapping that are speaker placeholders
  if (speakerMapping) {
    Object.keys(speakerMapping).forEach(k => {
      if (isSpeakerPlaceholder(k)) {
        placeholders.add(k.trim());
      }
    });
  }
  
  // 2. Add all speakers from detected_speakers / participants that are placeholders
  const detectedList = mom?.detected_speakers || mom?.participants || [];
  detectedList.forEach((sp: any) => {
    if (typeof sp === 'string' && isSpeakerPlaceholder(sp)) {
      placeholders.add(sp.trim());
    }
  });
  
  // 3. Fallback: also check current transcripts in case database column was empty
  if (transcripts) {
    transcripts.forEach(t => {
      if (t.speaker_name && isSpeakerPlaceholder(t.speaker_name)) {
        placeholders.add(t.speaker_name.trim());
      }
    });
  }

  const uniqueSpeakers = Array.from(placeholders)
    .sort((a, b) => {
      const numA = parseInt(a.replace(/^\D+/g, '')) || 0;
      const numB = parseInt(b.replace(/^\D+/g, '')) || 0;
      return numA - numB;
    });

  return (
    <section className="pane-left">
      {/* Speaker Mapping Widget */}
      <div className="widget-speaker-mapping" style={{
        background: 'rgba(122, 31, 31, 0.03)',
        border: '1.5px solid rgba(90, 58, 34, 0.15)',
        borderRadius: '12px',
        padding: '16px',
        marginBottom: '20px'
      }}>
        <h3 className="widget-label" style={{ color: '#7A1F1F', marginBottom: '10px', fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.05em', borderBottom: 'none', background: 'transparent', padding: 0 }}>👥 SPEAKER IDENTITY MAPPING</h3>
        <div className="mapping-inner" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <p className="mapping-help text-xs" style={{ color: 'rgba(90, 58, 34, 0.7)', lineHeight: '1.4' }}>
            Map speaker placeholders (e.g. Speaker 1) to official faculty names. Transcripts, minutes, and PDF/Word exports will update dynamically.
          </p>
          <div className="mapping-list" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {uniqueSpeakers.map((spKey) => {
              const mappingVal = speakerMapping[spKey];
              const nameStr = (mappingVal && typeof mappingVal === 'object') ? (mappingVal.name || '') : (mappingVal || '');

              return (
                <div key={spKey} className="mapping-row" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="mapping-key text-xs font-semibold" style={{ color: '#5A3A22', width: '70px', flexShrink: 0 }}>
                    {spKey}
                  </span>
                  <span className="mapping-arrow text-slate-500" style={{ fontSize: '0.8rem' }}>→</span>
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="mapping-input"
                      style={{
                        flex: 1,
                        background: '#ffffff',
                        border: '1px solid rgba(90, 58, 34, 0.2)',
                        borderRadius: '6px',
                        padding: '6px 10px',
                        fontSize: '0.8rem',
                        color: '#5A3A22',
                        outline: 'none'
                      }}
                      placeholder="e.g. Dr. E. Joyce Sudandara Priya"
                      value={nameStr}
                      onChange={(e) => handleSpeakerMapChange(spKey, e.target.value)}
                    />
                  </div>
                </div>
              );
            })}
            {uniqueSpeakers.length === 0 && (
              <div className="empty-mapping text-xs text-slate-500 italic">No Speaker placeholders detected in the transcript.</div>
            )}
            
            {uniqueSpeakers.length > 0 && (
              <button
                onClick={handleApplySpeakerMapping}
                disabled={applyingMapping}
                style={{
                  marginTop: '12px',
                  width: '100%',
                  background: '#7A1F1F',
                  color: '#FFF5CB',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '8px 12px',
                  fontSize: '0.85rem',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                {applyingMapping ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" style={{ color: '#FFF5CB' }} />
                    Applying Mapping...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Done
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Transcript Dialogue Feed */}
      <div className="widget-transcript">
        <h3 className="widget-label">📝 FULL SPEAKER TRANSCRIPT</h3>
        <div className="transcript-scroll">
          {transcripts.length === 0 ? (
            <div className="empty-state">
              <FileText className="w-10 h-10 text-slate-600 mb-2" />
              <p>No transcript segments captured yet.</p>
            </div>
          ) : (
            transcripts.map((t, idx) => {
              const mappedSpeaker = t.speaker_name || '';
              const isOrganizer = mappedSpeaker.includes('Joyce') || mappedSpeaker.includes('HOD');
              const borderCol = isOrganizer ? '#7A1F1F' : '#8C4A2F';
              return (
                <div key={t.id || idx} className="transcript-bubble">
                  <div className="bubble-header">
                    <span className="speaker-name" style={{ color: borderCol }}>{mappedSpeaker}</span>
                    <span className="timestamp">{t.timestamp || t.relative_time}</span>
                  </div>
                  <textarea
                    value={replacePlaceholders(t.text)}
                    onChange={(e) => handleTranscriptLineChange(t.id, idx, e.target.value)}
                    className="bubble-input"
                    style={{ borderLeft: `2.5px solid ${borderCol}` }}
                  />
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
});

export const MomWorkspace: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const meetingId = id || '';

  // Core States
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptLine[]>([]);
  const [mom, setMom] = useState<MoM | null>(null);
  const [_comments, setComments] = useState<MoMComment[]>([]);
  
  // Editable MoM Fields
  const [summary, setSummary] = useState('');
  const [decisions, setDecisions] = useState<string[]>([]);
  const [actionItems, setActionItems] = useState<ActionItem[]>([]);
  const [facultySignature, setFacultySignature] = useState('');
  const [hodSignature, setHodSignature] = useState('');
  const [principalSignature, setPrincipalSignature] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [benediction, setBenediction] = useState('');

  // Templates
  const [templates] = useState<MomTemplate[]>(() => {
    let list: MomTemplate[] = [];
    try {
      const raw = localStorage.getItem('mom_templates_v2');
      if (raw) {
        let parsed: MomTemplate[] = JSON.parse(raw);
        // Filter out stale and default templates to update them with clean versions
        parsed = parsed.filter(t => t.id !== 'senate' && t.id !== 'mcc-faculty-default' && t.id !== 'academic' && t.id !== 'executive');
        
        parsed.unshift(DEFAULT_MCC_TEMPLATE);
        parsed.push(DEFAULT_ACADEMIC_TEMPLATE);
        parsed.push(DEFAULT_EXECUTIVE_TEMPLATE);
        list = parsed;
      }
    } catch (_) {}
    if (list.length === 0) {
      list = [DEFAULT_MCC_TEMPLATE, DEFAULT_ACADEMIC_TEMPLATE, DEFAULT_EXECUTIVE_TEMPLATE];
    }
    return list;
  });
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('mcc-faculty-default');
  const [editableSections, setEditableSections] = useState<MomSection[]>([]);

  // Collapse state for MoM sections
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

  // Speaker mapping states
  const [speakerMapping, setSpeakerMapping] = useState<Record<string, any>>({});
  const [applyingMapping, setApplyingMapping] = useState(false);

  // Rename meeting states
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [tempTitle, setTempTitle] = useState('');

  const handleSaveTitle = async () => {
    if (!tempTitle.trim()) return;
    try {
      await api.meetings.update(meetingId, { title: tempTitle });
      setMeeting(prev => prev ? { ...prev, title: tempTitle } : null);
      setIsEditingTitle(false);
      window.dispatchEvent(new Event('meetingUpdated'));
    } catch (err: any) {
      alert('Failed to rename meeting: ' + err.message);
    }
  };

  const replacePlaceholders = React.useCallback((text: string) => {
    if (!text) return '';
    let result = text;
    Object.entries(speakerMapping).forEach(([key, val]) => {
      let replacement = '';
      if (val && typeof val === 'object') {
        replacement = val.name || '';
      } else {
        replacement = (val as string) || '';
      }
      if (replacement) {
        const regex = new RegExp(key.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&'), 'g');
        result = result.replace(regex, replacement);
      }
    });
    return result;
  }, [speakerMapping]);



  const handleSpeakerMapChange = React.useCallback((spKey: string, val: string) => {
    setSpeakerMapping(prev => {
      const current = prev[spKey];
      if (current && typeof current === 'object') {
        return {
          ...prev,
          [spKey]: {
            ...current,
            name: val
          }
        };
      }
      return {
        ...prev,
        [spKey]: val
      };
    });
  }, []);



  const handleSendEmail = async () => {
    setEmailStatus('sending');
    setEmailPreviewUrl(null);
    try {
      const result = await api.export.emailPDF(meetingId!, { speakerMapping });
      setEmailStatus('sent');
      if (result.previewUrl) {
        setEmailPreviewUrl(result.previewUrl);
      }
      setTimeout(() => setEmailStatus('idle'), 8000);
    } catch (err: any) {
      console.error('Failed to send email:', err);
      setEmailStatus('error');
      setTimeout(() => setEmailStatus('idle'), 5000);
    }
  };

  const handleOpenEmailModal = async () => {
    setEmailModalOpen(true);
    setLoadingMembers(true);
    try {
      const users = await api.admin.listUsers();
      setTeamMembers(users || []);
      
      // Pre-select meeting participants' emails if available
      const participantEmails = (mom?.participants || [])
        .map((p: any) => typeof p === 'string' ? p : p.email)
        .filter((email: any) => email && email.includes('@'));
      
      const preselected = users
        .filter(u => participantEmails.some((pe: string) => pe.toLowerCase() === u.email.toLowerCase()))
        .map(u => u.email);
      setSelectedEmails(preselected);
    } catch (err) {
      console.error('Failed to load team members:', err);
    } finally {
      setLoadingMembers(false);
    }
  };

  const handleToggleEmail = (email: string) => {
    setSelectedEmails(prev => 
      prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]
    );
  };

  const handleSelectAll = () => {
    if (selectedEmails.length === teamMembers.length) {
      setSelectedEmails([]);
    } else {
      setSelectedEmails(teamMembers.map(t => t.email));
    }
  };

  const handleSendMomEmailSubmit = async () => {
    if (selectedEmails.length === 0) {
      alert('Please select at least one recipient.');
      return;
    }
    setEmailStatus('sending');
    setEmailPreviewUrl(null);
    setEmailModalOpen(false);
    try {
      const result = await api.mom.sendMomEmail(meetingId!, selectedEmails);
      setEmailStatus('sent');
      if (result.previewUrl) {
        setEmailPreviewUrl(result.previewUrl);
      }
      alert(`✅ ${result.message}\n\nSent to:\n${selectedEmails.join('\n')}`);
      setTimeout(() => setEmailStatus('idle'), 8000);
    } catch (err: any) {
      console.error('Failed to send email:', err);
      setEmailStatus('error');
      // Show the exact backend error message
      alert(`❌ Failed to send email:\n\n${err.message}`);
      setTimeout(() => setEmailStatus('idle'), 5000);
    }
  };

  const handleAutoResize = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };

  const calculateItemCount = (content: string) => {
    if (!content) return 0;
    const lines = content.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    let count = 0;
    lines.forEach(line => {
      if (line.startsWith('-') || line.startsWith('*') || line.startsWith('•') || /^\d+\./.test(line)) {
        count++;
      } else {
        count++;
      }
    });
    return count;
  };

  useEffect(() => {
    document
      .querySelectorAll('.mom-section-textarea')
      .forEach(el => handleAutoResize(el as HTMLTextAreaElement));
  }, [editableSections, collapsedSections]);

  // UI Flow States
  const [loading, setLoading] = useState(true);
  const [generatingMom, setGeneratingMom] = useState(false);
  const [aiProgressStep, setAiProgressStep] = useState(0);
  const [savingStatus, setSavingStatus] = useState<'Saved' | 'Saving...' | 'Error'>('Saved');
  const [emailStatus, setEmailStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [emailPreviewUrl, setEmailPreviewUrl] = useState<string | null>(null);

  // SMTP Email Modal states
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [error, setError] = useState('');
  const [generationLogs, setGenerationLogs] = useState<string[]>([]);
  const [_stages, setStages] = useState({
    audioUploaded: false,
    transcriptGenerated: false,
    speakersIdentified: false,
    templateLoaded: false,
    aiRequestSent: false,
    aiResponseReceived: false,
    momGenerated: false,
    previewUpdated: false,
  });



  // List Inputs (Unused, commented out to fix TypeScript compilation)
  // const [newDecision, setNewDecision] = useState('');
  // const [newTask, setNewTask] = useState('');
  // const [newResponsible, setNewResponsible] = useState('');
  // const [newDeadline, setNewDeadline] = useState('');

  const hasLoaded = useRef(false);

  // Store latest values in refs so callbacks don't need them as deps (prevents infinite loops)
  const meetingRef = useRef(meeting);
  const momRef = useRef(mom);
  const templatesRef = useRef(templates);
  const transcriptsRef = useRef(transcripts);

  useEffect(() => { meetingRef.current = meeting; }, [meeting]);
  useEffect(() => { momRef.current = mom; }, [mom]);
  useEffect(() => { templatesRef.current = templates; }, [templates]);
  useEffect(() => { transcriptsRef.current = transcripts; }, [transcripts]);

  // Apply template sections — stable identity, reads from refs
  const applyTemplateConfig = React.useCallback((templateId: string, activeMom: MoM | null = null, currentMeeting: Meeting | null = null) => {
    const meet = currentMeeting || meetingRef.current;
    const momObj = activeMom || momRef.current;
    const list = templatesRef.current;
    const currentTranscripts = transcriptsRef.current;
    const match = list.find(t => t.id === templateId) || list[0];
    
    setSelectedTemplateId(match.id);
    const sections: MomSection[] = JSON.parse(JSON.stringify(match.sections));
    
    // Merge database stored values into template sections
    if (momObj) {
      if (momObj.sections && Array.isArray(momObj.sections)) {
        sections.forEach(s => {
          const savedSection = (momObj.sections as any[]).find(sec => sec.id === s.id);
          if (savedSection) {
            s.content = savedSection.content || '';
          }
        });
      } else {
        // Fallback matching logic
        sections.forEach(s => {
          if (s.id === 'summary') {
            s.content = momObj.summary || '';
          } else if (s.id === 'members' || s.id === 'attendance') {
            if (meet?.participants && meet.participants.length > 0) {
              s.content = meet.participants.map(p => p.name).join('\n');
            } else if (currentTranscripts && currentTranscripts.length > 0) {
              const uniqueSpeakers = Array.from(new Set(currentTranscripts.map(t => t.speaker_name).filter(Boolean)));
              if (uniqueSpeakers.length > 0) {
                s.content = uniqueSpeakers.join('\n');
              } else {
                s.content = '';
              }
            } else {
              s.content = '';
            }
          } else if (s.id === 'signatures' || s.id === 'signatures-block') {
            if (meet?.participants && meet.participants.length > 0) {
              s.content = meet.participants.map((p, i) => `${p.name} - ${i === 0 ? 'Head of the Department' : 'Member'}`).join('\n\n');
            } else if (currentTranscripts && currentTranscripts.length > 0) {
              const uniqueSpeakers = Array.from(new Set(currentTranscripts.map(t => t.speaker_name).filter(Boolean)));
              if (uniqueSpeakers.length > 0) {
                s.content = uniqueSpeakers.map((sp, i) => `${sp} - ${i === 0 ? 'Head of the Department' : 'Member'}`).join('\n\n');
              } else {
                s.content = 'Speaker 1 - Head of the Department';
              }
            } else {
              s.content = 'Speaker 1 - Head of the Department';
            }
          }
        });
      }
    } else {
      // Populate fresh preview state with speakers if activeMom is not created yet
      sections.forEach(s => {
        if (s.id === 'members' || s.id === 'attendance') {
          if (meet?.participants && meet.participants.length > 0) {
            s.content = meet.participants.map(p => p.name).join('\n');
          } else if (currentTranscripts && currentTranscripts.length > 0) {
            const uniqueSpeakers = Array.from(new Set(currentTranscripts.map(t => t.speaker_name).filter(Boolean)));
            if (uniqueSpeakers.length > 0) {
              s.content = uniqueSpeakers.join('\n');
            }
          }
        } else if (s.id === 'signatures' || s.id === 'signatures-block') {
          if (meet?.participants && meet.participants.length > 0) {
            s.content = meet.participants.map((p, i) => `${p.name} - ${i === 0 ? 'Head of the Department' : 'Member'}`).join('\n\n');
          } else if (currentTranscripts && currentTranscripts.length > 0) {
            const uniqueSpeakers = Array.from(new Set(currentTranscripts.map(t => t.speaker_name).filter(Boolean)));
            if (uniqueSpeakers.length > 0) {
              s.content = uniqueSpeakers.map((sp, i) => `${sp} - ${i === 0 ? 'Head of the Department' : 'Member'}`).join('\n\n');
            }
          }
        }
      });
    }
    setEditableSections(sections);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // stable — reads state via refs

  // Load meeting & MoM details — stable, only re-creates when meetingId changes
  const loadWorkspaceData = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const meet = await api.meetings.get(meetingId);
      setMeeting(meet);

      const trans = await api.mom.getTranscripts(meetingId);
      setTranscripts(trans);
      transcriptsRef.current = trans;


      // Load existing MoM
      let existingMom = null;
      try {
        existingMom = await api.mom.get(meetingId);
        setMom(existingMom);
        setSummary(existingMom.summary || '');
        setDecisions(existingMom.decisions || []);
        setActionItems(existingMom.action_items || []);
        setFacultySignature(existingMom.faculty_signature || '');
        setHodSignature(existingMom.hod_signature || '');
        setPrincipalSignature(existingMom.principal_signature || '');
        setRecommendations(existingMom.recommendations || '');
        setBenediction(existingMom.benediction || '');
        if (existingMom.template_id) {
          setSelectedTemplateId(String(existingMom.template_id));
        }
        if (existingMom.speaker_mapping) {
          setSpeakerMapping(existingMom.speaker_mapping);
        } else {
          setSpeakerMapping({});
        }
      } catch (err) {
        setMom(null);
      }

      // Load Comments
      try {
        const comms = await api.mom.getComments(meetingId);
        setComments(comms);
      } catch (err) {
        setComments([]);
      }

      // Select default template and map sections
      const activeTemplateId = String(existingMom?.template_id || meet.department_id || 'mcc-faculty-default');
      setSelectedTemplateId(activeTemplateId);

      // Apply initial templates — pass data directly to bypass stale refs
      applyTemplateConfig(activeTemplateId, existingMom, meet);
      
      setStages({
        audioUploaded: meet.status === 'Completed' || meet.status === 'Live',
        transcriptGenerated: trans.length > 0,
        speakersIdentified: trans.some(t => t.speaker_name && t.speaker_name !== 'Participant'),
        templateLoaded: !!activeTemplateId,
        aiRequestSent: !!existingMom,
        aiResponseReceived: !!existingMom,
        momGenerated: !!existingMom,
        previewUpdated: !!existingMom,
      });
      
      setTimeout(() => {
        hasLoaded.current = true;
      }, 500);

    } catch (err: any) {
      setError(err.message || 'Failed to load meeting workspace data.');
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meetingId]); // stable — applyTemplateConfig is now stable too

  useEffect(() => {
    loadWorkspaceData();
  }, [meetingId, loadWorkspaceData]);

  const handleApplySpeakerMapping = React.useCallback(async () => {
    setApplyingMapping(true);
    try {
      await api.mom.applySpeakerMapping(meetingId, speakerMapping);
      await loadWorkspaceData();
      alert('Speaker mapping applied successfully! Transcripts and MoM sections have been updated.');
    } catch (err: any) {
      alert('Failed to apply speaker mapping: ' + err.message);
    } finally {
      setApplyingMapping(false);
    }
  }, [meetingId, speakerMapping, loadWorkspaceData]);

  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId);
    applyTemplateConfig(templateId, mom, meeting);
  };

  // Autosave trigger
  useEffect(() => {
    if (!meeting || !hasLoaded.current) return;

    const delayTimer = setTimeout(async () => {
      setSavingStatus('Saving...');
      try {
        const updated = await api.mom.update(meetingId, {
          summary,
          decisions,
          action_items: actionItems,
          faculty_signature: facultySignature,
          hod_signature: hodSignature,
          principal_signature: principalSignature,
          recommendations,
          benediction,
          sections: editableSections,
          template_id: isNaN(Number(selectedTemplateId)) ? undefined : Number(selectedTemplateId),
          speaker_mapping: speakerMapping
        });
        setMom(updated);
        setSavingStatus('Saved');
      } catch (err) {
        console.error('Autosave failed:', err);
        setSavingStatus('Error');
      }
    }, 1500);

    return () => clearTimeout(delayTimer);
  }, [summary, decisions, actionItems, facultySignature, hodSignature, principalSignature, recommendations, benediction, editableSections, selectedTemplateId, speakerMapping]);

  // AI MoM Generation Flow
  const triggerAiMoMGeneration = async () => {
    console.log('[AI Trace] Generate button triggered.');
    setGeneratingMom(true);
    setAiProgressStep(1);
    setError('');
    const logs = ['Generation started'];
    setGenerationLogs([...logs]);
    setStages(prev => ({
      ...prev,
      templateLoaded: true,
      aiRequestSent: true,
      aiResponseReceived: false,
      momGenerated: false,
      previewUpdated: false,
    }));

    // Simulate progress ticks
    const ticks = [
      () => setAiProgressStep(2), // Whisper / Transcript Processing
      () => setAiProgressStep(3), // Decisions Extracting
      () => setAiProgressStep(4), // Formatting Sections
      () => setAiProgressStep(5)  // Document finalization
    ];

    ticks.forEach((tick, i) => {
      setTimeout(tick, (i + 1) * 1200);
    });

    try {
      logs.push('AI request sent');
      setGenerationLogs([...logs]);

      // Set the template ID on the meeting
      try {
        await api.meetings.update(meetingId, { template_id: selectedTemplateId as any });
      } catch (err: any) {
        throw new Error('Template selection failed: ' + err.message);
      }

      // Generate the MoM directly using backend API
      let res: any;
      try {
        res = await api.mom.generate(meetingId, selectedTemplateId);
      } catch (err: any) {
        throw new Error('AI generation failed: ' + err.message);
      }
      
      logs.push('AI response received');
      logs.push('Minutes parsed successfully');
      setGenerationLogs([...logs]);
      setStages(prev => ({
        ...prev,
        aiResponseReceived: true,
        momGenerated: true,
      }));
      
      // Clear loading state immediately
      setGeneratingMom(false);
      
      try {
        setMom(res);
        setSummary(res.summary || '');
        setDecisions(res.decisions || []);
        setActionItems(res.action_items || []);
        setFacultySignature(res.faculty_signature || '');
        setHodSignature(res.hod_signature || '');
        setPrincipalSignature(res.principal_signature || '');
        setRecommendations(res.recommendations || '');
        setBenediction(res.benediction || '');
        
        // Update template layout mapping
        applyTemplateConfig(String(res.template_id || selectedTemplateId), res, meeting);
      } catch (err: any) {
        throw new Error('Preview rendering failed: ' + err.message);
      }
      
      logs.push('Preview updated');
      setGenerationLogs([...logs]);
      setStages(prev => ({
        ...prev,
        previewUpdated: true,
      }));
      console.log('[AI Trace] UI state updated successfully.');
    } catch (err: any) {
      console.error('[AI Trace] Generation error:', err);
      setError(err.message || 'AI Generation failed. Check server status or OpenAI key.');
      setGeneratingMom(false);
    }
  };

  // Unused decisions operations commented out to fix TypeScript warnings
  /*
  const addDecision = () => {
    if (!newDecision.trim()) return;
    setDecisions([...decisions, newDecision.trim()]);
    setNewDecision('');
  };

  const removeDecision = (idx: number) => {
    setDecisions(decisions.filter((_, i) => i !== idx));
  };

  const addActionItem = () => {
    if (!newTask.trim() || !newResponsible.trim()) return;
    setActionItems([
      ...actionItems,
      {
        id: `item_${Date.now()}`,
        task: newTask.trim(),
        responsible_person: newResponsible.trim(),
        deadline: newDeadline.trim() || 'Next Meeting',
        status: 'Pending'
      }
    ]);
    setNewTask('');
    setNewResponsible('');
    setNewDeadline('');
  };

  const removeActionItem = (idx: number) => {
    setActionItems(actionItems.filter((_, i) => i !== idx));
  };

  const toggleActionItemStatus = (idx: number) => {
    setActionItems(actionItems.map((item, i) => {
      if (i === idx) {
        return {
          ...item,
          status: item.status === 'Completed' ? 'Pending' : 'Completed'
        };
      }
      return item;
    }));
  };
  */

  // Comments operations commented out
  /*
  const submitComment = async () => {
    if (!newComment.trim()) return;
    try {
      const added = await api.mom.addComment(meetingId, newComment);
      setComments([...comments, added]);
      setNewComment('');
    } catch (err: any) {
      alert(err.message || 'Error posting review comment.');
    }
  };
  */

  // Edit Transcript lines
  const handleTranscriptLineChange = React.useCallback(async (lineId: number, idx: number, text: string) => {
    setTranscripts(prev => {
      const updated = [...prev];
      if (updated[idx]) {
        updated[idx].text = text;
      }
      return updated;
    });

    try {
      await api.mom.updateTranscriptLine(meetingId, lineId, { text });
    } catch (err) {
      console.error('Failed to save transcript update:', err);
    }
  }, [meetingId]);

  // Sections updates
  const handleSectionContentChange = (sectionId: string, htmlContent: string) => {
    setEditableSections(prev =>
      prev.map(sec => (sec.id === sectionId ? { ...sec, content: htmlContent } : sec))
    );
    if (sectionId === 'summary' || sectionId === 'executive') {
      setSummary(htmlContent);
    }
    if (sectionId === 'signatures' || sectionId === 'signatures-block') {
      setFacultySignature(htmlContent);
    }
  };

  if (loading) {
    return (
      <div className="workspace-loading">
        <Loader className="w-10 h-10 text-amber-500 animate-spin mb-4" />
        <p className="text-slate-400 font-medium">Loading MoM Workspace...</p>
      </div>
    );
  }

  return (
    <div className="workspace-root">
      {/* ── TOP HEADER BAR ── */}
      <header className="workspace-header">
        <div className="header-left">
          <button onClick={() => navigate('/organizer')} className="back-btn" title="Back to Dashboard">
            <ArrowLeft className="w-5 h-5 text-[#FFF5CB]" />
          </button>
          <div className="title-block">
            <span className="subtitle">AI MEETING RECORDER & MOM WORKSPACE</span>
            {isEditingTitle ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                <input
                  type="text"
                  value={tempTitle}
                  onChange={(e) => setTempTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveTitle();
                    if (e.key === 'Escape') setIsEditingTitle(false);
                  }}
                  autoFocus
                  style={{
                    fontSize: '1.25rem',
                    fontWeight: 'bold',
                    color: '#5A3A22',
                    background: '#ffffff',
                    border: '1.5px solid #8C4A2F',
                    borderRadius: '6px',
                    padding: '4px 8px',
                    outline: 'none',
                    fontFamily: "'Cormorant Garamond', Georgia, serif"
                  }}
                />
                <button 
                  onClick={handleSaveTitle} 
                  style={{
                    background: '#7A1F1F',
                    color: '#FFF5CB',
                    border: 'none',
                    borderRadius: '4px',
                    padding: '4px 8px',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 'bold'
                  }}
                >
                  Save
                </button>
                <button 
                  onClick={() => setIsEditingTitle(false)} 
                  style={{
                    background: '#e2e8f0',
                    color: '#475569',
                    border: 'none',
                    borderRadius: '4px',
                    padding: '4px 8px',
                    cursor: 'pointer',
                    fontSize: '0.8rem'
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h1 className="main-title" style={{ margin: 0 }}>{meeting?.title}</h1>
                <button
                  onClick={() => {
                    setTempTitle(meeting?.title || '');
                    setIsEditingTitle(true);
                  }}
                  title="Rename meeting"
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '4px',
                    borderRadius: '4px',
                    transition: 'background 0.2s'
                  }}
                  onMouseOver={(e) => e.currentTarget.style.background = 'rgba(90, 58, 34, 0.08)'}
                  onMouseOut={(e) => e.currentTarget.style.background = 'none'}
                >
                  <Edit2 className="w-4 h-4 text-[#8C4A2F]" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="header-right">
          <div className="autosave-tag" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {emailStatus === 'sending' && (
              <span className="status-badge progress" style={{ background: '#eff6ff', color: '#1e40af', border: '1px solid #bfdbfe', display: 'flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem' }}>
                <Loader className="w-3.5 h-3.5 animate-spin" /> Sending Email...
              </span>
            )}
            {emailStatus === 'sent' && (
              <span className="status-badge success" style={{ background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', display: 'flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem' }}>
                <Check className="w-3.5 h-3.5" /> Email Sent!
                {emailPreviewUrl && (
                  <a href={emailPreviewUrl} target="_blank" rel="noreferrer" style={{ marginLeft: '4px', textDecoration: 'underline', color: '#047857', fontWeight: 'bold' }}>
                    [View Mail]
                  </a>
                )}
              </span>
            )}
            {emailStatus === 'error' && (
              <span className="status-badge error" style={{ background: '#fef2f2', color: '#991b1b', border: '1px solid #fca5a5', display: 'flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem' }}>
                <AlertTriangle className="w-3.5 h-3.5" /> Email Fail
              </span>
            )}

            {savingStatus === 'Saving...' && (
              <span className="status-badge saving">
                <Loader className="w-3.5 h-3.5 animate-spin" /> Saving...
              </span>
            )}
            {savingStatus === 'Saved' && (
              <span className="status-badge saved">
                <Check className="w-3.5 h-3.5" /> Auto-saved
              </span>
            )}
            {savingStatus === 'Error' && (
              <span className="status-badge error">
                <AlertTriangle className="w-3.5 h-3.5" /> Save Error
              </span>
            )}
          </div>

          <div className="export-select-wrapper">
            <select
              defaultValue=""
              onChange={(e) => {
                const val = e.target.value;
                const token = localStorage.getItem('zoom_mom_token') || '';
                const mappingQuery = encodeURIComponent(JSON.stringify(speakerMapping));
                if (val === 'pdf') {
                  window.location.href = `http://localhost:5001/api/export/${meetingId}/pdf?speakerMapping=${mappingQuery}&token=${token}`;
                } else if (val === 'word') {
                  window.location.href = `http://localhost:5001/api/export/${meetingId}/docx?speakerMapping=${mappingQuery}&token=${token}`;
                } else if (val === 'email') {
                  handleSendEmail();
                }
                e.target.value = '';
              }}
              className="export-select"
            >
              <option value="" disabled>Download Minutes...</option>
              <option value="pdf">PDF Document</option>
              <option value="word">Word Document (Docx)</option>
              <option value="email">Email PDF to Team</option>
            </select>
          </div>

          <button
            onClick={handleOpenEmailModal}
            className="btn-email-team"
            style={{
              background: '#7A1F1F',
              color: '#FFF5CB',
              border: 'none',
              borderRadius: '6px',
              padding: '8px 14px',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
            }}
          >
            ✉ Send to Team
          </button>
        </div>
      </header>

      {/* ── MAIN WORKSPACE CONTAINER ── */}
      <main className="workspace-container">
        {/* ── LEFT PANE: Playback & Transcript ── */}
        <LeftPane
          speakerMapping={speakerMapping}
          mom={mom}
          transcripts={transcripts}
          applyingMapping={applyingMapping}
          handleSpeakerMapChange={handleSpeakerMapChange}
          handleApplySpeakerMapping={handleApplySpeakerMapping}
          handleTranscriptLineChange={handleTranscriptLineChange}
          replacePlaceholders={replacePlaceholders}
        />

        {/* ── RIGHT PANE: Selected Template & MoM Generation ── */}
        <section className="pane-right">
          {/* Template / AI Trigger Bar */}
          <div className="widget-actions">
            <div className="template-dropdown-group">
              <label className="dropdown-lbl font-semibold">MoM LAYOUT TEMPLATE</label>
              <select
                value={selectedTemplateId}
                onChange={(e) => handleTemplateChange(e.target.value)}
                className="template-select"
              >
                {templates.map(tmpl => (
                  <option key={tmpl.id} value={tmpl.id}>{tmpl.name}</option>
                ))}
              </select>
            </div>

            <button
              onClick={triggerAiMoMGeneration}
              disabled={generatingMom}
              className="generate-mom-btn"
            >
              {generatingMom ? (
                <>
                  <Loader className="w-4 h-4 animate-spin text-[#FFF5CB]" /> Generating...
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4 text-[#FFF5CB]" /> AI Generate MoM
                </>
              )}
            </button>
          </div>

          <div className="widget-mom-document">

            {generationLogs.length > 0 && (
              <div style={{
                background: 'rgba(216, 162, 94, 0.05)',
                border: '1px solid rgba(216, 162, 94, 0.3)',
                borderRadius: '8px',
                padding: '12px',
                marginBottom: '16px',
                fontFamily: 'monospace',
                fontSize: '0.85rem',
                color: '#D8A25E'
              }}>
                <strong style={{ display: 'block', marginBottom: '8px', color: '#7A1F1F' }}>🔧 PIPELINE TRACE LOGS:</strong>
                {generationLogs.map((log, index) => (
                  <div key={index}>• {log}</div>
                ))}
              </div>
            )}

            {generatingMom ? (
              <div className="ai-processing-overlay">
                <Loader className="w-12 h-12 text-amber-500 animate-spin mb-4" />
                <h4 className="overlay-title">Processing AI Minutes of Meeting</h4>
                <div className="progress-bar-wrapper">
                  <div className="progress-bar-fill" style={{ width: `${aiProgressStep * 25}%` }} />
                </div>

                <ul className="step-list">
                  <li className={`step-item ${aiProgressStep >= 1 ? 'active' : ''}`}>
                    {aiProgressStep > 1 ? '✓' : '●'} Ingesting manual notes & transcripts
                  </li>
                  <li className={`step-item ${aiProgressStep >= 2 ? 'active' : ''}`}>
                    {aiProgressStep > 2 ? '✓' : '●'} Resolving speaker identities
                  </li>
                  <li className={`step-item ${aiProgressStep >= 3 ? 'active' : ''}`}>
                    {aiProgressStep > 3 ? '✓' : '●'} Structuring decisions and action items
                  </li>
                  <li className={`step-item ${aiProgressStep >= 4 ? 'active' : ''}`}>
                    {aiProgressStep > 4 ? '✓' : '●'} Formatting document using chosen template layout
                  </li>
                </ul>
              </div>
            ) : error ? (
              <div className="error-alert">
                <AlertTriangle className="w-5 h-5 text-red-500 shrink-0" />
                <span>{error}</span>
              </div>
            ) : !mom ? (
              <div className="not-generated-state">
                <Wand2 className="w-12 h-12 text-slate-700 mb-3" />
                <h3>No AI Minutes Generated Yet</h3>
                <p>Click the "AI Generate MoM" button above to parse the transcripts and create minutes of the meeting automatically.</p>
              </div>
            ) : (
              <div className="mom-editor-area">
                <div className="document-header">
                  <h2>MADRAS CHRISTIAN COLLEGE (Autonomous)</h2>
                  <h3>{templates.find(t => t.id === selectedTemplateId)?.institution || 'FACULTY MINUTE SHEET'}</h3>
                  <div className="divider-line" />
                </div>

                {/* DYNAMIC TEMPLATE-DRIVEN SECTIONS */}
                {editableSections.filter(s => s.visible !== false).map((sect, idx) => {
                  const isCollapsed = !!collapsedSections[sect.id];
                  return (
                    <div key={sect.id || idx} className="editor-section">
                      <h4 
                        onClick={() => setCollapsedSections(prev => ({ ...prev, [sect.id]: !prev[sect.id] }))}
                        className="section-header-lbl"
                        style={{
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          userSelect: 'none'
                        }}
                      >
                        <span>{isCollapsed ? '▶' : '▼'}</span>
                        <span>{sect.romeral || sect.label.toUpperCase()}</span>
                        {isCollapsed && (
                          <span style={{ marginLeft: '4px', textTransform: 'lowercase', color: '#64748b', fontWeight: 500 }}>
                            ({calculateItemCount(replacePlaceholders(sect.content))} {calculateItemCount(replacePlaceholders(sect.content)) === 1 ? 'item' : 'items'})
                          </span>
                        )}
                      </h4>
                      {!isCollapsed && (
                        <div style={{ marginTop: '0.5rem' }}>
                          {sect.id === 'summary' || sect.id === 'executive' ? (
                            <textarea
                              value={replacePlaceholders(sect.content)}
                              onChange={(e) => handleSectionContentChange(sect.id, e.target.value)}
                              onInput={(e) => handleAutoResize(e.target as HTMLTextAreaElement)}
                              ref={(el) => {
                                if (el) handleAutoResize(el);
                              }}
                              className="mom-section-textarea"
                              placeholder={`Enter ${sect.label}...`}
                            />
                          ) : (
                            <SectionRichEditor
                              sectionId={sect.id}
                              initialContent={replacePlaceholders(sect.content)}
                              onChange={handleSectionContentChange}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* ACTION DECISION STATUS ROW */}
                <div className="editor-status-bar">
                  <div className="status-toggles">
                    <button
                      onClick={async () => {
                        try {
                          await api.mom.update(meetingId, { status: 'Pending HOD Approval' });
                          alert('Submitted successfully for HOD Review.');
                          loadWorkspaceData();
                        } catch (err: any) {
                          alert(err.message || 'Submit failed.');
                        }
                      }}
                      className="btn-status-publish"
                    >
                      Publish & Submit Approval
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          await api.mom.update(meetingId, { status: 'Draft' });
                          alert('Status updated to Draft.');
                          loadWorkspaceData();
                        } catch (err: any) {
                          alert(err.message || 'Draft save failed.');
                        }
                      }}
                      className="btn-status-draft"
                    >
                      Reset to Draft
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Styled Embed for Stylesheets to Wow the user */}
      <style>{`
        .workspace-loading { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #FFF5CB; color: #7A1F1F; }
        .workspace-root { display: flex; flex-direction: column; height: 100vh; background: #FFF5CB; color: #5A3A22; font-family: 'Inter', sans-serif; overflow: hidden; }
        
        /* Header styles */
        .workspace-header { display: flex; align-items: center; justify-content: space-between; padding: 1.25rem 2.5rem; background: #7A1F1F; border-bottom: 1px solid rgba(255, 245, 203, 0.15); flex-shrink: 0; box-shadow: 0 4px 20px rgba(90, 58, 34, 0.08); }
        .header-left { display: flex; align-items: center; gap: 1rem; }
        .back-btn { display: flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; border-radius: 8px; border: 1px solid rgba(255,255,255,0.15); background: rgba(255,255,255,0.08); color: #FFF5CB; cursor: pointer; transition: all 0.2s; }
        .back-btn:hover { background: rgba(255,255,255,0.18); transform: translateX(-2px); }
        .title-block { display: flex; flex-direction: column; }
        .subtitle { font-size: 0.65rem; font-weight: 700; color: #D8A25E; letter-spacing: 2px; text-transform: uppercase; }
        .main-title { font-size: 1.5rem; font-weight: 800; font-family: 'Cormorant Garamond', Georgia, serif; color: #FFF5CB; margin: 0; line-height: 1.2; }
        .header-right { display: flex; align-items: center; gap: 1.5rem; }
        
        .status-badge { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.35rem 0.75rem; border-radius: 6px; font-size: 0.75rem; font-weight: 600; }
        .status-badge.saving { background: rgba(140, 74, 47, 0.08); color: #8C4A2F; border: 1.5px solid rgba(140, 74, 47, 0.25); }
        .status-badge.saved { background: rgba(16, 185, 129, 0.12); color: #2D6A4F; border: 1.5px solid rgba(16, 185, 129, 0.25); }
        .status-badge.error { background: rgba(239, 68, 68, 0.12); color: #f87171; border: 1.5px solid rgba(239, 68, 68, 0.25); }
        
        .export-select { background: #7A1F1F; color: #FFF5CB; border: 1.5px solid rgba(255, 245, 203, 0.3); padding: 0.5rem 1rem; border-radius: 8px; font-weight: 600; font-size: 0.85rem; outline: none; cursor: pointer; transition: all 0.2s; }
        .export-select:hover { background: #8C4A2F; border-color: #D8A25E; }
        .export-select option { background: #FFFDF2; color: #5A3A22; }
        
        /* Container columns */
        .workspace-container { display: flex; flex-grow: 1; overflow: hidden; background: #FFF5CB; }
        .pane-left { width: 38%; display: flex; flex-direction: column; border-right: 1px solid rgba(90, 58, 34, 0.15); overflow: hidden; background: #FFFDF2; box-sizing: border-box; transform: translateZ(0); }
        .pane-right { width: 62%; display: flex; flex-direction: column; overflow-y: auto; background: #FFF5CB; position: relative; box-sizing: border-box; transform: translateZ(0); }
        
        .widget-label { font-size: 0.65rem; font-weight: 700; color: #7A1F1F; letter-spacing: 1.5px; text-transform: uppercase; padding: 0.75rem 1.5rem; background: rgba(122, 31, 31, 0.04); border-bottom: 1px solid rgba(90, 58, 34, 0.1); flex-shrink: 0; }
        
        /* Audio Player Widget */
        .widget-player { display: flex; flex-direction: column; border-bottom: 1px solid rgba(90, 58, 34, 0.1); background: #FFFDF2; }
        .player-inner { padding: 1.25rem 1.5rem; display: flex; flex-direction: column; gap: 0.75rem; }
        .player-file-card { display: flex; align-items: center; gap: 0.75rem; background: rgba(122,31,31,0.04); border: 1px solid rgba(122,31,31,0.15); padding: 0.65rem 1rem; border-radius: 10px; }
        .icon-badge { display: flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; border-radius: 6px; background: rgba(122, 31, 31, 0.08); }
        .file-info { display: flex; flex-direction: column; }
        .file-name { font-size: 0.85rem; font-weight: 700; color: #5A3A22; }
        .file-status { font-size: 0.7rem; color: #8C4A2F; }
        
        .waveform-container { display: flex; align-items: flex-end; justify-content: space-between; height: 35px; overflow: hidden; padding: 0.25rem 0.5rem; }
        .wave-bar { width: 3px; border-radius: 1.5px; transition: height 0.3s; }
        
        .player-controls { display: flex; align-items: center; gap: 0.75rem; }
        .control-play-btn { display: flex; align-items: center; justify-content: center; width: 1.75rem; height: 1.75rem; border-radius: 50%; border: 1.5px solid rgba(122,31,31,0.3); background: rgba(255,255,255,0.5); cursor: pointer; outline: none; }
        .control-play-btn:hover { border-color: #7A1F1F; transform: scale(1.05); }
        .progress-track { flex-grow: 1; height: 4px; background: rgba(90, 58, 34, 0.15); border-radius: 2px; overflow: hidden; position: relative; }
        .progress-bar { height: 100%; background: #8C4A2F; }
        .time-lbl { font-size: 0.7rem; color: #8C4A2F; font-weight: 600; }
        
        /* Transcript Widget */
        .widget-transcript { display: flex; flex-direction: column; border-bottom: 1px solid rgba(90, 58, 34, 0.1); flex-grow: 1; overflow: hidden; }
        .transcript-scroll { flex-grow: 1; overflow-y: auto; padding: 1.25rem 1.5rem; display: flex; flex-direction: column; gap: 1rem; }
        .transcript-bubble { display: flex; flex-direction: column; gap: 0.35rem; }
        .bubble-header { display: flex; justify-content: space-between; align-items: center; }
        .speaker-name { font-size: 0.78rem; font-weight: 700; color: #7A1F1F; }
        .timestamp { font-size: 0.7rem; color: #8C4A2F; }
        .bubble-input { width: 100%; background: #ffffff; border: 1px solid rgba(90, 58, 34, 0.2); border-radius: 8px; padding: 0.65rem 0.85rem; color: #5A3A22; font-size: 0.82rem; line-height: 1.5; resize: none; outline: none; transition: border 0.2s; }
        .bubble-input:focus { border-color: #7A1F1F; }
        
        /* Comments Widget */
        .widget-comments { display: flex; flex-direction: column; background: #FFFDF2; padding-bottom: 1rem; border-bottom: 1px solid rgba(90, 58, 34, 0.08); }
        .comments-scroll { max-height: 180px; overflow-y: auto; padding: 1rem 1.5rem; display: flex; flex-direction: column; gap: 0.75rem; }
        .comment-card { background: #ffffff; border: 1px solid rgba(90, 58, 34, 0.1); border-radius: 8px; padding: 0.65rem 0.85rem; }
        .comment-hdr { display: flex; justify-content: space-between; font-size: 0.72rem; color: #8C4A2F; font-weight: 600; margin-bottom: 0.25rem; }
        .comment-user { color: #7A1F1F; }
        .comment-text { font-size: 0.8rem; color: #5A3A22; line-height: 1.45; }
        
        .comment-input-box { display: flex; gap: 0.5rem; padding: 0 1.5rem; }
        .comment-field { flex-grow: 1; background: #ffffff; border: 1.5px solid rgba(90, 58, 34, 0.2); border-radius: 8px; padding: 0.5rem 0.85rem; color: #5A3A22; font-size: 0.8rem; outline: none; }
        .comment-field:focus { border-color: #7A1F1F; }
        .comment-send-btn { background: #7A1F1F; color: #FFF5CB; border: none; border-radius: 8px; padding: 0 1rem; font-size: 0.8rem; font-weight: 700; cursor: pointer; transition: all 0.2s; }
        .comment-send-btn:hover { background: #8C4A2F; }
        
        /* Actions widget */
        .widget-actions { display: flex; align-items: center; justify-content: space-between; padding: 1.25rem 2.5rem; border-bottom: 1px solid rgba(90, 58, 34, 0.15); background: #FFFDF2; flex-shrink: 0; }
        .template-dropdown-group { display: flex; flex-direction: column; gap: 0.25rem; }
        .dropdown-lbl { font-size: 0.6rem; font-weight: 700; color: #8C4A2F; letter-spacing: 1px; }
        .template-select { background: #ffffff; color: #5A3A22; border: 1.5px solid rgba(90, 58, 34, 0.2); border-radius: 8px; padding: 0.5rem 2.25rem 0.5rem 1rem; outline: none; font-size: 0.85rem; font-weight: 600; cursor: pointer; }
        .template-select option { background: #ffffff; color: #5A3A22; }
        
        .generate-mom-btn { display: flex; align-items: center; gap: 0.5rem; background: #7A1F1F; color: #FFF5CB; border: none; padding: 0.6rem 1.25rem; border-radius: 8px; font-weight: 700; font-size: 0.85rem; cursor: pointer; transition: all 0.3s; }
        .generate-mom-btn:hover:not(:disabled) { background: #8C4A2F; box-shadow: 0 4px 15px rgba(122, 31, 31, 0.2); transform: translateY(-1px); }
        .generate-mom-btn:disabled { opacity: 0.55; cursor: not-allowed; }
        
        /* Document body workspace */
        .widget-mom-document { flex-grow: 1; overflow-y: auto; padding: 2.5rem; position: relative; }
        .mom-editor-area { max-width: 800px; margin: 0 auto; background: #FFFDF2; border: 1.5px solid rgba(122, 31, 31, 0.15); border-radius: 16px; padding: 3rem 2.5rem; box-shadow: 0 10px 40px rgba(90, 58, 34, 0.08); }
        
        .document-header { text-align: center; margin-bottom: 2rem; }
        .document-header h2 { font-size: 1rem; font-weight: 900; color: #8C4A2F; letter-spacing: 1px; margin: 0; }
        .document-header h3 { font-size: 1.2rem; font-weight: 800; font-family: 'Cormorant Garamond', Georgia, serif; color: #7A1F1F; margin: 0.25rem 0; }
        .divider-line { height: 2px; background: linear-gradient(90deg, transparent, rgba(122, 31, 31, 0.25), transparent); margin-top: 0.75rem; }
        
        .editor-section { display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 2rem; }
        .section-header-lbl { font-size: 0.72rem; font-weight: 800; color: #7A1F1F; letter-spacing: 1.2px; text-transform: uppercase; border-bottom: 1px solid rgba(90, 58, 34, 0.1); padding-bottom: 0.25rem; }
        
        .mom-section-textarea {
          width: 100%;
          background: #ffffff;
          border: 1px solid rgba(90, 58, 34, 0.2);
          border-radius: 10px;
          padding: 1rem;
          color: #5A3A22;
          font-size: 0.88rem;
          line-height: 1.6;
          outline: none;
          resize: none;
          overflow: hidden;
          height: auto;
          min-height: 120px;
          box-sizing: border-box;
          transition: border-color 0.2s;
          display: block;
        }
        .mom-section-textarea:focus {
          border-color: #7A1F1F;
        }
        
        /* Rich Text Editor inside bubbles */
        .rich-editor-box { background: #ffffff; border: 1px solid rgba(90, 58, 34, 0.15); border-radius: 10px; overflow: hidden; }
        .rich-editor-toolbar { display: flex; gap: 0.25rem; padding: 0.35rem 0.5rem; background: rgba(90, 58, 34, 0.02); border-bottom: 1px solid rgba(90, 58, 34, 0.08); }
        .toolbar-btn { display: flex; align-items: center; justify-content: center; padding: 0.25rem 0.5rem; border-radius: 4px; border: none; background: transparent; color: #8C4A2F; cursor: pointer; transition: all 0.15s; }
        .toolbar-btn:hover { background: rgba(90, 58, 34, 0.04); color: #7A1F1F; }
        .rich-editor-content { min-height: 100px; padding: 1rem; color: #5A3A22; font-size: 0.88rem; line-height: 1.6; outline: none; text-align: left; white-space: pre-wrap; }
        .rich-editor-content:focus { background: rgba(122, 31, 31, 0.01); }
        
        /* Checklist resolves */
        .checklist-container { display: flex; flex-direction: column; gap: 0.4rem; margin-bottom: 0.75rem; }
        .checklist-row { display: flex; align-items: center; gap: 0.75rem; background: rgba(90, 58, 34, 0.02); border: 1px solid rgba(90, 58, 34, 0.05); border-radius: 6px; padding: 0.5rem 0.75rem; }
        .checklist-text { flex-grow: 1; font-size: 0.83rem; color: #5A3A22; }
        .checklist-del-btn { border: none; background: transparent; color: #f87171; cursor: pointer; opacity: 0.4; transition: opacity 0.2s; }
        .checklist-del-btn:hover { opacity: 1; }
        .checklist-input-group { display: flex; gap: 0.5rem; }
        
        .add-field { flex-grow: 1; background: #ffffff; border: 1.5px solid rgba(90, 58, 34, 0.2); border-radius: 8px; padding: 0.5rem 0.75rem; color: #5A3A22; font-size: 0.82rem; outline: none; }
        .add-field:focus { border-color: #7A1F1F; }
        .add-btn { background: #5A3A22; color: #FFF5CB; border: none; padding: 0 1rem; border-radius: 8px; font-weight: 700; cursor: pointer; transition: all 0.2s; }
        .add-btn:hover { background: #7A1F1F; }
        
        /* Action items table */
        .tracker-table-wrapper { overflow-x: auto; background: rgba(90, 58, 34, 0.02); border: 1px solid rgba(90, 58, 34, 0.1); border-radius: 10px; margin-bottom: 0.75rem; }
        .tracker-table { width: 100%; border-collapse: collapse; text-align: left; font-size: 0.82rem; }
        .tracker-table th { padding: 0.65rem 1rem; background: rgba(90, 58, 34, 0.04); border-bottom: 1.5px solid rgba(122, 31, 31, 0.15); font-weight: 700; color: #7A1F1F; }
        .tracker-table td { padding: 0.65rem 1rem; border-bottom: 1px solid rgba(90, 58, 34, 0.05); color: #5A3A22; }
        
        .status-badge-toggle { border: none; border-radius: 4px; padding: 0.15rem 0.45rem; font-size: 0.68rem; font-weight: 700; cursor: pointer; text-transform: uppercase; letter-spacing: 0.5px; transition: all 0.2s; }
        .status-badge-toggle.completed { background: rgba(16, 185, 129, 0.15); color: #10b981; }
        .status-badge-toggle.pending { background: rgba(245, 158, 11, 0.15); color: #d97706; }
        .status-badge-toggle:hover { filter: brightness(1.2); }
        .item-del-btn { border: none; background: transparent; color: #f87171; opacity: 0.4; cursor: pointer; }
        .item-del-btn:hover { opacity: 1; }
        
        .tracker-input-row { display: flex; gap: 0.5rem; flex-wrap: wrap; }
        .tracker-input { background: #ffffff; border: 1.5px solid rgba(90, 58, 34, 0.2); border-radius: 8px; padding: 0.5rem 0.75rem; color: #5A3A22; font-size: 0.8rem; outline: none; }
        .tracker-input:focus { border-color: #7A1F1F; }
        .tracker-input.flex-2 { flex: 2; }
        .tracker-input.flex-1 { flex: 1; }
        .tracker-add-btn { background: #5A3A22; color: #FFF5CB; border: none; padding: 0.5rem 1rem; border-radius: 8px; font-weight: 700; font-size: 0.8rem; cursor: pointer; }
        .tracker-add-btn:hover { background: #7A1F1F; }
        
        .editor-textarea-meta { width: 100%; background: #ffffff; border: 1px solid rgba(90, 58, 34, 0.2); border-radius: 8px; padding: 0.75rem; color: #5A3A22; font-size: 0.83rem; line-height: 1.5; resize: none; outline: none; }
        .editor-textarea-meta:focus { border-color: #7A1F1F; }
        
        .signature-lbl { font-size: 0.65rem; font-weight: 700; color: #8C4A2F; text-transform: uppercase; margin-bottom: 0.25rem; display: block; }
        .signature-input { width: 100%; background: #ffffff; border: 1px solid rgba(90, 58, 34, 0.2); border-radius: 8px; padding: 0.55rem 0.75rem; color: #5A3A22; font-size: 0.82rem; outline: none; }
        .signature-input:focus { border-color: #7A1F1F; }
        
        .editor-status-bar { margin-top: 3rem; border-top: 1.5px solid rgba(90, 58, 34, 0.15); pt: 2rem; display: flex; justify-content: flex-end; }
        .status-toggles { display: flex; gap: 1rem; margin-top: 1.5rem; }
        .btn-status-publish { background: #7A1F1F; color: #FFF5CB; border: none; padding: 0.65rem 1.5rem; border-radius: 8px; font-weight: 700; font-size: 0.88rem; cursor: pointer; transition: all 0.2s; }
        .btn-status-publish:hover { background: #8C4A2F; }
        .btn-status-draft { background: transparent; border: 1.5px solid rgba(90, 58, 34, 0.25); color: #8C4A2F; padding: 0.65rem 1.5rem; border-radius: 8px; font-weight: 600; font-size: 0.88rem; cursor: pointer; }
        .btn-status-draft:hover { border-color: #8C4A2F; background: rgba(90, 58, 34, 0.05); }
        
        /* Empty / Alert views */
        .not-generated-state { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 6rem 2rem; text-align: center; border: 2px dashed rgba(122, 31, 31, 0.12); border-radius: 16px; background: rgba(255, 255, 255, 0.5); }
        .not-generated-state h3 { font-size: 1.25rem; font-family: 'Cormorant Garamond', Georgia, serif; color: #7A1F1F; margin-top: 1rem; margin-bottom: 0.5rem; }
        .not-generated-state p { font-size: 0.88rem; color: #8C4A2F; max-width: 420px; line-height: 1.6; }
        
        .error-alert { display: flex; align-items: center; gap: 0.75rem; background: rgba(239,68,68,0.08); border: 1px solid rgba(239,68,68,0.2); color: #f87171; padding: 1rem 1.5rem; border-radius: 8px; margin-bottom: 1.5rem; font-size: 0.88rem; }
        
        /* AI generation progress overlay */
        .ai-processing-overlay { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 5rem 2rem; background: rgba(255, 255, 255, 0.85); border-radius: 16px; border: 1px solid rgba(90, 58, 34, 0.1); }
        .overlay-title { font-size: 1.15rem; font-family: 'Cormorant Garamond', Georgia, serif; color: #7A1F1F; margin-bottom: 1.5rem; }
        .progress-bar-wrapper { width: 100%; max-width: 320px; height: 6px; background: rgba(90, 58, 34, 0.1); border-radius: 3px; overflow: hidden; margin-bottom: 2rem; }
        .progress-bar-fill { height: 100%; background: #7A1F1F; transition: width 0.4s ease-out; }
        
        .step-list { display: flex; flex-direction: column; gap: 0.85rem; width: 100%; max-width: 380px; text-align: left; }
        .step-item { display: flex; align-items: center; gap: 0.75rem; font-size: 0.85rem; color: #8C4A2F; transition: color 0.3s; }
        .step-item.active { color: #7A1F1F; font-weight: 700; }
      `}</style>

      {/* ── SMTP EMAIL MODAL ── */}
      {emailModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.5)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backdropFilter: 'blur(4px)'
        }}>
          <div style={{
            background: '#FFFDF9',
            border: '2px solid #5A3A22',
            borderRadius: '12px',
            width: '450px',
            maxHeight: '80vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 10px 25px rgba(90, 58, 34, 0.25)'
          }}>
            <div style={{
              background: '#7A1F1F',
              color: '#FFF5CB',
              padding: '16px 20px',
              fontSize: '1rem',
              fontWeight: 700,
              borderBottom: '2px solid #5A3A22',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <span>✉ Distribute Minutes of Meeting</span>
              <button 
                onClick={() => setEmailModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#FFF5CB', fontSize: '1.2rem', cursor: 'pointer' }}
              >
                &times;
              </button>
            </div>

            <div style={{ padding: '20px', flex: 1, overflowY: 'auto' }}>
              <p style={{ fontSize: '0.85rem', color: 'rgba(90, 58, 34, 0.8)', marginBottom: '14px', lineHeight: '1.4' }}>
                Select team members to email the finalized Minutes of Meeting (attached in both <b>PDF</b> and <b>Word</b> formats).
              </p>

              {loadingMembers ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
                  <div className="animate-spin" style={{ width: '24px', height: '24px', border: '3px solid #7A1F1F', borderTopColor: 'transparent', borderRadius: '50%' }}></div>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#5A3A22' }}>Team Directory</span>
                    <button 
                      onClick={handleSelectAll}
                      style={{ background: 'none', border: 'none', color: '#7A1F1F', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      {selectedEmails.length === teamMembers.length ? 'Deselect All' : 'Select All'}
                    </button>
                  </div>

                  <div style={{ 
                    border: '1px solid rgba(90, 58, 34, 0.2)', 
                    borderRadius: '8px', 
                    maxHeight: '220px', 
                    overflowY: 'auto', 
                    background: '#ffffff',
                    padding: '8px'
                  }}>
                    {teamMembers.map((member) => (
                      <div 
                        key={member.id} 
                        onClick={() => handleToggleEmail(member.email)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          background: selectedEmails.includes(member.email) ? 'rgba(122, 31, 31, 0.06)' : 'transparent',
                          transition: 'background 0.2s',
                          borderBottom: '1.5px solid rgba(90, 58, 34, 0.05)'
                        }}
                      >
                        <input 
                          type="checkbox"
                          checked={selectedEmails.includes(member.email)}
                          onChange={() => {}} // handled by row click
                          style={{ cursor: 'pointer', accentColor: '#7A1F1F' }}
                        />
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#5A3A22' }}>{member.name}</span>
                          <span style={{ fontSize: '0.75rem', color: 'rgba(90, 58, 34, 0.6)' }}>{member.email} • {member.role}</span>
                        </div>
                      </div>
                    ))}
                    {teamMembers.length === 0 && (
                      <div style={{ textAlign: 'center', padding: '20px', fontSize: '0.8rem', color: 'gray' }}>No team members found in the directory.</div>
                    )}
                  </div>

                  <div style={{ marginTop: '12px', fontSize: '0.8rem', color: '#7A1F1F', fontWeight: 600 }}>
                    Selected: {selectedEmails.length} recipients
                  </div>
                </>
              )}
            </div>

            <div style={{
              padding: '16px 20px',
              borderTop: '1px solid rgba(90, 58, 34, 0.1)',
              background: 'rgba(90, 58, 34, 0.02)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px'
            }}>
              <button 
                onClick={() => setEmailModalOpen(false)}
                style={{
                  background: 'transparent',
                  border: '1px solid rgba(90, 58, 34, 0.3)',
                  borderRadius: '6px',
                  padding: '8px 14px',
                  fontSize: '0.8rem',
                  color: '#5A3A22',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button 
                onClick={handleSendMomEmailSubmit}
                disabled={selectedEmails.length === 0}
                style={{
                  background: selectedEmails.length === 0 ? '#cccccc' : '#7A1F1F',
                  color: '#FFF5CB',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '8px 16px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: selectedEmails.length === 0 ? 'not-allowed' : 'pointer'
                }}
              >
                Send Emails
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
