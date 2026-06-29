import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { api, Meeting, TranscriptLine, MoM, ActionItem, User } from '../services/api';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Button,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Divider,
  Paper,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Tabs,
  Tab,
  Alert,
  Chip,
  LinearProgress,
  CircularProgress
} from '@mui/material';
import {
  Plus,
  Play,
  Square,
  Wand2,
  CheckCircle,
  ChevronRight,
  MessageSquare,
  Trash2,
  UploadCloud,
  Calendar,
  Layers,
  FileAudio,
  FileText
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
  createdAt: string;
}

const DEFAULT_MCC_TEMPLATE: MomTemplate = {
  id: 'mcc-faculty-default',
  name: 'MCC Faculty Meeting (Default)',
  institution: 'MADRAS CHRISTIAN COLLEGE (Autonomous)',
  department: 'DEPARTMENT OF BOTANY',
  address: 'Tambaram, Chennai – 600 059',
  meetingType: 'FACULTY MEETING',
  isDefault: true,
  createdAt: new Date().toISOString(),
  sections: [
    {
      id: 'members',
      label: 'Members Present',
      romeral: 'MEMBERS PRESENT',
      content: '',
      visible: true
    },
    {
      id: 'prayer',
      label: 'Prayer',
      romeral: 'I PRAYER',
      content: 'Commenced with a word of prayer.',
      visible: true
    },
    {
      id: 'welcome',
      label: 'Welcome and Greetings',
      romeral: 'II WELCOME AND GREETINGS',
      content: 'The Chairperson welcomed all members present to the meeting.',
      visible: true
    },
    {
      id: 'leave',
      label: 'Leave of Absence',
      romeral: 'III LEAVE OF ABSENCE',
      content: 'Nil',
      visible: true
    },
    {
      id: 'business',
      label: 'Business Arising from Minutes',
      romeral: 'IV BUSINESS ARISING FROM THE MINUTES',
      content: '',
      visible: true
    },
    {
      id: 'agenda',
      label: 'Agenda',
      romeral: 'V AGENDA',
      content: '',
      visible: true
    },
    {
      id: 'other',
      label: 'Any Other Points',
      romeral: 'ANY OTHER POINTS',
      content: '',
      visible: true
    },
    {
      id: 'signatures',
      label: 'Signatures',
      romeral: 'SIGNATURE',
      content: '',
      visible: true
    }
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
  createdAt: new Date().toISOString(),
  sections: [
    { id: 'members', label: 'Members Present', romeral: 'MEMBERS PRESENT', content: '', visible: true },
    { id: 'prayer', label: 'Prayer', romeral: 'I PRAYER', content: 'Commenced with silent prayer.', visible: true },
    { id: 'welcome', label: 'Welcome', romeral: 'II WELCOME AND GREETINGS', content: 'The Chair welcomed all members present to the meeting.', visible: true },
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
  createdAt: new Date().toISOString(),
  sections: [
    { id: 'summary', label: 'Executive Summary', romeral: 'EXECUTIVE SUMMARY', content: '', visible: true },
    { id: 'resolutions', label: 'Key Resolutions', romeral: 'KEY RESOLUTIONS', content: '', visible: true }
  ]
};

export const OrganizerDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<User[]>([]);
  const [depts, setDepts] = useState<any[]>([]);
  
  // Search params for query string routing
  const [searchParams] = useSearchParams();
  const queryMeetingId = searchParams.get('meetingId');

  // Active states
  const [activeMeeting, setActiveMeeting] = useState<Meeting | null>(null);
  const [activeTab, setActiveTab] = useState(0); // 0 = Dashboard landing/Scheduled, 1 = Live Recorder, 2 = Review MoM

  // Dialog States
  const [schedOpen, setSchedOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFormOpen, setUploadFormOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadStep, setUploadStep] = useState<number>(0);
  const [liveStartOpen, setLiveStartOpen] = useState(false);

  // New Meeting Form States
  const [title, setTitle] = useState('');
  const [agenda, setAgenda] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [venue, setVenue] = useState('Zoom Room A');
  const [deptId, setDeptId] = useState('');
  const [invitees, setInvitees] = useState<number[]>([]);

  // Audio Upload Form States
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadAgenda, setUploadAgenda] = useState('');
  // Audio Editor States
  const [audioIsPlaying, setAudioIsPlaying] = useState(false);
  const [audioProcessing, setAudioProcessing] = useState(false);
  const [dummyMomGenerated, setDummyMomGenerated] = useState(false);
  const [uploadProgressPercent, setUploadProgressPercent] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [momError, setMomError] = useState<string | null>(null);
  const [generationLogs, setGenerationLogs] = useState<string[]>([]);
  // Speaker suggestions from GPT-OSS-120B returned by upload endpoint
  const [_uploadSpeakerMapping, setUploadSpeakerMapping] = useState<Record<string, any>>({});
  const [stages, setStages] = useState({
    audioUploaded: false,
    transcriptGenerated: false,
    speakersIdentified: false,
    templateLoaded: false,
    aiRequestSent: false,
    aiResponseReceived: false,
    momGenerated: false,
    previewUpdated: false,
  });


  // Live Instant Meeting Form States
  const [instantTitle, setInstantTitle] = useState('');

  // Live Recording States
  const [isRecording, setIsRecording] = useState(false);
  const [recordingStatus, setRecordingStatus] = useState<'Scheduled' | 'Live' | 'Completed'>('Scheduled');
  const [liveTranscripts, setLiveTranscripts] = useState<TranscriptLine[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (isRecording || recordingStatus) {
      console.log('Live session status:', recordingStatus, 'isRecording:', isRecording);
    }
  }, [isRecording, recordingStatus]);

  // Review Workspace MoM States
  const [mom, setMom] = useState<MoM | null>(null);
  const [momSummary, setMomSummary] = useState('');
  const [momTitle, setMomTitle] = useState('');
  const [momDecisions, setMomDecisions] = useState<string[]>([]);
  const [newDecision, setNewDecision] = useState('');
  const [momActions, setMomActions] = useState<ActionItem[]>([]);
  const [actionTask, setActionTask] = useState('');
  const [actionResp, setActionResp] = useState('');
  const [actionDeadline, setActionDeadline] = useState('');
  
  // Signatures input
  const [facSign, setFacSign] = useState('');
  const [hodSign, setHodSign] = useState('');
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  // Template States
  const [templates, setTemplates] = useState<MomTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('mcc-faculty-default');
  const [momInstitution, setMomInstitution] = useState('MADRAS CHRISTIAN COLLEGE (Autonomous)');
  const [momDepartment, setMomDepartment] = useState('DEPARTMENT OF BOTANY');
  const [momAddress, setMomAddress] = useState('Tambaram, Chennai – 600 059');
  const [momMeetingType, setMomMeetingType] = useState('FACULTY MEETING');
  const [editableSections, setEditableSections] = useState<MomSection[]>([]);

  // Collapse state for MoM sections
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});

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

  // Keynotes Workflow States
  const [keynotesOpen, setKeynotesOpen] = useState(false);
  const [keynotesStep, setKeynotesStep] = useState(1);
  const [keynotesTitle, setKeynotesTitle] = useState('');
  const [keynotesDate, setKeynotesDate] = useState(new Date().toISOString().substring(0, 10));
  const [keynotesTime, setKeynotesTime] = useState('10:00');
  const [keynotesAttendeesInput, setKeynotesAttendeesInput] = useState('');
  const [keynotesPoints, setKeynotesPoints] = useState<Array<{ speaker: string; text: string }>>([
    { speaker: '', text: '' }
  ]);
  const [keynotesTemplate, setKeynotesTemplate] = useState('mcc-faculty-default');
  const [keynotesCustomTemplate, setKeynotesCustomTemplate] = useState('');
  const [keynotesGenerating, setKeynotesGenerating] = useState(false);
  const [keynotesError, setKeynotesError] = useState('');

  const resetKeynotesState = () => {
    setKeynotesStep(1);
    setKeynotesTitle('');
    setKeynotesDate(new Date().toISOString().substring(0, 10));
    setKeynotesTime('10:00');
    setKeynotesAttendeesInput('');
    setKeynotesPoints([{ speaker: '', text: '' }]);
    setKeynotesTemplate('mcc-faculty-default');
    setKeynotesCustomTemplate('');
    setKeynotesGenerating(false);
    setKeynotesError('');
  };

  const loadStoredTemplates = () => {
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
    } catch (e) {
      console.error("MoM generation error:", e);
    }
    if (list.length === 0) {
      list = [DEFAULT_MCC_TEMPLATE, DEFAULT_ACADEMIC_TEMPLATE, DEFAULT_EXECUTIVE_TEMPLATE];
    }
    setTemplates(list);
    return list;
  };

  const applyTemplate = (templateId: string, currentTemplates?: MomTemplate[], momData?: MoM | null, customMeeting?: Meeting | null) => {
    const list = currentTemplates || templates;
    const match = list.find(t => t.id === templateId) || list.find(t => t.isDefault) || DEFAULT_MCC_TEMPLATE;
    setSelectedTemplateId(match.id);
    setMomInstitution(match.institution);
    setMomDepartment(match.department);
    setMomAddress(match.address);
    setMomMeetingType(match.meetingType);
    
    const sections: MomSection[] = JSON.parse(JSON.stringify(match.sections));
    
    const currentMeeting = customMeeting !== undefined ? customMeeting : activeMeeting;
    const activeMom = momData !== undefined ? momData : mom;

    if (activeMom) {
      // section_contents from AI — exact per-section text keyed by section ID
      const aiSectionContents: Record<string, string> = {};
      if (activeMom.sections && Array.isArray(activeMom.sections)) {
        activeMom.sections.forEach((sec: any) => {
          if (sec && sec.id) {
            aiSectionContents[sec.id] = sec.content || '';
          }
        });
      } else if ((activeMom as any).section_contents) {
        Object.assign(aiSectionContents, (activeMom as any).section_contents);
      }

      sections.forEach(s => {
        // ── Priority 1: use AI's section_contents if it has real content for this ID ──
        if (aiSectionContents[s.id] && aiSectionContents[s.id].trim()) {
          s.content = aiSectionContents[s.id].trim();
          return;
        }

        // ── Priority 2: well-known section IDs mapped from the MoM object ──
        if (s.id === 'summary' || s.id === 'executive') {
          if (activeMom.summary) s.content = activeMom.summary;
        } else if (s.id === 'agenda' || s.id === 'business' || s.id === 'resolutions') {
          let content = '';
          if (activeMom.agenda_discussion && Array.isArray(activeMom.agenda_discussion)) {
            content += activeMom.agenda_discussion.map((ad: any) => {
              if (!ad) return '';
              const agendaText = typeof ad === 'string' ? ad : (ad.agenda || ad.topic || '');
              const discussionText = typeof ad === 'string' ? '' : (ad.discussion || '');
              return `• ${String(agendaText).toUpperCase()}\n${discussionText}`;
            }).filter(Boolean).join('\n\n');
          }
          if (activeMom.decisions && Array.isArray(activeMom.decisions) && activeMom.decisions.length > 0) {
            if (content) content += '\n\n';
            content += `RESOLUTIONS/DECISIONS:\n` + activeMom.decisions.map(d => `• ${d}`).join('\n');
          }
          if (activeMom.action_items && Array.isArray(activeMom.action_items) && activeMom.action_items.length > 0) {
            if (content) content += '\n\n';
            content += `ACTION ITEMS:\n` + activeMom.action_items.map(ai => `• [${ai.status}] ${ai.task} (Responsible: ${ai.responsible_person}, Deadline: ${ai.deadline})`).join('\n');
          }
          if (content) s.content = content;
        } else if (s.id === 'members' || s.id === 'attendance') {
          // Use real participants if available; otherwise use unique speakers from transcripts
          if (currentMeeting?.participants && currentMeeting.participants.length > 0) {
            s.content = currentMeeting.participants.map(p => p.name).join('\n');
          } else if (liveTranscripts && liveTranscripts.length > 0) {
            const uniqueSpeakers = Array.from(new Set(liveTranscripts.map(t => t.speaker_name).filter(Boolean)));
            if (uniqueSpeakers.length > 0) {
              s.content = uniqueSpeakers.join('\n');
            } else {
              s.content = '';
            }
          } else {
            s.content = '';
          }
        } else if (s.id === 'signatures' || s.id === 'signatures-block') {
          // Use real participants or transcripts to generate signature lines
          if (currentMeeting?.participants && currentMeeting.participants.length > 0) {
            s.content = currentMeeting.participants.map((p, i) => `${p.name} - ${i === 0 ? 'Head of the Department' : 'Member'}`).join('\n\n');
          } else if (liveTranscripts && liveTranscripts.length > 0) {
            const uniqueSpeakers = Array.from(new Set(liveTranscripts.map(t => t.speaker_name).filter(Boolean)));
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
    } else {
      // Dynamic defaults even when activeMom is not loaded yet (e.g. fresh template preview before generation)
      sections.forEach(s => {
        if (s.id === 'members' || s.id === 'attendance') {
          if (currentMeeting?.participants && currentMeeting.participants.length > 0) {
            s.content = currentMeeting.participants.map(p => p.name).join('\n');
          } else if (liveTranscripts && liveTranscripts.length > 0) {
            const uniqueSpeakers = Array.from(new Set(liveTranscripts.map(t => t.speaker_name).filter(Boolean)));
            if (uniqueSpeakers.length > 0) {
              s.content = uniqueSpeakers.join('\n');
            }
          }
        } else if (s.id === 'signatures' || s.id === 'signatures-block') {
          if (currentMeeting?.participants && currentMeeting.participants.length > 0) {
            s.content = currentMeeting.participants.map((p, i) => `${p.name} - ${i === 0 ? 'Head of the Department' : 'Member'}`).join('\n\n');
          } else if (liveTranscripts && liveTranscripts.length > 0) {
            const uniqueSpeakers = Array.from(new Set(liveTranscripts.map(t => t.speaker_name).filter(Boolean)));
            if (uniqueSpeakers.length > 0) {
              s.content = uniqueSpeakers.map((sp, i) => `${sp} - ${i === 0 ? 'Head of the Department' : 'Member'}`).join('\n\n');
            }
          }
        }
      });
    }
    
    setEditableSections(sections);
    
    const meetingDate = currentMeeting?.date ? new Date(currentMeeting.date) : new Date();
    const dateFormatted = meetingDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase();
    const meetingTime = currentMeeting?.time || '12.40 PM';
    const meetingVenue = currentMeeting?.venue || 'DEPARTMENT LIBRARY';
    setMomTitle(`MINUTES OF THE ${match.meetingType} HELD ON ${dateFormatted} AT ${meetingTime} IN ${meetingVenue}`);
  };


  const handleTemplateChange = (val: string) => {
    setSelectedTemplateId(val);
    applyTemplate(val);
  };

  const downloadMoMAsPDF = () => {
    const sectionHTML = editableSections
      .filter(s => s.visible)
      .map(s => {
        if (s.id === 'signatures') {
          const sigs = s.content.split('\n').filter(Boolean).map(line =>
            `<div style="margin-top:22px; border-bottom:1px solid #888; padding-bottom:2px; width:70%; font-size:11pt;">${line}</div>`
          ).join('');
          return `<div style="margin-top:28px; page-break-inside: avoid;">
            <div style="font-weight:bold; font-size:11pt; letter-spacing:0.5px; margin-bottom:6px; text-transform:uppercase;">${s.romeral || s.label}</div>
            ${sigs}
          </div>`;
        }
        if (s.id === 'members') {
          const members = s.content.split('\n').filter(Boolean).map(m =>
            `<div style="margin-bottom:4px;">${m}</div>`
          ).join('');
          return `<div style="margin-top:18px;">
            <div style="font-weight:bold; text-transform:uppercase; font-size:11pt; letter-spacing:0.5px; margin-bottom:6px;">${s.romeral || s.label}</div>
            <div style="font-size:11pt; line-height:1.75; white-space:pre-wrap;">${members}</div>
          </div>`;
        }
        const contentFormatted = s.content
          .split('\n')
          .map(line => line.startsWith('•') ? `<div style="margin-left:24px; margin-bottom:4px;">&#8226; ${line.substring(1).trim()}</div>`
            : line.trim() ? `<div style="margin-bottom:6px;">${line}</div>` : '<div style="margin-bottom:4px;"></div>')
          .join('');
        return `<div style="margin-top:18px;">
          <div style="font-weight:bold; text-transform:uppercase; font-size:11pt; letter-spacing:0.5px; margin-bottom:6px;">${s.romeral || s.label}</div>
          <div style="font-size:11pt; line-height:1.75;">${contentFormatted}</div>
        </div>`;
      }).join('');

    const html = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"/><title>Minutes of Meeting</title>
<style>
  @page { margin: 2cm 2.5cm; size: A4; }
  body { font-family: 'Times New Roman', Times, serif; font-size: 12pt; color: #111; line-height: 1.75; margin: 0; }
  .header { text-align: center; margin-bottom: 18px; }
  .header h1 { font-size: 14pt; font-weight: bold; margin: 0 0 2px; text-transform: uppercase; letter-spacing: 1px; }
  .header h2 { font-size: 13pt; font-weight: bold; margin: 0 0 2px; text-transform: uppercase; }
  .header p { font-size: 11pt; margin: 0; }
  .title { text-align: center; font-weight: bold; font-size: 12pt; text-transform: uppercase; margin: 16px 0; letter-spacing: 0.5px; border-top: 1.5px solid #333; border-bottom: 1.5px solid #333; padding: 8px 0; }
  .footer { margin-top: 40px; text-align: center; font-size: 9pt; color: #777; border-top: 0.5px solid #ccc; padding-top: 8px; }
</style></head>
<body>
<div class="header">
  <h1>${momDepartment}</h1>
  <h2>${momInstitution}</h2>
  <p>${momAddress}</p>
  <p style="font-size: 11pt; margin-top: 5px; font-weight: bold; text-transform: uppercase;">${momMeetingType}</p>
</div>
<div class="title">${momTitle}</div>

${sectionHTML}

<div class="footer">Generated by Executive Boardroom MoM AI &middot; ${new Date().toLocaleString()} &middot; ${uploadFileName || 'board_session_may2026.mp3'}</div>
</body></html>`;

    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) { alert('Please allow popups to download PDF.'); return; }
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 700);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const list = await api.meetings.list();
      setMeetings(list);
      const uRes = await api.admin.listUsers();
      setUsers(uRes);
      const dRes = await api.admin.listDepartments();
      setDepts(dRes);
    } catch (err) {
      console.error('Error loading organizer data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteMeetingClick = async (meetingId: number, meetingTitle: string) => {
    if (window.confirm(`Are you sure you want to permanently delete the meeting "${meetingTitle}" and all of its records?`)) {
      try {
        await api.meetings.delete(meetingId);
        await loadData();
      } catch (err: any) {
        alert('Failed to delete meeting: ' + (err.message || 'Unknown error'));
      }
    }
  };

  // Load standard data on mount
  useEffect(() => {
    loadData();
    const loaded = loadStoredTemplates();
    applyTemplate('mcc-faculty-default', loaded);

    const handleUpdate = () => {
      loadData();
    };
    window.addEventListener('meetingUpdated', handleUpdate);
    return () => {
      window.removeEventListener('meetingUpdated', handleUpdate);
    };
  }, []);

  // Reload templates when upload dialog opens
  useEffect(() => {
    if (uploadOpen) {
      const loaded = loadStoredTemplates();
      applyTemplate(selectedTemplateId, loaded);
    }
  }, [uploadOpen]);

  // Listen for meetingId query parameter (linked to sidebar history clicks)
  useEffect(() => {
    if (queryMeetingId && meetings.length > 0) {
      const match = meetings.find(m => m.id === parseInt(queryMeetingId));
      if (match) {
        enterReviewWorkspace(match);
      }
    } else if (!queryMeetingId) {
      setActiveMeeting(null);
      setActiveTab(0);
    }
  }, [queryMeetingId, meetings]);

  // Sync stages for activeMeeting
  useEffect(() => {
    if (activeMeeting) {
      const syncStages = async () => {
        try {
          const trans = await api.mom.getTranscripts(activeMeeting.id);
          setLiveTranscripts(trans);
          let existingMom = null;
          try {
            existingMom = await api.mom.get(activeMeeting.id);
            setMom(existingMom);
            setMomSummary(existingMom.summary || '');
            setMomDecisions(existingMom.decisions || []);
            setMomActions(existingMom.action_items || []);
            setFacSign(existingMom.faculty_signature || '');
            setHodSign(existingMom.hod_signature || '');
            applyTemplate(existingMom.template_id ? String(existingMom.template_id) : selectedTemplateId, templates, existingMom, activeMeeting);
          } catch (e) {
            setMom(null);
            console.error("MoM generation error:", e);
          }

          setStages({
            audioUploaded: activeMeeting.status === 'Completed' || activeMeeting.status === 'Live',
            transcriptGenerated: trans.length > 0,
            speakersIdentified: trans.some(t => t.speaker_name && t.speaker_name !== 'Participant'),
            templateLoaded: !!(existingMom?.template_id || selectedTemplateId),
            aiRequestSent: !!existingMom,
            aiResponseReceived: !!existingMom,
            momGenerated: !!existingMom,
            previewUpdated: !!existingMom,
          });
        } catch (err) {
          console.error('Error syncing diagnostic stages:', err);
        }
      };
      syncStages();
    }
  }, [activeMeeting]);

  // --- WebSocket Connection for Live Recording ---
  const startLiveRecording = () => {
    if (!activeMeeting) return;
    
    const wsUrl = `ws://localhost:5001/?meetingId=${activeMeeting.id}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('WS Connection established.');
      ws.send(JSON.stringify({ type: 'start_recording' }));
      setIsRecording(true);
      setRecordingStatus('Live');
      setLiveTranscripts([]);
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'transcript_line') {
        setLiveTranscripts((prev) => [...prev, data.line]);
      } else if (data.type === 'status_changed') {
        setRecordingStatus(data.status);
      } else if (data.type === 'simulation_finished') {
        stopLiveRecording();
      }
    };

    ws.onclose = () => {
      console.log('WS Connection closed.');
      setIsRecording(false);
    };
  };

  const stopLiveRecording = () => {
    if (wsRef.current) {
      wsRef.current.send(JSON.stringify({ type: 'stop_recording' }));
      wsRef.current.close();
    }
    setIsRecording(false);
    setRecordingStatus('Completed');
    loadData();
  };

  // --- MoM Review Workspace Handlers ---
  const enterReviewWorkspace = async (meeting: Meeting) => {
    navigate(`/mom/${meeting.id}`);
  };

  const handleGenerateMoM = async () => {
    if (!activeMeeting) return;
    console.log("LOADING: true");
    setLoading(true);
    setMomError(null);
    const logs = ['AI generation started'];
    setGenerationLogs([...logs]);
    console.log("SET STAGES: templateLoaded: true, aiRequestSent: true");
    setStages(prev => ({
      ...prev,
      templateLoaded: true,
      aiRequestSent: true,
      aiResponseReceived: false,
      momGenerated: false,
      previewUpdated: false,
    }));
    try {
      logs.push('AI request sent');
      setGenerationLogs([...logs]);

      const isMock = activeMeeting.title.toLowerCase().includes('mock') || activeMeeting.agenda.toLowerCase().includes('mock');
      let generated: any;
      try {
        if (isMock) {
          generated = {
            meeting_id: activeMeeting.id,
            summary: 'TEST MINUTES GENERATED SUCCESSFULLY',
            agenda_discussion: [
              {
                agenda: 'Mock Agenda Discussion',
                discussion: 'TEST MINUTES GENERATED SUCCESSFULLY'
              }
            ],
            decisions: [
              'TEST MINUTES GENERATED SUCCESSFULLY'
            ],
            action_items: [
              {
                id: 'item_mock_1',
                task: 'TEST MINUTES GENERATED SUCCESSFULLY',
                responsible_person: 'Mock Speaker',
                deadline: 'Immediate',
                status: 'Pending'
              }
            ],
            sections: [
              {
                id: 'summary',
                label: 'Executive Summary',
                romeral: 'EXECUTIVE SUMMARY',
                content: 'TEST MINUTES GENERATED SUCCESSFULLY',
                visible: true
              },
              {
                id: 'resolutions',
                label: 'Key Resolutions',
                romeral: 'KEY RESOLUTIONS',
                content: 'TEST MINUTES GENERATED SUCCESSFULLY',
                visible: true
              }
            ],
            status: 'Draft',
            template_id: selectedTemplateId
          };
          await new Promise(r => setTimeout(r, 1000));
        } else {
          generated = await api.mom.generate(activeMeeting.id, selectedTemplateId);
        }
      } catch (err: any) {
        throw new Error('AI MoM generation failed: ' + err.message);
      }

      logs.push('AI response received');
      logs.push('Minutes parsed successfully');
      setGenerationLogs([...logs]);
      console.log("SET STAGES: aiResponseReceived: true, momGenerated: true");
      setStages(prev => ({
        ...prev,
        aiResponseReceived: true,
        momGenerated: true,
      }));

      try {
        setMom(generated);
        setMomSummary(generated.summary);
        setMomDecisions(generated.decisions);
        setMomActions(generated.action_items);
        applyTemplate(selectedTemplateId, templates, generated, activeMeeting);
      } catch (err: any) {
        throw new Error('Preview rendering failed: ' + (err.message || 'Failed to render template layout.'));
      }

      logs.push('Preview updated');
      setGenerationLogs([...logs]);
      console.log("SET STAGES: previewUpdated: true");
      setStages(prev => ({
        ...prev,
        previewUpdated: true,
      }));

      // Print logs as requested
      console.log("API RESPONSE:", generated);
      console.log("GENERATED MOM:", generated);
      console.log("LOADING:", false);
      console.log("PREVIEW:", true);
    } catch (err: any) {
      console.error('[AI Trace] Generation UI error:', err);
      setMomError(err.message || 'Error generating Minutes.');
    } finally {
      console.log("LOADING: false");
      setLoading(false);
    }
  };

  const handleUpdateMoM = async (statusOverride?: string) => {
    if (!activeMeeting || !mom) return;
    try {
      const finalStatus = statusOverride || mom.status || 'Draft';
      const updated = await api.mom.update(activeMeeting.id, {
        summary: momSummary,
        decisions: momDecisions,
        action_items: momActions,
        status: finalStatus as any,
        faculty_signature: facSign,
        hod_signature: hodSign,
        template_id: isNaN(Number(selectedTemplateId)) ? undefined : Number(selectedTemplateId)
      });
      setMom(updated);
      alert(`MoM updated successfully. Status: ${finalStatus}`);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error saving MoM details.');
    }
  };

  // Decisions list operations
  const handleAddDecision = () => {
    if (!newDecision.trim()) return;
    setMomDecisions([...momDecisions, newDecision.trim()]);
    setNewDecision('');
  };

  const handleRemoveDecision = (idx: number) => {
    setMomDecisions(momDecisions.filter((_, i) => i !== idx));
  };

  // Action items list operations
  const handleAddActionItem = () => {
    if (!actionTask.trim() || !actionResp.trim()) return;
    setMomActions([
      ...momActions,
      {
        task: actionTask.trim(),
        responsible_person: actionResp.trim(),
        deadline: actionDeadline.trim() || 'Next Meeting',
        status: 'Pending'
      }
    ]);
    setActionTask('');
    setActionResp('');
    setActionDeadline('');
  };

  const handleRemoveActionItem = (idx: number) => {
    setMomActions(momActions.filter((_, i) => i !== idx));
  };

  // Comments operations
  const handleAddComment = async () => {
    if (!activeMeeting || !newComment.trim()) return;
    try {
      const added = await api.mom.addComment(activeMeeting.id, newComment);
      setComments([...comments, added]);
      setNewComment('');
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Schedule handler
  const handleSchedule = async () => {
    try {
      const res = await api.meetings.create({
        title,
        agenda,
        date,
        time,
        venue,
        department_id: deptId ? parseInt(deptId) : undefined
      });
      if (invitees.length > 0) {
        const createdMeeting = res as any;
        await api.meetings.syncParticipants(createdMeeting.meetingId || res.id, invitees);
      }
      setSchedOpen(false);
      setTitle('');
      setAgenda('');
      setDate('');
      setTime('');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error scheduling meeting.');
    }
  };

  const validateFile = (file: File) => {
    const validExts = ['.mp3', '.wav', '.m4a', '.aac', '.ogg'];
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!validExts.includes(ext)) {
      return { valid: false, message: 'Unsupported file extension. Only MP3, WAV, M4A, AAC, and OGG are allowed.' };
    }
    const maxBytes = 500 * 1024 * 1024; // 500MB
    if (file.size > maxBytes) {
      return { valid: false, message: 'File is too large. Maximum allowed size is 500MB.' };
    }
    return { valid: true, message: '' };
  };

  // Real Audio file uploading and AI processing pipeline handler
  const handleUploadAudioSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadError('Please select an audio file first.');
      return;
    }

    const check = validateFile(selectedFile);
    if (!check.valid) {
      setUploadError(check.message);
      return;
    }

    console.log("AUDIO_PROCESSING: true");
    setAudioProcessing(true);
    setUploadError(null);
    setUploadProgressPercent(0);
    console.log("UPLOAD_STEP: 1 (Creating Meeting Room)");
    setUploadStep(1); // Creating Meeting Room

    setUploadSpeakerMapping({});
    setStages({
      audioUploaded: false,
      transcriptGenerated: false,
      speakersIdentified: false,
      templateLoaded: false,
      aiRequestSent: false,
      aiResponseReceived: false,
      momGenerated: false,
      previewUpdated: false,
    });

    const logs = ['Upload Audio initiated'];
    setGenerationLogs([...logs]);

    let meetingId: number | null = null;
    let hasError = false;

    try {
      const dateStr = new Date().toISOString().split('T')[0];
      const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      // Step 1: Create meeting
      try {
        const createRes = await api.meetings.create({
          title: uploadTitle || `Session (${selectedFile.name})`,
          agenda: uploadAgenda || `Automated transcription & minutes generated from audio file: ${selectedFile.name}.`,
          date: dateStr,
          time: timeStr,
          venue: 'Uploaded Audio Workspace',
          status: 'Completed'
        });
        meetingId = (createRes as any).meetingId || createRes.id;
        if (!meetingId) {
          throw new Error('Failed to retrieve meeting ID.');
        }
      } catch (err: any) {
        throw new Error('Upload failed: ' + (err.message || 'Failed to create meeting room.'));
      }

      // Step 1.5: Set template selection in db before upload starts
      try {
        await api.meetings.update(meetingId, { template_id: selectedTemplateId as any });
        console.log("SET STAGES: templateLoaded: true");
        setStages(prev => ({ ...prev, templateLoaded: true }));
      } catch (err: any) {
        throw new Error('Template selection failed: ' + (err.message || 'Failed to apply template.'));
      }

      console.log("UPLOAD_STEP: 2 (Uploading File)");
      setUploadStep(2); // Uploading File
      logs.push('Uploading file to server');
      setGenerationLogs([...logs]);

      // Step 2: Upload audio file (backend: transcode → local Whisper → GPT-OSS-120B diarization → MoM)
      try {
        console.log("SET STAGES: aiRequestSent: true");
        setStages(prev => ({ ...prev, aiRequestSent: true }));
        const uploadResult = await api.meetings.uploadRecording(meetingId, selectedFile, (percent) => {
          setUploadProgressPercent(percent);
        });
        // Capture GPT-OSS-120B speaker suggestions returned from upload
        const suggestedMapping = uploadResult?.mom?.speaker_mapping || {};
        if (Object.keys(suggestedMapping).length > 0) {
          console.log('[Speaker Suggestions] GPT-OSS-120B returned:', JSON.stringify(suggestedMapping));
          setUploadSpeakerMapping(suggestedMapping);
        }
        console.log("SET STAGES: audioUploaded: true, aiResponseReceived: true");
        setStages(prev => ({ ...prev, audioUploaded: true, aiResponseReceived: true }));
        logs.push('Audio uploaded · Local Whisper transcription complete · Speaker suggestions generated');
        setGenerationLogs([...logs]);
      } catch (err: any) {
        const msg = err.message || '';
        if (msg.includes('transcode') || msg.includes('transcribe') || msg.includes('transcription') || msg.includes('ASR') || msg.includes('Whisper') || msg.includes('speech recognized')) {
          throw new Error('Transcription failed: ' + msg);
        } else if (msg.includes('diarize') || msg.includes('diarization') || msg.includes('speaker')) {
          throw new Error('Speaker identification failed: ' + msg);
        } else if (msg.includes('MoM') || msg.includes('generation') || msg.includes('minutes') || msg.includes('API key')) {
          throw new Error('MoM generation failed: ' + msg);
        } else {
          throw new Error('Upload failed: ' + msg);
        }
      }

      console.log("UPLOAD_STEP: 3 (Transcribing & Diarizing)");
      setUploadStep(3); // Transcribing & Diarizing
      logs.push('Retrieving transcripts and speaker tags');
      setGenerationLogs([...logs]);

      // Step 3: Fetch the generated transcripts and confirm speaker identification
      let trans: any[] = [];
      try {
        trans = await api.mom.getTranscripts(meetingId);
        setLiveTranscripts(trans);
        const hasSpeakers = trans.some((t: any) => t.speaker_name && t.speaker_name !== 'Participant');
        console.log("SET STAGES: transcriptGenerated:", trans.length > 0, ", speakersIdentified:", hasSpeakers);
        setStages(prev => ({
          ...prev,
          transcriptGenerated: trans.length > 0,
          speakersIdentified: hasSpeakers
        }));
      } catch (err: any) {
        throw new Error('Speaker identification failed: ' + (err.message || 'Failed to load transcripts.'));
      }

      console.log("UPLOAD_STEP: 4 (Extracting MoM)");
      setUploadStep(4); // Extracting MoM
      logs.push('Fetching generated Minutes of Meeting');
      setGenerationLogs([...logs]);

      // Step 4: Fetch generated MoM details
      let momData;
      try {
        momData = await api.mom.get(meetingId);
        setMom(momData);
        setMomSummary(momData.summary || '');
        setMomDecisions(momData.decisions || []);
        setMomActions(momData.action_items || []);
        setFacSign(momData.faculty_signature || '');
        setHodSign(momData.hod_signature || '');
        console.log("SET STAGES: momGenerated: true");
        setStages(prev => ({ ...prev, momGenerated: true }));
      } catch (err: any) {
        throw new Error('MoM generation failed: ' + (err.message || 'Failed to retrieve MoM details.'));
      }

      setUploadFileName(selectedFile.name);
      console.log("DUMMY_MOM_GENERATED: true");
      setDummyMomGenerated(true);

      // Fetch meeting with participants to get activeMeeting correctly set
      let fullMeeting;
      try {
        fullMeeting = await api.meetings.get(meetingId);
        setActiveMeeting(fullMeeting);
      } catch (err: any) {
        throw new Error('Preview rendering failed: ' + (err.message || 'Failed to fetch full meeting room details.'));
      }

      // Apply selected template
      try {
        applyTemplate(selectedTemplateId, templates, momData);
        console.log("SET STAGES: previewUpdated: true");
        setStages(prev => ({ ...prev, previewUpdated: true }));
        logs.push('Preview updated');
        setGenerationLogs([...logs]);
      } catch (err: any) {
        throw new Error('Preview rendering failed: ' + (err.message || 'Failed to render template layout.'));
      }

      // Success! Close form and navigate directly to MomWorkspace
      // The speaker_mapping stored in DB will be auto-loaded by MomWorkspace.loadWorkspaceData()
      console.log("UPLOAD_FORM_OPEN: false, navigating to /mom/", meetingId);
      setUploadFormOpen(false);
      loadData();
      navigate(`/mom/${meetingId}`);

      // Print logs as requested
      console.log("API RESPONSE:", momData);
      console.log("GENERATED MOM:", momData);
      console.log("LOADING:", false);
      console.log("PREVIEW:", true);
    } catch (err: any) {
      console.error(err);
      setUploadError(err.message || 'Error processing audio file upload.');
      hasError = true;
    } finally {
      console.log("AUDIO_PROCESSING: false");
      setAudioProcessing(false);
      if (!hasError) {
        setUploadStep(0);
      }
    }
  };

  // Helper to save/publish uploaded MoM changes
  const handleSaveUploadedMoM = async (targetStatus: string) => {
    if (!activeMeeting || !mom) return;
    setAudioProcessing(true);
    try {
      // Find summary section or use existing momSummary
      const summarySection = editableSections.find(s => s.id === 'summary');
      const finalSummary = summarySection ? summarySection.content : momSummary;

      // Update in db
      const updated = await api.mom.update(activeMeeting.id, {
        summary: finalSummary,
        decisions: momDecisions,
        action_items: momActions,
        status: targetStatus as any,
        faculty_signature: facSign,
        hod_signature: hodSign,
        template_id: isNaN(Number(selectedTemplateId)) ? undefined : Number(selectedTemplateId)
      });
      setMom(updated);
      alert(`MoM saved successfully with status: ${targetStatus}`);
      setUploadOpen(false);
      setDummyMomGenerated(false);
      setMom(null);
      navigate('/organizer');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error saving MoM details.');
    } finally {
      setAudioProcessing(false);
    }
  };

  // Instant Live Meeting handler
  const handleStartInstantLive = async (e: React.FormEvent) => {
    e.preventDefault();
    setLiveStartOpen(false);
    setLoading(true);
    try {
      const dateStr = new Date().toISOString().split('T')[0];
      const m = await api.meetings.create({
        title: instantTitle || `Live Board Session - ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        agenda: 'Instant live WebSocket recording node. Speaker diarization running.',
        date: dateStr,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        venue: 'Zoom Room A',
        status: 'Live'
      });

      // Reload
      const list = await api.meetings.list();
      setMeetings(list);

      // Connect recorder
      setActiveMeeting(m);
      setRecordingStatus('Live');
      setLiveTranscripts([]);
      setActiveTab(1);

      // Start socket connection
      setTimeout(() => {
        startLiveRecording();
      }, 500);
    } catch (err: any) {
      alert(err.message || 'Failed to start live session.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateFromKeynotes = async () => {
    setKeynotesGenerating(true);
    setKeynotesError('');
    try {
      const attendeesList = keynotesAttendeesInput
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      const validPoints = keynotesPoints.filter(kp => kp.speaker && kp.text.trim());

      const payload = {
        title: keynotesTitle,
        date: keynotesDate,
        time: keynotesTime,
        attendees: attendeesList,
        keynotes: validPoints,
        templateId: keynotesTemplate
      };

      const res = await api.meetings.createFromKeynotes(payload);
      
      setKeynotesOpen(false);
      resetKeynotesState();
      
      // Navigate to the minutes editor directly!
      navigate(`/mom/${res.meetingId}`);
    } catch (err: any) {
      console.error('Error generating from keynotes:', err);
      setKeynotesError(err.message || 'Error generating Minutes of Meeting. Please try again.');
    } finally {
      setKeynotesGenerating(false);
    }
  };

  return (
    <Box sx={{ flexGrow: 1 }}>
      {loading && <LinearProgress color="secondary" sx={{ position: 'fixed', top: 0, left: 280, right: 0, zIndex: 9999, height: 3 }} />}
      {/* Top Banner Header aligned with drawing */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Typography 
            variant="h4" 
            sx={{ 
              fontWeight: 800, 
              color: 'text.primary',
              fontFamily: "'Cormorant Garamond', Georgia, serif",
              fontSize: '2.5rem',
              letterSpacing: -0.5
            }}
          >
            Dashboard
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
          {/* + templates Link from drawing */}
          <Button
            variant="outlined"
            startIcon={<Layers className="w-4 h-4" />}
            onClick={() => navigate('/templates')}
            sx={{ 
              borderColor: '#D8A25E', 
              color: 'text.secondary',
              '&:hover': { borderColor: '#8C4A2F', bgcolor: 'rgba(216, 162, 94, 0.08)' },
              borderRadius: '8px',
              fontWeight: 600
            }}
          >
            + templates
          </Button>

          <Button
            variant="contained"
            color="primary"
            startIcon={<Plus className="w-4 h-4" />}
            onClick={() => setSchedOpen(true)}
            sx={{ 
              borderRadius: '8px',
              py: 1,
              px: 2.5,
              fontWeight: 600,
              bgcolor: '#7A1F1F',
              color: '#FFF5CB',
              '&:hover': { bgcolor: '#8C4A2F', color: 'white' }
            }}
          >
            Schedule Meeting
          </Button>
        </Box>
      </Box>

      {/* Tabs */}
      <Tabs
        value={activeTab}
        onChange={(_e, val) => setActiveTab(val)}
        sx={{ 
          borderBottom: 1, 
          borderColor: 'divider', 
          mb: 4,
          '& .MuiTab-root': {
            fontWeight: 700,
            textTransform: 'none',
            fontSize: '0.95rem'
          }
        }}
      >
        <Tab label="Board Dashboard" />
        <Tab label="MoM Workspace & Review" disabled={!activeMeeting} />
      </Tabs>

      {/* Tab 0: Main landing dashboard containing features in drawing */}
      {activeTab === 0 && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {/* Two Big Premium Cards from hand-drawn mockup */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 1. Upload Audio Card */}
            <Card 
              onClick={() => { setUploadFormOpen(true); setSelectedFile(null); setUploadTitle(''); setUploadAgenda(''); }}
              sx={{ 
                borderRadius: '16px', 
                border: '1.5px dashed rgba(216, 162, 94, 0.4)', 
                bgcolor: 'background.paper',
                cursor: 'pointer',
                transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
                '&:hover': {
                  transform: 'translateY(-6px)',
                  boxShadow: '0 12px 30px rgba(43, 33, 24, 0.08)',
                  borderColor: '#8C4A2F',
                  bgcolor: 'rgba(216, 162, 94, 0.04)'
                }
              }}
            >
              <CardContent sx={{ p: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                <Box sx={{ p: 2, borderRadius: '50%', bgcolor: 'rgba(216, 162, 94, 0.1)', color: '#8C4A2F', mb: 2.5 }}>
                  <UploadCloud className="w-8 h-8" />
                </Box>
                <Typography variant="h5" sx={{ fontWeight: 800, mb: 1, fontFamily: "'Cormorant Garamond', Georgia, serif" }}>
                  Upload Audio
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', maxWidth: 280 }}>
                  Upload a voice memo or meeting audio file (mp3, wav) to automatically transcribe and extract AI summaries.
                </Typography>
              </CardContent>
            </Card>

            {/* 2. Keynotes Workflow Card */}
            <Card 
              onClick={() => { setKeynotesOpen(true); resetKeynotesState(); }}
              sx={{ 
                borderRadius: '16px', 
                border: '1.5px dashed rgba(216, 162, 94, 0.4)', 
                bgcolor: 'background.paper',
                cursor: 'pointer',
                transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
                '&:hover': {
                  transform: 'translateY(-6px)',
                  boxShadow: '0 12px 30px rgba(43, 33, 24, 0.08)',
                  borderColor: '#8C4A2F',
                  bgcolor: 'rgba(216, 162, 94, 0.04)'
                }
              }}
            >
              <CardContent sx={{ p: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                <Box sx={{ p: 2, borderRadius: '50%', bgcolor: 'rgba(216, 162, 94, 0.1)', color: '#8C4A2F', mb: 2.5 }}>
                  <FileText className="w-8 h-8" />
                </Box>
                <Typography variant="h5" sx={{ fontWeight: 800, mb: 1, fontFamily: "'Cormorant Garamond', Georgia, serif" }}>
                  Keynotes Workflow
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', maxWidth: 280 }}>
                  Write down key points, assign speaker tags, choose your document template, and auto-generate minutes.
                </Typography>
              </CardContent>
            </Card>
          </div>

          {/* Scheduled / Board session lists */}
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
              <Calendar className="w-5 h-5 text-amber-600" /> Active & Scheduled Board Meetings
            </Typography>
            <Paper variant="outlined" sx={{ borderRadius: '12px', overflow: 'hidden' }}>
              <List sx={{ p: 0 }}>
                {meetings.map((m) => (
                  <React.Fragment key={m.id}>
                    <ListItem
                      sx={{
                        py: 2.5,
                        px: 3,
                        display: 'flex',
                        flexDirection: { xs: 'column', md: 'row' },
                        alignItems: { xs: 'flex-start', md: 'center' },
                        justifyContent: 'space-between',
                        gap: 2,
                        '&:hover': {
                          bgcolor: 'rgba(216, 162, 94, 0.05)'
                        }
                      }}
                    >
                      <Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>{m.title}</Typography>
                          <Chip
                            size="small"
                            label={m.status}
                            color={m.status === 'Completed' ? 'success' : m.status === 'Live' ? 'error' : 'primary'}
                            variant={m.status === 'Live' ? 'filled' : 'outlined'}
                            sx={{ fontSize: '0.75rem', fontWeight: 600 }}
                          />
                        </Box>
                        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.5 }}>
                          Date: <b>{m.date}</b> | Time: <b>{m.time}</b> | Venue: <b>{m.venue}</b> | Dept: <b>{m.department_name || 'Computer Science'}</b>
                        </Typography>
                        <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary', fontSize: '0.85rem' }}>
                          Important Points (Key Notes): {m.agenda}
                        </Typography>
                      </Box>

                      <Box sx={{ display: 'flex', gap: 1.5, alignSelf: { xs: 'stretch', md: 'auto' } }}>
                        {m.status !== 'Completed' && (
                          <Button
                            variant="contained"
                            color="error"
                            size="small"
                            startIcon={<Play className="w-4 h-4" />}
                            onClick={() => {
                              setActiveMeeting(m);
                              setRecordingStatus(m.status);
                              setLiveTranscripts([]);
                              setActiveTab(1);
                            }}
                            sx={{ borderRadius: '6px', fontWeight: 600 }}
                          >
                            Enter Recording Deck
                          </Button>
                        )}
                        <Button
                          variant="outlined"
                          size="small"
                          startIcon={<ChevronRight className="w-4 h-4" />}
                          onClick={() => enterReviewWorkspace(m)}
                          sx={{ borderRadius: '6px', fontWeight: 600 }}
                        >
                          Review MoM
                        </Button>
                        <Button
                          variant="outlined"
                          size="small"
                          color="error"
                          startIcon={<Trash2 className="w-4 h-4" />}
                          onClick={() => handleDeleteMeetingClick(m.id, m.title)}
                          sx={{ 
                            borderRadius: '6px', 
                            fontWeight: 600,
                            borderColor: 'rgba(211, 47, 47, 0.4)',
                            color: '#d32f2f',
                            '&:hover': {
                              borderColor: '#d32f2f',
                              bgcolor: 'rgba(211, 47, 47, 0.04)'
                            }
                          }}
                        >
                          Delete
                        </Button>
                      </Box>
                    </ListItem>
                    <Divider />
                  </React.Fragment>
                ))}
                {meetings.length === 0 && (
                  <Box sx={{ p: 6, textAlign: 'center', color: 'text.secondary' }}>
                    No sessions scheduled yet. Use "Schedule Meeting" or "Upload Audio" cards to get started.
                  </Box>
                )}
              </List>
            </Paper>
          </Box>
        </Box>
      )}

      {/* Tab 1: MoM Review Workspace (Aligned with hand-drawn sketch layout) */}
      {activeTab === 1 && activeMeeting && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: upload Audio, full transcript, select template */}
          <div className="lg:col-span-5 sx={{ display: 'flex', flexDirection: 'column' }}">
            {/* 1. Upload Audio Section */}
            <Card sx={{ borderRadius: '12px', mb: 3, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <CardContent>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, textTransform: 'uppercase', fontSize: '0.75rem', letterSpacing: 0.5, color: '#8C4A2F' }}>
                  Upload Audio
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 2, bgcolor: 'action.hover', borderRadius: '12px', border: '1.5px solid rgba(140, 74, 47, 0.2)' }}>
                  <FileAudio className="w-8 h-8 text-amber-600 shrink-0" />
                  <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                    <Typography variant="body2" noWrap sx={{ fontWeight: 600, color: 'text.primary' }}>
                      {activeMeeting.title || 'recording_session.mp3'}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                      {activeMeeting.date} • {activeMeeting.venue || 'Uploaded Workspace'}
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>

            {/* 2. Full Transcript Section */}
            <Card sx={{ borderRadius: '12px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', mb: 3, display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ display: 'flex', flexDirection: 'column', pb: 2.5 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 2, textTransform: 'uppercase', fontSize: '0.75rem', letterSpacing: 0.5, color: '#8C4A2F' }}>
                  Full Transcript
                </Typography>
                
                <Paper variant="outlined" sx={{ flexGrow: 1, maxHeight: 310, overflowY: 'auto', p: 2, borderRadius: '8px', mb: 2.5, bgcolor: 'background.default' }}>
                  {liveTranscripts.length === 0 ? (
                    <Typography variant="body2" sx={{ color: 'text.secondary', fontStyle: 'italic', textAlign: 'center', py: 4 }}>
                      No dialogue found in this recording session.
                    </Typography>
                  ) : (
                    liveTranscripts.map((t, idx) => (
                      <Box key={t.id || idx} sx={{ mb: 2 }}>
                        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
                          <b>{t.speaker_name}</b> — {t.timestamp || t.relative_time}
                        </Typography>
                        <TextField
                          fullWidth
                          multiline
                          size="small"
                          value={t.text}
                          onChange={async (e) => {
                            const updatedText = e.target.value;
                            const newTransList = [...liveTranscripts];
                            newTransList[idx].text = updatedText;
                            setLiveTranscripts(newTransList);
                            
                            try {
                              await api.mom.updateTranscriptLine(activeMeeting.id, t.id, { text: updatedText });
                            } catch (err) {
                              console.error('Error saving line:', err);
                            }
                          }}
                          sx={{ bgcolor: 'action.hover' }}
                        />
                      </Box>
                    ))
                  )}
                </Paper>

                {/* 3. select template Section */}
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase', fontSize: '0.65rem', letterSpacing: 0.5, color: 'text.secondary' }}>
                    select template
                  </Typography>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    value={selectedTemplateId}
                    onChange={(e) => handleTemplateChange(e.target.value)}
                    slotProps={{ select: { native: true } }}
                    sx={{ bgcolor: 'background.default' }}
                  >
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </TextField>
                </Box>
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Minutes Card with edit & download as */}
          <div className="lg:col-span-7">
            <Card sx={{ borderRadius: '12px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 800, fontFamily: "'Cormorant Garamond', Georgia, serif", fontSize: '1.65rem', color: '#7A1F1F' }}>
                    Minutes
                  </Typography>
                  <Button
                    variant="contained"
                    color="secondary"
                    disabled={loading}
                    startIcon={loading ? <CircularProgress size={15} sx={{ color: '#FFF5CB' }} /> : <Wand2 className="w-4 h-4" />}
                    onClick={handleGenerateMoM}
                    sx={{ borderRadius: '8px' }}
                  >
                    {loading ? 'Generating...' : 'AI Generate Minutes'}
                  </Button>
                </Box>

                {/* Developer Diagnostics Panel */}
                {import.meta.env.DEV && (
                  <Box sx={{
                    background: 'rgba(30, 41, 59, 0.95)',
                    border: '1.5px solid #3b82f6',
                    borderRadius: '12px',
                    padding: '16px',
                    marginBottom: '16px',
                    color: '#f8fafc',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)'
                  }}>
                    <Typography variant="subtitle2" sx={{ margin: '0 0 12px 0', color: '#60a5fa', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      🔧 Developer Diagnostics (Dev Mode)
                    </Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '0.8rem' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input type="checkbox" checked={stages.audioUploaded} readOnly />
                        <span style={{ color: stages.audioUploaded ? '#4ade80' : '#94a3b8' }}>Audio uploaded</span>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input type="checkbox" checked={stages.transcriptGenerated} readOnly />
                        <span style={{ color: stages.transcriptGenerated ? '#4ade80' : '#94a3b8' }}>Transcript generated</span>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input type="checkbox" checked={stages.speakersIdentified} readOnly />
                        <span style={{ color: stages.speakersIdentified ? '#4ade80' : '#94a3b8' }}>Speakers identified</span>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input type="checkbox" checked={stages.templateLoaded} readOnly />
                        <span style={{ color: stages.templateLoaded ? '#4ade80' : '#94a3b8' }}>Template loaded</span>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input type="checkbox" checked={stages.aiRequestSent} readOnly />
                        <span style={{ color: stages.aiRequestSent ? '#4ade80' : '#94a3b8' }}>AI request sent</span>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input type="checkbox" checked={stages.aiResponseReceived} readOnly />
                        <span style={{ color: stages.aiResponseReceived ? '#4ade80' : '#94a3b8' }}>AI response received</span>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input type="checkbox" checked={stages.momGenerated} readOnly />
                        <span style={{ color: stages.momGenerated ? '#4ade80' : '#94a3b8' }}>MoM generated</span>
                      </Box>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input type="checkbox" checked={stages.previewUpdated} readOnly />
                        <span style={{ color: stages.previewUpdated ? '#4ade80' : '#94a3b8' }}>Preview updated</span>
                      </Box>
                    </Box>
                  </Box>
                )}

                {/* Visible Trace Logs */}
                {generationLogs.length > 0 && (
                  <Box sx={{ bgcolor: 'rgba(216, 162, 94, 0.05)', border: '1px solid rgba(216, 162, 94, 0.3)', borderRadius: '8px', p: 2, mb: 3, fontFamily: 'monospace', fontSize: '0.8rem', color: '#D8A25E' }}>
                    <Typography variant="caption" sx={{ fontWeight: 'bold', display: 'block', mb: 1, color: '#FFF5CB' }}>🔧 PIPELINE TRACE LOGS:</Typography>
                    {generationLogs.map((log, index) => (
                      <div key={index}>• {log}</div>
                    ))}
                  </Box>
                )}

                {/* Visible Error Alert */}
                {momError && (
                  <Alert severity="error" sx={{ mb: 3, borderRadius: '8px' }}>
                    {momError}
                  </Alert>
                )}

                {!mom ? (
                  <Alert severity="warning" sx={{ mb: 3 }}>
                    No MoM generated yet. Click "AI Generate Minutes" to parse the transcript and extract summary.
                  </Alert>
                ) : (
                  <Box>
                    <TextField
                      fullWidth
                      label="Executive Summary"
                      multiline
                      rows={4}
                      value={momSummary}
                      onChange={(e) => setMomSummary(e.target.value)}
                      sx={{ mb: 3 }}
                    />

                    {/* Decisions Resolved */}
                    <Box sx={{ mb: 3 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Decisions Resolved</Typography>
                      <List sx={{ p: 0, mb: 1.5 }}>
                        {momDecisions.map((dec, idx) => (
                           <ListItem key={idx} sx={{ py: 0.5, px: 1, bgcolor: 'action.hover', borderRadius: '4px', mb: 0.5 }}>
                            <ListItemText primary={<Typography sx={{ fontSize: '0.85rem' }}>{`✓ ${dec}`}</Typography>} />
                            <IconButton size="small" color="error" onClick={() => handleRemoveDecision(idx)}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </IconButton>
                          </ListItem>
                        ))}
                      </List>
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        <TextField
                          fullWidth
                          size="small"
                          placeholder="Add new decision..."
                          value={newDecision}
                          onChange={(e) => setNewDecision(e.target.value)}
                        />
                        <Button variant="outlined" onClick={handleAddDecision}>Add</Button>
                      </Box>
                    </Box>

                    {/* Action Items */}
                    <Box sx={{ mb: 3 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Action Items Tracker</Typography>
                      <List sx={{ p: 0, mb: 1.5 }}>
                        {momActions.map((act, idx) => (
                           <ListItem key={idx} sx={{ py: 0.5, px: 1, bgcolor: 'action.hover', borderRadius: '4px', mb: 0.5 }}>
                            <ListItemText
                              primary={<Typography sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{act.task}</Typography>}
                              secondary={<Typography sx={{ fontSize: '0.75rem' }} color="text.secondary">{`Assigned: ${act.responsible_person} | Deadline: ${act.deadline} | Status: ${act.status}`}</Typography>}
                            />
                            <IconButton size="small" color="error" onClick={() => handleRemoveActionItem(idx)}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </IconButton>
                          </ListItem>
                        ))}
                      </List>
                      
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2 mb-2">
                        <div className="md:col-span-6">
                          <TextField
                            fullWidth
                            size="small"
                            placeholder="Task description"
                            value={actionTask}
                            onChange={(e) => setActionTask(e.target.value)}
                          />
                        </div>
                        <div className="md:col-span-3">
                          <TextField
                            fullWidth
                            size="small"
                            placeholder="Responsible Person"
                            value={actionResp}
                            onChange={(e) => setActionResp(e.target.value)}
                          />
                        </div>
                        <div className="md:col-span-3">
                          <TextField
                            fullWidth
                            size="small"
                            placeholder="Deadline"
                            value={actionDeadline}
                            onChange={(e) => setActionDeadline(e.target.value)}
                          />
                        </div>
                      </div>
                      <Button variant="outlined" onClick={handleAddActionItem}>Add Action Item</Button>
                    </Box>

                    {/* Signature block */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4 mt-2">
                      <div>
                        <TextField
                          fullWidth
                          label="Faculty Sign-off"
                          value={facSign}
                          onChange={(e) => setFacSign(e.target.value)}
                          placeholder="Prof. Rahul (Signed via App)"
                          helperText="Faculty signature confirmation"
                        />
                      </div>
                      <div>
                        <TextField
                          fullWidth
                          label="HOD Approval Signature"
                          value={hodSign}
                          onChange={(e) => setHodSign(e.target.value)}
                          placeholder="Dr. Joyce (Signed)"
                          helperText="Organizer/HOD confirmation sign-off"
                        />
                      </div>
                    </div>

                    {/* Action buttons (edit & download as dropdown) */}
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, borderTop: '1px solid', borderColor: 'divider', pt: 2.5 }}>
                      <Box sx={{ display: 'flex', gap: 1.5 }}>
                        <Button
                          variant="contained"
                          startIcon={<CheckCircle className="w-4 h-4" />}
                          onClick={() => handleUpdateMoM('Pending HOD Approval')}
                          sx={{ bgcolor: '#7A1F1F', '&:hover': { bgcolor: '#8C4A2F' } }}
                        >
                          Publish & Submit
                        </Button>
                        <Button
                          variant="outlined"
                          onClick={() => handleUpdateMoM('Draft')}
                          sx={{ borderColor: '#8C4A2F', color: '#8C4A2F', '&:hover': { borderColor: '#7A1F1F', bgcolor: 'rgba(140, 74, 47, 0.05)' } }}
                        >
                          edit
                        </Button>
                      </Box>

                      <TextField
                        select
                        size="small"
                        value=""
                        onChange={(e) => {
                          const val = e.target.value;
                          const token = localStorage.getItem('zoom_mom_token') || '';
                          if (val === 'pdf') {
                            window.location.href = `http://localhost:5001/api/export/${activeMeeting.id}/pdf?token=${token}`;
                          } else if (val === 'word') {
                            window.location.href = `http://localhost:5001/api/export/${activeMeeting.id}/docx?token=${token}`;
                          }
                        }}
                        slotProps={{ 
                          select: { native: true }
                        }}
                        sx={{ 
                          minWidth: 160,
                          '& .MuiOutlinedInput-root': {
                            borderRadius: '8px'
                          }
                        }}
                      >
                        <option value="" disabled>download as...</option>
                        <option value="pdf">PDF Document</option>
                        <option value="word">Word Document (Docx)</option>
                      </TextField>
                    </Box>
                  </Box>
                )}

                {/* Comments box */}
                <Box sx={{ mt: 4, pt: 3, borderTop: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <MessageSquare className="w-4 h-4" /> Discussion Feedback & Review Comments
                  </Typography>
                  
                  <List sx={{ p: 0, mb: 2.5 }}>
                    {comments.map((comm) => (
                      <ListItem key={comm.id} sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: '8px', mb: 1, display: 'block' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="subtitle2" sx={{ fontSize: '0.8rem', fontWeight: 600 }}>
                            {comm.user_name} ({comm.user_role})
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {new Date(comm.created_at).toLocaleString()}
                          </Typography>
                        </Box>
                        <Typography variant="body2" sx={{ fontSize: '0.85rem' }}>{comm.comment}</Typography>
                      </ListItem>
                    ))}
                  </List>

                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <TextField
                      fullWidth
                      size="small"
                      placeholder="Type feedback, suggestions, or comments..."
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                    />
                    <Button variant="contained" onClick={handleAddComment}>Comment</Button>
                  </Box>
                </Box>

              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* dialogs & Form components */}

      {/* 2. Upload Audio Workspace — Full MoM Generator */}
      {/* 1. Upload File Dialog (Form Details + Audio drag & drop) */}
      <Dialog
        open={uploadFormOpen}
        onClose={() => { if (!audioProcessing) setUploadFormOpen(false); }}
        maxWidth="sm"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: '16px', overflow: 'hidden' } } }}
      >
        <DialogTitle sx={{ bgcolor: '#7A1F1F', color: '#FFF5CB', fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700, px: 3, py: 2 }}>
          Upload Meeting Recording
        </DialogTitle>
        <DialogContent sx={{ p: 3, pt: 3 }}>
          {uploadError && (
            <Alert severity="error" sx={{ mb: 2.5 }} onClose={() => setUploadError(null)}>
              {uploadError}
            </Alert>
          )}

          {audioProcessing ? (
            <Box sx={{ py: 4, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
              <CircularProgress sx={{ color: '#7A1F1F' }} />
              <Typography variant="h6" sx={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700, color: '#7A1F1F' }}>
                Processing Recording Pipeline
              </Typography>
              <Box sx={{ width: '100%', px: 2 }}>
                <LinearProgress 
                  variant="determinate" 
                  value={uploadStep * 25} 
                  sx={{ 
                    height: 8, 
                    borderRadius: 4, 
                    bgcolor: 'rgba(122,31,31,0.1)', 
                    '& .MuiLinearProgress-bar': { bgcolor: '#7A1F1F' } 
                  }} 
                />
              </Box>
              <List sx={{ width: '100%', maxWidth: 360, bgcolor: 'background.paper', borderRadius: '8px', p: 1, border: '1px solid rgba(90,58,34,0.1)' }}>
                {[
                  { step: 1, label: 'Creating Meeting Room' },
                  { 
                    step: 2, 
                    label: uploadStep === 2 
                      ? `Uploading Recording File (${uploadProgressPercent}%)` 
                      : 'Uploading Recording File (up to 500MB)' 
                  },
                  { step: 3, label: 'NVIDIA Parakeet Transcribing & Diarizing' },
                  { step: 4, label: 'Extracting MoM and Action Items' }
                ].map((s) => {
                  const isDone = uploadStep > s.step;
                  const isCurrent = uploadStep === s.step;
                  return (
                    <ListItem key={s.step} sx={{ py: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, width: '100%' }}>
                        {isDone ? (
                          <CheckCircle style={{ color: 'green', width: 20, height: 20 }} />
                        ) : isCurrent ? (
                          <CircularProgress size={16} sx={{ color: '#8C4A2F' }} />
                        ) : (
                          <Box sx={{ width: 20, height: 20, borderRadius: '50%', border: '2px solid rgba(0,0,0,0.15)' }} />
                        )}
                        <Typography sx={{ 
                           fontSize: '0.88rem', 
                           fontWeight: isCurrent ? 700 : 500, 
                           color: isCurrent ? '#7A1F1F' : isDone ? 'text.primary' : 'text.secondary' 
                        }}>
                          {s.label}
                        </Typography>
                      </Box>
                    </ListItem>
                  );
                })}
              </List>
            </Box>
          ) : (
            <Box component="form" onSubmit={handleUploadAudioSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, mt: 1 }}>
              <TextField
                label="Meeting Title"
                placeholder="e.g. Dept of Botany Faculty Meeting"
                fullWidth
                required
                value={uploadTitle}
                onChange={(e) => setUploadTitle(e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
              />

              <TextField
                label="Important Points / Key Notes (Optional)"
                placeholder="Enter specific points or key notes that must be present in the MoM..."
                fullWidth
                multiline
                rows={3}
                value={uploadAgenda}
                onChange={(e) => setUploadAgenda(e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
              />

              <TextField
                select
                label="MoM Layout Template"
                fullWidth
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
              >
                {templates.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </TextField>

              {/* Drag and Drop Container */}
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', display: 'block', mb: 1 }}>
                  AUDIO / VIDEO FILE RECORDING
                </Typography>
                
                {!selectedFile ? (
                  <Box
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) {
                        const check = validateFile(file);
                        if (check.valid) {
                          setSelectedFile(file);
                          setUploadError(null);
                        } else {
                          setUploadError(check.message);
                        }
                      }
                    }}
                    onClick={() => {
                      const input = document.createElement('input');
                      input.type = 'file';
                      input.accept = '.mp3,.wav,.m4a,.aac,.ogg';
                      input.onchange = (e) => {
                        const file = (e.target as HTMLInputElement).files?.[0];
                        if (file) {
                          const check = validateFile(file);
                          if (check.valid) {
                            setSelectedFile(file);
                            setUploadError(null);
                          } else {
                            setUploadError(check.message);
                          }
                        }
                      };
                      input.click();
                    }}
                    sx={{
                      border: '2px dashed rgba(216, 162, 94, 0.5)',
                      borderRadius: '12px',
                      p: 4,
                      textAlign: 'center',
                      cursor: 'pointer',
                      bgcolor: 'rgba(255, 253, 242, 0.5)',
                      transition: 'all 0.2s ease',
                      '&:hover': {
                        borderColor: '#7A1F1F',
                        bgcolor: 'rgba(122,31,31,0.02)',
                        transform: 'scale(1.01)'
                      }
                    }}
                  >
                    <UploadCloud style={{ width: 40, height: 40, color: '#8C4A2F', margin: '0 auto 12px' }} />
                    <Typography sx={{ fontWeight: 600, fontSize: '0.92rem', color: '#7A1F1F' }}>
                      Drag &amp; drop your recording here, or click to browse
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.5 }}>
                      Supports MP3, WAV, M4A, AAC, or OGG (Max 500MB)
                    </Typography>
                  </Box>
                ) : (
                  <Box sx={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: 2, 
                    p: 2, 
                    bgcolor: 'rgba(122,31,31,0.04)', 
                    borderRadius: '12px', 
                    border: '1.5px solid rgba(122,31,31,0.15)' 
                  }}>
                    <Box sx={{ p: 1, bgcolor: '#7A1F1F', borderRadius: '8px', display: 'flex' }}>
                      <FileAudio style={{ width: 22, height: 22, color: '#FFF5CB' }} />
                    </Box>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
                        {selectedFile.name}
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • {selectedFile.type || 'Audio File'}
                      </Typography>
                    </Box>
                    <Button 
                      variant="text" 
                      color="error" 
                      onClick={() => setSelectedFile(null)}
                      sx={{ minWidth: 'auto', fontWeight: 600 }}
                    >
                      Remove
                    </Button>
                  </Box>
                )}
              </Box>

              <DialogActions sx={{ px: 0, pb: 0, pt: 1 }}>
                <Button 
                  onClick={() => setUploadFormOpen(false)} 
                  color="inherit" 
                  sx={{ fontWeight: 600 }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={!selectedFile || !uploadTitle}
                  variant="contained"
                  sx={{ 
                    bgcolor: '#7A1F1F', 
                    color: '#FFF5CB', 
                    fontWeight: 700, 
                    borderRadius: '8px',
                    '&:hover': { bgcolor: '#8C4A2F' }
                  }}
                >
                  Upload &amp; Generate MoM
                </Button>
              </DialogActions>
            </Box>
          )}
        </DialogContent>
      </Dialog>

      {/* 2. Upload Audio Workspace — Full MoM Generator */}
      <Dialog
        open={uploadOpen}
        onClose={() => { setUploadOpen(false); setDummyMomGenerated(false); setMom(null); navigate('/organizer'); }}
        maxWidth="xl"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: '20px', overflow: 'hidden', height: '90vh' } } }}
      >
        <style>{`
          .mom-section-textarea {
            width: 100%;
            resize: none;
            overflow: hidden;
            min-height: 120px;
            height: auto;
            font-family: inherit;
            font-size: 0.83rem;
            padding: 10px 12px;
            border-radius: 8px;
            border: 1px solid rgba(0, 0, 0, 0.2);
            background-color: #fff;
            color: #334155;
            box-sizing: border-box;
            outline: none;
            transition: border-color 0.2s;
            line-height: 1.5;
            display: block;
          }
          .mom-section-textarea:focus {
            border-color: #7A1F1F;
          }
        `}</style>
        {/* Header */}
        <Box sx={{
          bgcolor: '#7A1F1F',
          color: '#FFF5CB',
          px: 4,
          py: 2.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <FileAudio style={{ width: 24, height: 24 }} />
            <Typography sx={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700, fontSize: '1.5rem' }}>
              Audio Upload &amp; MoM Generator
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Chip label={uploadFileName || 'board_session_may2026.mp3'} size="small" sx={{ bgcolor: 'rgba(255,245,203,0.15)', color: '#FFF5CB', fontWeight: 600 }} />
            <Chip label="AI Processed ✓" size="small" sx={{ bgcolor: 'rgba(100,200,100,0.25)', color: '#b8ffb8', fontWeight: 600 }} />
          </Box>
        </Box>

        <DialogContent sx={{ p: 0, display: 'flex', overflow: 'hidden', flexGrow: 1 }}>
          <Box sx={{ display: 'flex', width: '100%', height: '100%', overflow: 'hidden' }}>

            {/* ═══════════════ LEFT COLUMN ═══════════════ */}
            <Box sx={{
              width: '42%',
              flexShrink: 0,
              borderRight: '1px solid rgba(90,58,34,0.15)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}>

              {/* 1. Uploaded Audio Player */}
              <Box sx={{ p: 3, borderBottom: '1px solid rgba(90,58,34,0.1)', flexShrink: 0 }}>
                <Typography sx={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#7A1F1F', mb: 1.5 }}>
                  📁 Uploaded Audio
                </Typography>

                {/* File card */}
                <Box sx={{
                  p: 2,
                  bgcolor: 'rgba(122,31,31,0.04)',
                  borderRadius: '12px',
                  border: '1px solid rgba(122,31,31,0.15)',
                  mb: 2
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                    <Box sx={{ p: 1, bgcolor: '#7A1F1F', borderRadius: '8px' }}>
                      <FileAudio style={{ width: 18, height: 18, color: '#FFF5CB' }} />
                    </Box>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography noWrap sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                        {uploadFileName || 'board_session_may2026.mp3'}
                      </Typography>
                      <Typography sx={{ fontSize: '0.72rem', color: 'text.secondary' }}>
                        Processing complete • MP3/WAV file
                      </Typography>
                    </Box>
                  </Box>

                  {/* Waveform bar */}
                  <Box sx={{
                    height: 52,
                    bgcolor: '#1a0a0a',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '2px',
                    px: 2,
                    overflow: 'hidden',
                    mb: 1.5
                  }}>
                    {Array.from({ length: 70 }).map((_, i) => (
                      <Box key={i} sx={{
                        width: 3,
                        flexShrink: 0,
                        borderRadius: 1,
                        height: `${Math.abs(Math.sin(i * 0.35 + 1) * 22 + Math.cos(i * 0.7) * 10 + 14)}px`,
                        bgcolor: i < 28 ? '#D8A25E' : 'rgba(216,162,94,0.2)'
                      }} />
                    ))}
                  </Box>

                  {/* Playback controls */}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <IconButton
                      size="small"
                      onClick={() => setAudioIsPlaying(!audioIsPlaying)}
                      sx={{ bgcolor: '#7A1F1F', color: '#FFF5CB', width: 32, height: 32, '&:hover': { bgcolor: '#8C4A2F' } }}
                    >
                      {audioIsPlaying ? <Square style={{ width: 14, height: 14 }} /> : <Play style={{ width: 14, height: 14 }} />}
                    </IconButton>
                    <Box sx={{ flexGrow: 1, height: 4, bgcolor: 'rgba(90,58,34,0.15)', borderRadius: 2, overflow: 'hidden' }}>
                      <Box sx={{ width: '38%', height: '100%', bgcolor: '#8C4A2F', borderRadius: 2 }} />
                    </Box>
                    <Typography sx={{ fontSize: '0.72rem', color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                      Playback Active
                    </Typography>
                  </Box>
                </Box>

                {/* Speaker tags — derived from actual transcript, no hardcoded names */}
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  {(() => {
                    const colors = ['#7A1F1F', '#5A3A22', '#8C4A2F', '#3B4A6B', '#2D6A4F'];
                    const uniqueSpeakers = [...new Set(
                      liveTranscripts
                        .map((t: any) => t.speaker_name)
                        .filter((n: string) => n && n !== 'Participant' && n !== 'Speaker')
                    )];
                    return uniqueSpeakers.map((name: string, i: number) => (
                      <Chip
                        key={name}
                        label={name}
                        size="small"
                        sx={{ bgcolor: colors[i % colors.length], color: '#FFF5CB', fontWeight: 600, fontSize: '0.72rem' }}
                      />
                    ));
                  })()}
                  <Chip label="Speakers identified" size="small" variant="outlined" sx={{ fontSize: '0.7rem' }} />
                </Box>

              </Box>

              {/* 2. Full Transcript */}
              <Box sx={{ p: 3, flexGrow: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <Typography sx={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#7A1F1F', mb: 1.5 }}>
                  📝 Full Transcript
                </Typography>
                <Paper variant="outlined" sx={{
                  flexGrow: 1,
                  overflowY: 'auto',
                  p: 2,
                  borderRadius: '10px',
                  bgcolor: 'rgba(255,253,242,0.6)',
                  borderColor: 'rgba(90,58,34,0.12)'
                }}>
                  {liveTranscripts.length === 0 ? (
                    <Typography sx={{ color: 'text.secondary', fontStyle: 'italic', textAlign: 'center', py: 4 }}>
                      No dialogue turns extracted.
                    </Typography>
                  ) : (
                    liveTranscripts.map((line, i) => {
                      const color = line.speaker_name?.includes('HOD') || line.speaker_name?.includes('Joyce') ? '#7A1F1F' : 
                                    line.speaker_name?.includes('Rahul') ? '#5A3A22' : '#8C4A2F';
                      return (
                        <Box key={line.id || i} sx={{ mb: 2.5 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                            <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color, flexShrink: 0 }} />
                            <Typography sx={{ fontWeight: 700, fontSize: '0.8rem', color: color }}>{line.speaker_name}</Typography>
                            <Typography sx={{ fontSize: '0.72rem', color: 'text.secondary', ml: 'auto' }}>{line.timestamp || line.relative_time}</Typography>
                          </Box>
                          <TextField
                            fullWidth
                            multiline
                            size="small"
                            value={line.text}
                            onChange={async (e) => {
                              const updatedText = e.target.value;
                              const newTransList = [...liveTranscripts];
                              newTransList[i].text = updatedText;
                              setLiveTranscripts(newTransList);
                              
                              if (activeMeeting) {
                                try {
                                  await api.mom.updateTranscriptLine(activeMeeting.id, line.id, { text: updatedText });
                                } catch (err) {
                                  console.error('Error saving line:', err);
                                }
                              }
                            }}
                            sx={{
                              '& .MuiOutlinedInput-root': {
                                borderRadius: '8px',
                                fontSize: '0.82rem',
                                bgcolor: 'background.paper',
                                borderLeft: `2.5px solid ${color}`
                              }
                            }}
                          />
                        </Box>
                      );
                    })
                  )}
                </Paper>
              </Box>
            </Box>

            {/* ═══════════════ RIGHT COLUMN ═══════════════ */}
            <Box sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

              {/* 3. Template Selector + Generate button */}
              <Box sx={{
                px: 3, py: 2.5,
                borderBottom: '1px solid rgba(90,58,34,0.1)',
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                flexShrink: 0,
                bgcolor: 'rgba(122,31,31,0.02)'
              }}>
                <Box sx={{ flexGrow: 1 }}>
                  <Typography sx={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#7A1F1F', mb: 1 }}>
                    🗂️ Select Template
                  </Typography>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    value={selectedTemplateId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedTemplateId(val);
                      applyTemplate(val, templates, mom);
                    }}
                    sx={{ bgcolor: 'background.paper', borderRadius: '8px' }}
                    slotProps={{ select: { native: true } }}
                  >
                    {templates.map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </TextField>
                </Box>
                <Button
                  variant="contained"
                  disabled={!activeMeeting}
                  startIcon={audioProcessing ? <CircularProgress size={15} sx={{ color: '#FFF5CB' }} /> : <Wand2 style={{ width: 16, height: 16 }} />}
                  onClick={async () => {
                    if (!activeMeeting) return;
                    setAudioProcessing(true);
                    setMomError(null);
                    const logs = ['AI generation started'];
                    setGenerationLogs([...logs]);
                    setStages(prev => ({
                      ...prev,
                      templateLoaded: true,
                      aiRequestSent: true,
                      aiResponseReceived: false,
                      momGenerated: false,
                      previewUpdated: false,
                    }));
                    try {
                      logs.push('AI request sent');
                      setGenerationLogs([...logs]);

                      // Update template selection in db
                      try {
                        await api.meetings.update(activeMeeting.id, { template_id: selectedTemplateId as any });
                      } catch (err: any) {
                        throw new Error('Template selection failed: ' + err.message);
                      }

                      const isMock = activeMeeting.title.toLowerCase().includes('mock') || activeMeeting.agenda.toLowerCase().includes('mock');
                      let generated: any;
                      try {
                        if (isMock) {
                          generated = {
                            meeting_id: activeMeeting.id,
                            summary: 'TEST MINUTES GENERATED SUCCESSFULLY',
                            agenda_discussion: [
                              {
                                agenda: 'Mock Agenda Discussion',
                                discussion: 'TEST MINUTES GENERATED SUCCESSFULLY'
                              }
                            ],
                            decisions: [
                              'TEST MINUTES GENERATED SUCCESSFULLY'
                            ],
                            action_items: [
                              {
                                id: 'item_mock_1',
                                task: 'TEST MINUTES GENERATED SUCCESSFULLY',
                                responsible_person: 'Mock Speaker',
                                deadline: 'Immediate',
                                status: 'Pending'
                              }
                            ],
                            sections: selectedTemplateId === 'executive' ? [
                              { id: 'summary', label: 'Executive Summary', romeral: 'EXECUTIVE SUMMARY', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'resolutions', label: 'Key Resolutions', romeral: 'KEY RESOLUTIONS', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true }
                            ] : selectedTemplateId === 'academic' ? [
                              { id: 'members', label: 'Members Present', romeral: 'MEMBERS PRESENT', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'prayer', label: 'Prayer', romeral: 'I PRAYER', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'welcome', label: 'Welcome', romeral: 'II WELCOME AND GREETINGS', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'business', label: 'Curriculum Revision', romeral: 'III CURRICULUM REVISION', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'agenda', label: 'Accreditation', romeral: 'IV ACCREDITATION STATUS', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'signatures', label: 'Signatures', romeral: 'SIGNATURE', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true }
                            ] : [
                              { id: 'members', label: 'Members Present', romeral: 'MEMBERS PRESENT', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'prayer', label: 'Prayer', romeral: 'I PRAYER', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'welcome', label: 'Welcome and Greetings', romeral: 'II WELCOME AND GREETINGS', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'leave', label: 'Leave of Absence', romeral: 'III LEAVE OF ABSENCE', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'business', label: 'Business Arising from Minutes', romeral: 'IV BUSINESS ARISING FROM THE MINUTES', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'agenda', label: 'Agenda Discussion', romeral: 'V AGENDA', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'other', label: 'Any Other Points', romeral: 'ANY OTHER POINTS', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true },
                              { id: 'signatures', label: 'Signatures Block', romeral: 'SIGNATURE', content: 'TEST MINUTES GENERATED SUCCESSFULLY', visible: true }
                            ],
                            status: 'Draft',
                            template_id: selectedTemplateId
                          };
                          await new Promise(r => setTimeout(r, 1000));
                        } else {
                          generated = await api.mom.generate(activeMeeting.id, selectedTemplateId);
                        }
                      } catch (err: any) {
                        throw new Error('AI MoM generation failed: ' + err.message);
                      }

                      logs.push('AI response received');
                      logs.push('Minutes parsed successfully');
                      setGenerationLogs([...logs]);
                      setStages(prev => ({
                        ...prev,
                        aiResponseReceived: true,
                        momGenerated: true,
                      }));

                      try {
                        setMom(generated);
                        setMomSummary(generated.summary);
                        setMomDecisions(generated.decisions);
                        setMomActions(generated.action_items);
                        setDummyMomGenerated(true);
                        applyTemplate(selectedTemplateId, templates, generated);
                      } catch (err: any) {
                        throw new Error('Preview rendering failed: ' + err.message);
                      }

                      logs.push('Preview updated');
                      setGenerationLogs([...logs]);
                      setStages(prev => ({
                        ...prev,
                        previewUpdated: true,
                      }));
                    } catch (err: any) {
                      console.error('[AI Trace] Generation UI error:', err);
                      setMomError(err.message || 'Error generating MoM using AI.');
                    } finally {
                      setAudioProcessing(false);
                    }
                  }}
                  sx={{
                    bgcolor: '#7A1F1F',
                    color: '#FFF5CB',
                    borderRadius: '10px',
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    alignSelf: 'flex-end',
                    '&:hover': { bgcolor: '#8C4A2F' }
                  }}
                >
                  {audioProcessing ? 'Generating...' : 'AI Generate MoM'}
                </Button>
              </Box>

              {/* 4. Generated Minutes of Meeting */}
              <Box sx={{ flexGrow: 1, overflowY: 'auto', p: 3 }}>


                {/* Visible Error Alert */}
                {momError && (
                  <Alert severity="error" sx={{ mb: 3, borderRadius: '8px' }}>
                    {momError}
                  </Alert>
                )}

                {audioProcessing && (
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 200, gap: 2 }}>
                    <CircularProgress sx={{ color: '#7A1F1F' }} />
                    <Typography sx={{ color: 'text.secondary', fontStyle: 'italic' }}>Processing AI Minutes of Meeting pipeline...</Typography>
                  </Box>
                )}

                {!audioProcessing && !dummyMomGenerated && !momError && (
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 200, gap: 2, opacity: 0.5 }}>
                    <Wand2 style={{ width: 40, height: 40, color: '#8C4A2F' }} />
                    <Typography sx={{ color: 'text.secondary', textAlign: 'center' }}>Click "AI Generate MoM" to create<br/>minutes from the transcript above</Typography>
                  </Box>
                )}

                {!audioProcessing && dummyMomGenerated && (
                  <Box id="mom-print-area" sx={{ display: 'flex', flexDirection: 'column', gap: 0 }}>

                    {/* ── Official Template Header ── */}
                    <Box sx={{ textAlign: 'center', pb: 2, mb: 2, borderBottom: '2px solid rgba(122,31,31,0.2)' }}>
                      <TextField
                        fullWidth
                        size="small"
                        value={momDepartment}
                        onChange={(e) => setMomDepartment(e.target.value)}
                        sx={{ mb: 0.5, '& .MuiOutlinedInput-root': { borderRadius: '6px' }, '& .MuiInputBase-input': { textAlign: 'center', fontWeight: 900, fontSize: '1rem', letterSpacing: 1, color: '#7A1F1F', textTransform: 'uppercase' } }}
                      />
                      <TextField
                        fullWidth
                        size="small"
                        value={momInstitution}
                        onChange={(e) => setMomInstitution(e.target.value)}
                        sx={{ mb: 0.5, '& .MuiOutlinedInput-root': { borderRadius: '6px' }, '& .MuiInputBase-input': { textAlign: 'center', fontWeight: 800, fontSize: '0.9rem', letterSpacing: 0.5 } }}
                      />
                      <TextField
                        fullWidth
                        size="small"
                        value={momAddress}
                        onChange={(e) => setMomAddress(e.target.value)}
                        sx={{ '& .MuiOutlinedInput-root': { borderRadius: '6px' }, '& .MuiInputBase-input': { textAlign: 'center', fontSize: '0.8rem', color: 'text.secondary' } }}
                      />
                    </Box>

                    {/* ── Meeting Title ── */}
                    <Box sx={{ textAlign: 'center', mb: 2 }}>
                      <TextField
                        fullWidth multiline size="small"
                        value={momTitle}
                        onChange={(e) => setMomTitle(e.target.value)}
                        sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px', bgcolor: 'rgba(122,31,31,0.03)' }, '& .MuiInputBase-input': { textAlign: 'center', fontWeight: 800, fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: 0.5 } }}
                      />
                    </Box>

                    {/* ── Dynamic Template Sections ── */}
                    {editableSections.filter(s => s.visible).map((s) => {
                      const isCollapsed = !!collapsedSections[s.id];
                      return (
                        <Box key={s.id} sx={{ mb: 2.5 }}>
                          <Typography
                            onClick={() => setCollapsedSections(prev => ({ ...prev, [s.id]: !prev[s.id] }))}
                            sx={{
                              fontWeight: 800,
                              fontSize: '0.78rem',
                              textTransform: 'uppercase',
                              letterSpacing: 0.8,
                              color: s.id === 'members' || s.id === 'signatures' ? '#7A1F1F' : '#5A3A22',
                              mb: 1,
                              borderBottom: s.id === 'members' || s.id === 'signatures' ? '1px solid rgba(122,31,31,0.15)' : 'none',
                              pb: 0.5,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              userSelect: 'none'
                            }}
                          >
                            <span>{isCollapsed ? '▶' : '▼'}</span>
                            <span>{s.romeral || s.label}</span>
                            {isCollapsed && (
                              <span style={{ marginLeft: '4px', textTransform: 'lowercase', color: '#64748b', fontWeight: 500 }}>
                                ({calculateItemCount(s.content)} {calculateItemCount(s.content) === 1 ? 'item' : 'items'})
                              </span>
                            )}
                          </Typography>
                          {!isCollapsed && (
                            <textarea
                              value={s.content}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditableSections(prev => prev.map(item => item.id === s.id ? { ...item, content: val } : item));
                              }}
                              onInput={(e) => handleAutoResize(e.target as HTMLTextAreaElement)}
                              ref={(el) => {
                                if (el) handleAutoResize(el);
                              }}
                              className="mom-section-textarea"
                              placeholder={`Enter ${s.label}...`}
                            />
                          )}
                        </Box>
                      );
                    })}

                  </Box>
                )}
              </Box>

              {/* Footer actions */}
              <Box sx={{
                px: 3, py: 2,
                borderTop: '1px solid rgba(90,58,34,0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
                bgcolor: 'rgba(255,253,242,0.6)'
              }}>
                <Button onClick={() => { setUploadOpen(false); setDummyMomGenerated(false); setMom(null); navigate('/organizer'); }} color="inherit" sx={{ fontWeight: 600 }}>
                  Close
                </Button>

                <Box sx={{ display: 'flex', gap: 1.5 }}>
                  <Button
                    variant="outlined"
                    startIcon={<CheckCircle style={{ width: 16, height: 16 }} />}
                    disabled={!dummyMomGenerated}
                    sx={{ borderColor: '#8C4A2F', color: '#8C4A2F', borderRadius: '8px', fontWeight: 600 }}
                    onClick={() => handleSaveUploadedMoM('Draft')}
                  >
                    Save Draft
                  </Button>

                  {/* ── REAL PDF DOWNLOAD ── */}
                  <Button
                    variant="contained"
                    disabled={!dummyMomGenerated}
                    startIcon={<CheckCircle style={{ width: 16, height: 16 }} />}
                    onClick={downloadMoMAsPDF}
                    sx={{ bgcolor: '#5A3A22', color: '#FFF5CB', borderRadius: '8px', fontWeight: 700, '&:hover': { bgcolor: '#7A1F1F' } }}
                  >
                    ⬇ Download PDF
                  </Button>

                  <Button
                    variant="contained"
                    startIcon={<CheckCircle style={{ width: 16, height: 16 }} />}
                    disabled={!dummyMomGenerated}
                    onClick={() => handleSaveUploadedMoM('Pending HOD Approval')}
                    sx={{ bgcolor: '#7A1F1F', color: '#FFF5CB', borderRadius: '8px', fontWeight: 700, '&:hover': { bgcolor: '#8C4A2F' } }}
                  >
                    Publish &amp; Save
                  </Button>
                </Box>
              </Box>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>
      {/* 1. Schedule Dialog */}
      <Dialog open={schedOpen} onClose={() => setSchedOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700 }}>Schedule Board Session</DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          <TextField
            fullWidth
            label="Meeting Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            sx={{ mb: 2, mt: 1 }}
          />
          <TextField
            fullWidth
            label="Important Points / Key Notes"
            multiline
            rows={3}
            value={agenda}
            onChange={(e) => setAgenda(e.target.value)}
            sx={{ mb: 2 }}
          />
          
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <TextField
                fullWidth
                label="Date"
                type="date"
                slotProps={{ inputLabel: { shrink: true } }}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div>
              <TextField
                fullWidth
                label="Time"
                placeholder="10:30 AM"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
          </div>

          <TextField
            fullWidth
            label="Venue"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            sx={{ mb: 2 }}
          />
          <TextField
            fullWidth
            select
            label="Department"
            value={deptId}
            onChange={(e) => setDeptId(e.target.value)}
            sx={{ mb: 2 }}
          >
            {depts.map((d) => (
              <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
            ))}
          </TextField>
          <TextField
            fullWidth
            select
            slotProps={{ select: { multiple: true } }}
            label="Invite Attendees"
            value={invitees}
            onChange={(e) => {
              const val = e.target.value;
              setInvitees(typeof val === 'string' ? val.split(',').map(Number) : (val as number[]));
            }}
            helperText="Select invited participants"
          >
            {users.map((u) => (
              <MenuItem key={u.id} value={u.id}>{u.name} ({u.role})</MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={() => setSchedOpen(false)} color="inherit">Cancel</Button>
          <Button onClick={handleSchedule} variant="contained">Schedule</Button>
        </DialogActions>
      </Dialog>

      {/* 3. Instant Live Start Dialog */}
      <Dialog open={liveStartOpen} onClose={() => setLiveStartOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700 }}>Start Live Meeting Node</DialogTitle>
        <form onSubmit={handleStartInstantLive}>
          <DialogContent sx={{ pt: 1 }}>
            <TextField
              fullWidth
              label="Meeting Title"
              placeholder="e.g. Live Board Electives Sync"
              value={instantTitle}
              onChange={(e) => setInstantTitle(e.target.value)}
              required
              sx={{ mb: 1, mt: 1 }}
            />
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 1 }}>
              This will create a new Live meeting, activate websocket streams, and enter the recording console immediately.
            </Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 3 }}>
            <Button onClick={() => setLiveStartOpen(false)} color="inherit">Cancel</Button>
            <Button type="submit" variant="contained" startIcon={<Play className="w-4 h-4" />}>
              Start Session
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* 4. Keynotes Dialog (Multi-Step Wizard) */}
      <Dialog 
        open={keynotesOpen} 
        onClose={() => { if (!keynotesGenerating) setKeynotesOpen(false); }} 
        maxWidth="md" 
        fullWidth
        sx={{
          '& .MuiPaper-root': {
            borderRadius: '16px',
            bgcolor: 'background.paper',
            backgroundImage: 'linear-gradient(rgba(216, 162, 94, 0.02), rgba(216, 162, 94, 0.02))',
            border: '1px solid rgba(216, 162, 94, 0.15)',
          }
        }}
      >
        <DialogTitle sx={{ 
          bgcolor: '#7A1F1F', 
          color: '#FFF5CB', 
          fontFamily: "'Cormorant Garamond', Georgia, serif", 
          fontWeight: 700, 
          px: 3, 
          py: 2.5,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <Typography variant="h6" sx={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700 }}>
            Keynotes Minutes Generator — Step {keynotesStep} of 4
          </Typography>
          <Typography variant="body2" sx={{ color: 'rgba(255,245,203,0.7)', fontWeight: 600 }}>
            {keynotesStep === 1 && "Meeting Information"}
            {keynotesStep === 2 && "Discussion Key Points"}
            {keynotesStep === 3 && "Document Template Selection"}
            {keynotesStep === 4 && "Final Review & Generation"}
          </Typography>
        </DialogTitle>

        <DialogContent sx={{ p: 4 }}>
          {keynotesError && (
            <Alert severity="error" sx={{ mb: 3, borderRadius: '8px' }}>
              {keynotesError}
            </Alert>
          )}

          {/* STEP 1: Meeting Information */}
          {keynotesStep === 1 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, pt: 1 }}>
              <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
                Enter the core details of the meeting below to set up your minutes metadata and construct the official participant list.
              </Typography>
              <TextField
                fullWidth
                label="Meeting Title"
                placeholder="e.g. Q3 Department Budget Review"
                value={keynotesTitle}
                onChange={(e) => setKeynotesTitle(e.target.value)}
                required
              />
              <Box sx={{ display: 'flex', gap: 2 }}>
                <TextField
                  fullWidth
                  label="Meeting Date"
                  type="date"
                  value={keynotesDate}
                  onChange={(e) => setKeynotesDate(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                  required
                />
                <TextField
                  fullWidth
                  label="Meeting Time"
                  type="time"
                  value={keynotesTime}
                  onChange={(e) => setKeynotesTime(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Box>
              <TextField
                fullWidth
                multiline
                rows={3}
                label="People Present (Attendees)"
                placeholder="John, Sarah, Mike, Dr. Joyce"
                helperText="Enter names separated by commas (e.g. John, Sarah, Mike). These will populate your speaker assignment list in the next step."
                value={keynotesAttendeesInput}
                onChange={(e) => setKeynotesAttendeesInput(e.target.value)}
                required
              />
            </Box>
          )}

          {/* STEP 2: Key Points */}
          {keynotesStep === 2 && (
            <Box sx={{ pt: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                Log Meeting Discussion points
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
                Assign statements to the attendees entered in Step 1. These assignments will be parsed to build the Discussion Summary, Decisions, and Action Items.
              </Typography>
              
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 3 }}>
                {keynotesPoints.map((kp, idx) => {
                  const attendeesList = keynotesAttendeesInput
                    .split(',')
                    .map(s => s.trim())
                    .filter(Boolean);

                  return (
                    <Box key={idx} sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                      <TextField
                        select
                        label="Speaker"
                        value={kp.speaker}
                        onChange={(e) => {
                          const updated = [...keynotesPoints];
                          updated[idx].speaker = e.target.value;
                          setKeynotesPoints(updated);
                        }}
                        sx={{ minWidth: 180 }}
                        required
                      >
                        <MenuItem value=""><em>Select attendee</em></MenuItem>
                        {attendeesList.map((name) => (
                          <MenuItem key={name} value={name}>{name}</MenuItem>
                        ))}
                        <MenuItem value="General Discussion">General Discussion</MenuItem>
                        <MenuItem value="Dr. Joyce (HOD)">Dr. Joyce (HOD)</MenuItem>
                      </TextField>

                      <TextField
                        fullWidth
                        label={`Key Point #${idx + 1}`}
                        placeholder="e.g. Budget approved for Q3 with a 10% buffer"
                        value={kp.text}
                        onChange={(e) => {
                          const updated = [...keynotesPoints];
                          updated[idx].text = e.target.value;
                          setKeynotesPoints(updated);
                        }}
                        required
                      />

                      <IconButton 
                        color="error" 
                        onClick={() => {
                          if (keynotesPoints.length > 1) {
                            setKeynotesPoints(keynotesPoints.filter((_, i) => i !== idx));
                          } else {
                            setKeynotesPoints([{ speaker: '', text: '' }]);
                          }
                        }}
                        sx={{ mt: 1 }}
                      >
                        <Trash2 className="w-5 h-5" />
                      </IconButton>
                    </Box>
                  );
                })}
              </Box>

              <Button
                variant="outlined"
                color="primary"
                onClick={() => setKeynotesPoints([...keynotesPoints, { speaker: '', text: '' }])}
                startIcon={<Plus className="w-4 h-4" />}
                sx={{ borderRadius: '8px', fontWeight: 700 }}
              >
                Add Another Point
              </Button>
            </Box>
          )}

          {/* STEP 3: Select Template */}
          {keynotesStep === 3 && (
            <Box sx={{ pt: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                Choose Document Style Template
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
                Select a template style to lay out your minutes, custom headers, and dynamic section blocks.
              </Typography>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { id: 'mcc-faculty-default', label: 'Project Meeting', desc: 'Standard team updates, milestones, and timeline changes.' },
                  { id: 'academic', label: 'Client Meeting', desc: 'Client requirements, feedback notes, and deliverables.' },
                  { id: 'senate', label: 'Board Meeting', desc: 'Formal corporate minutes, resolutions, and director voting.' },
                  { id: 'executive', label: 'Team Meeting', desc: 'Quick standup syncs, sprint planning, and weekly actions.' }
                ].map((tpl) => (
                  <Card 
                    key={tpl.id}
                    onClick={() => {
                      setKeynotesTemplate(tpl.id);
                      setKeynotesCustomTemplate('');
                    }}
                    sx={{
                      cursor: 'pointer',
                      borderRadius: '12px',
                      border: '2px solid',
                      borderColor: keynotesTemplate === tpl.id && !keynotesCustomTemplate ? '#8C4A2F' : 'rgba(216, 162, 94, 0.15)',
                      bgcolor: keynotesTemplate === tpl.id && !keynotesCustomTemplate ? 'rgba(216, 162, 94, 0.05)' : 'background.paper',
                      transition: 'all 0.2s ease',
                      '&:hover': {
                        borderColor: '#8C4A2F',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
                      }
                    }}
                  >
                    <CardContent sx={{ p: 2.5 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                          {tpl.label}
                        </Typography>
                        {keynotesTemplate === tpl.id && !keynotesCustomTemplate && (
                          <Chip size="small" label="Selected" sx={{ bgcolor: '#8C4A2F', color: 'white', fontWeight: 700, fontSize: '0.7rem' }} />
                        )}
                      </Box>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {tpl.desc}
                      </Typography>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Custom templates list if any exist */}
              <Box sx={{ mt: 3 }}>
                <TextField
                  select
                  fullWidth
                  label="Or Select a Saved Custom Template"
                  value={keynotesCustomTemplate}
                  onChange={(e) => {
                    setKeynotesCustomTemplate(e.target.value);
                    setKeynotesTemplate(e.target.value);
                  }}
                  helperText="Choose from templates created in the System Templates library."
                >
                  <MenuItem value=""><em>None selected</em></MenuItem>
                  {templates
                    .filter(t => !['mcc-faculty-default', 'academic', 'senate', 'executive'].includes(t.id))
                    .map(t => (
                      <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>
                    ))
                  }
                </TextField>
              </Box>
            </Box>
          )}

          {/* STEP 4: Final Review & Generation */}
          {keynotesStep === 4 && (
            <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Review and Run Summarizer
              </Typography>
              
              <Paper variant="outlined" sx={{ p: 3, borderRadius: '12px', bgcolor: 'rgba(216, 162, 94, 0.02)' }}>
                <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
                  <div className="text-gray-400">Meeting Title:</div>
                  <div className="font-semibold text-luxury-cream">{keynotesTitle}</div>
                  
                  <div className="text-gray-400">Date & Time:</div>
                  <div>{keynotesDate} at {keynotesTime}</div>
                  
                  <div className="text-gray-400">Attendees:</div>
                  <div className="text-amber-500 font-semibold">
                    {keynotesAttendeesInput.split(',').map(s => s.trim()).filter(Boolean).join(', ')}
                  </div>
                  
                  <div className="text-gray-400">Key Points Logged:</div>
                  <div>{keynotesPoints.filter(kp => kp.text.trim()).length} points</div>
                  
                  <div className="text-gray-400">Document Template:</div>
                  <div>
                    {templates.find(t => t.id === keynotesTemplate)?.name || 'Default Project Template'}
                  </div>
                </div>
              </Paper>

              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                Clicking <strong>Generate Minutes</strong> will analyze these logged keynotes using OpenAI GPT-4o-mini and create a fully editable Minutes of Meeting document.
              </Typography>

              {keynotesGenerating && (
                <Box sx={{ width: '100%', mt: 2 }}>
                  <LinearProgress sx={{ height: 6, borderRadius: '3px' }} />
                  <Typography variant="caption" sx={{ display: 'block', mt: 1, textAlign: 'center', color: 'primary.main', fontWeight: 600 }}>
                    Summarizing keynotes and formatting template... Please wait.
                  </Typography>
                </Box>
              )}
            </Box>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 4, pb: 4, pt: 1, justifyContent: 'space-between' }}>
          <Box>
            {keynotesStep > 1 && (
              <Button 
                onClick={() => setKeynotesStep(keynotesStep - 1)} 
                disabled={keynotesGenerating}
                variant="outlined"
              >
                Back
              </Button>
            )}
          </Box>
          
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button 
              onClick={() => setKeynotesOpen(false)} 
              disabled={keynotesGenerating}
              color="inherit"
            >
              Cancel
            </Button>
            
            {keynotesStep < 4 ? (
              <Button 
                onClick={() => {
                  // Validate current step fields
                  if (keynotesStep === 1) {
                    if (!keynotesTitle.trim()) {
                      setKeynotesError('Meeting Title is required.');
                      return;
                    }
                    if (!keynotesDate.trim()) {
                      setKeynotesError('Meeting Date is required.');
                      return;
                    }
                    if (!keynotesAttendeesInput.trim()) {
                      setKeynotesError('Attendees list is required.');
                      return;
                    }
                  }
                  if (keynotesStep === 2) {
                    const validPoints = keynotesPoints.filter(kp => kp.speaker && kp.text.trim());
                    if (validPoints.length === 0) {
                      setKeynotesError('Please log at least one key point with speaker assignment.');
                      return;
                    }
                  }
                  
                  setKeynotesError('');
                  setKeynotesStep(keynotesStep + 1);
                }} 
                variant="contained"
              >
                Next
              </Button>
            ) : (
              <Button 
                onClick={handleGenerateFromKeynotes} 
                disabled={keynotesGenerating}
                variant="contained"
                startIcon={keynotesGenerating ? <CircularProgress size={16} /> : <Wand2 className="w-4 h-4" />}
                sx={{
                  bgcolor: '#8C4A2F',
                  color: 'white',
                  '&:hover': { bgcolor: '#7A1F1F' }
                }}
              >
                Generate Minutes
              </Button>
            )}
          </Box>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
