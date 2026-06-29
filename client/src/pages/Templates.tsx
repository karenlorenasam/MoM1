import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Chip,
  IconButton,
  Tooltip,
  Divider,
  Paper,
  Alert
} from '@mui/material';
import { Plus, Edit2, Trash2, Layers, Eye, Download, Copy, CheckCircle } from 'lucide-react';

// ─── Type Definitions ────────────────────────────────────────────────────────

interface MomSection {
  id: string;
  label: string;
  romeral?: string;       // e.g. "I", "II", "V AGENDA"
  content: string;        // editable default content / placeholder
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

// ─── Default MCC Botany Template ─────────────────────────────────────────────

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

// ─── Storage helpers ──────────────────────────────────────────────────────────

const STORAGE_KEY = 'mom_templates_v2';

const loadTemplates = (): MomTemplate[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      let parsed: MomTemplate[] = JSON.parse(raw);
      // Filter out stale and default templates to update them with clean versions
      parsed = parsed.filter(t => t.id !== 'senate' && t.id !== 'mcc-faculty-default' && t.id !== 'academic' && t.id !== 'executive');
      
      parsed.unshift(DEFAULT_MCC_TEMPLATE);
      parsed.push(DEFAULT_ACADEMIC_TEMPLATE);
      parsed.push(DEFAULT_EXECUTIVE_TEMPLATE);
      return parsed;
    }
  } catch (_) {}
  return [DEFAULT_MCC_TEMPLATE, DEFAULT_ACADEMIC_TEMPLATE, DEFAULT_EXECUTIVE_TEMPLATE];
};

const saveTemplates = (templates: MomTemplate[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
};

// ─── PDF Print Utility ────────────────────────────────────────────────────────

const printTemplatePDF = (t: MomTemplate, meetingDate?: string, venue?: string) => {
  const dateStr = meetingDate || new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }).toUpperCase();
  const venueStr = venue || 'DEPARTMENT LIBRARY';
  const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }).toUpperCase();

  const sectionHTML = t.sections
    .filter(s => s.visible)
    .map(s => {
      if (s.id === 'signatures') {
        const sigs = s.content.split('\n').filter(Boolean).map(line =>
          `<div style="margin-bottom:36px; border-bottom:1px solid #999; padding-bottom:4px; width:60%;">${line}</div>`
        ).join('');
        return `<div style="margin-top:32px;">
          <div style="font-weight:bold; font-size:14px; margin-bottom:20px; letter-spacing:1px;">${s.romeral}</div>
          ${sigs}
        </div>`;
      }
      if (s.id === 'members') {
        const members = s.content.split('\n').filter(Boolean).map(m =>
          `<div style="margin-bottom:4px;">${m}</div>`
        ).join('');
        return `<div style="margin-top:20px;">
          <div style="font-weight:bold; font-size:13px; margin-bottom:10px; letter-spacing:1px; text-decoration:underline;">${s.romeral}</div>
          ${members}
        </div>`;
      }
      const contentFormatted = s.content
        .split('\n')
        .map(line => line.startsWith('•') ? `<div style="margin-left:24px; margin-bottom:4px;">&#8226; ${line.substring(1).trim()}</div>`
          : line.trim() ? `<div style="margin-bottom:6px;">${line}</div>` : '<div style="margin-bottom:4px;"></div>')
        .join('');
      return `<div style="margin-top:20px;">
        <div style="font-weight:bold; font-size:13px; margin-bottom:8px; letter-spacing:0.5px;">${s.romeral}</div>
        <div style="font-size:12px; line-height:1.7;">${contentFormatted}</div>
      </div>`;
    }).join('<hr style="border:none; border-top:0.5px solid #ddd; margin:16px 0;" />');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <title>Minutes of Meeting – ${t.name}</title>
  <style>
    @page { margin: 2cm 2.5cm; size: A4; }
    body { font-family: 'Times New Roman', Times, serif; font-size: 12px; color: #111; line-height: 1.6; }
    .header { text-align: center; margin-bottom: 24px; }
    .header h2 { font-size: 15px; font-weight: bold; margin: 0; text-transform: uppercase; letter-spacing: 1px; }
    .header h3 { font-size: 13px; font-weight: bold; margin: 2px 0; text-transform: uppercase; }
    .header p { font-size: 12px; margin: 2px 0; }
    .title-box { text-align: center; margin: 20px 0 8px; }
    .title-box h4 { font-size: 13px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; line-height: 1.5; }
    .divider { border: none; border-top: 1.5px solid #333; margin: 12px 0; }
    @media print {
      button { display: none; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h2>${t.department}</h2>
    <h3>${t.institution}</h3>
    <p>${t.address}</p>
  </div>
  <hr class="divider"/>
  <div class="title-box">
    <h4>MINUTES OF THE ${t.meetingType} HELD ON ${dateStr} AT ${timeStr} IN ${venueStr}</h4>
  </div>
  <hr class="divider"/>
  ${sectionHTML}
  <div style="margin-top:48px; text-align:center; font-size:10px; color:#888;">
    Generated by MoM AI · ${new Date().toLocaleString()}
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) { alert('Please allow popups to generate PDF.'); return; }
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 600);
};

// ─── Template Card ────────────────────────────────────────────────────────────

const TemplateCard: React.FC<{
  t: MomTemplate;
  onEdit: (t: MomTemplate) => void;
  onDelete: (id: string) => void;
  onPreview: (t: MomTemplate) => void;
  onDuplicate: (t: MomTemplate) => void;
}> = ({ t, onEdit, onDelete, onPreview, onDuplicate }) => (
  <Card sx={{
    borderRadius: '14px',
    border: t.isDefault ? '2px solid #7A1F1F' : '1px solid',
    borderColor: t.isDefault ? '#7A1F1F' : 'divider',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    transition: 'all 0.25s',
    '&:hover': { transform: 'translateY(-4px)', boxShadow: '0 12px 32px rgba(122,31,31,0.12)' }
  }}>
    <CardContent sx={{ flexGrow: 1, p: 3 }}>
      {/* Badge row */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
        <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
          {t.isDefault && <Chip label="Default" size="small" sx={{ bgcolor: '#7A1F1F', color: '#FFF5CB', fontWeight: 700, fontSize: '0.65rem' }} />}
          <Chip label={t.meetingType} size="small" variant="outlined" sx={{ fontSize: '0.65rem', borderColor: '#8C4A2F', color: '#8C4A2F' }} />
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5 }}>
          <Tooltip title="Preview PDF">
            <IconButton size="small" onClick={() => onPreview(t)} sx={{ color: '#5A3A22' }}>
              <Eye style={{ width: 14, height: 14 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Duplicate">
            <IconButton size="small" onClick={() => onDuplicate(t)} sx={{ color: '#8C4A2F' }}>
              <Copy style={{ width: 14, height: 14 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Name */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <Layers style={{ width: 18, height: 18, color: '#7A1F1F', flexShrink: 0 }} />
        <Typography sx={{ fontWeight: 700, fontSize: '1rem', color: 'text.primary', fontFamily: "'Cormorant Garamond', serif" }}>
          {t.name}
        </Typography>
      </Box>

      {/* Institution */}
      <Typography sx={{ fontSize: '0.78rem', color: 'text.secondary', mb: 0.25 }}>{t.institution}</Typography>
      <Typography sx={{ fontSize: '0.75rem', color: '#8C4A2F', fontWeight: 600, mb: 2 }}>{t.department}</Typography>

      {/* Sections preview */}
      <Typography sx={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, color: 'text.secondary', mb: 1 }}>
        Template Sections
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mb: 2.5 }}>
        {t.sections.filter(s => s.visible).map(s => (
          <Chip key={s.id} size="small" label={s.romeral || s.label}
            sx={{ fontSize: '0.62rem', bgcolor: 'rgba(122,31,31,0.06)', color: '#5A3A22', fontWeight: 600, height: 20 }} />
        ))}
      </Box>

      <Divider sx={{ mb: 2, borderColor: 'rgba(90,58,34,0.1)' }} />

      {/* Actions */}
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button size="small" startIcon={<Download style={{ width: 13, height: 13 }} />}
          onClick={() => printTemplatePDF(t)}
          sx={{ fontSize: '0.75rem', color: '#7A1F1F', borderColor: '#7A1F1F', borderRadius: '6px' }}
          variant="outlined"
        >
          PDF
        </Button>
        <Button size="small" startIcon={<Edit2 style={{ width: 13, height: 13 }} />}
          onClick={() => onEdit(t)}
          sx={{ fontSize: '0.75rem', color: '#5A3A22', borderColor: '#5A3A22', borderRadius: '6px' }}
          variant="outlined"
        >
          Edit
        </Button>
        {!t.isDefault && (
          <Button size="small" startIcon={<Trash2 style={{ width: 13, height: 13 }} />}
            color="error" onClick={() => onDelete(t.id)}
            sx={{ fontSize: '0.75rem', borderRadius: '6px' }}
            variant="outlined"
          >
            Delete
          </Button>
        )}
      </Box>
    </CardContent>
  </Card>
);

// ─── Section Editor ───────────────────────────────────────────────────────────

const SectionEditor: React.FC<{
  sections: MomSection[];
  onChange: (s: MomSection[]) => void;
}> = ({ sections, onChange }) => {
  const toggle = (id: string) =>
    onChange(sections.map(s => s.id === id ? { ...s, visible: !s.visible } : s));
  const update = (id: string, field: keyof MomSection, val: string) =>
    onChange(sections.map(s => s.id === id ? { ...s, [field]: val } : s));
  const add = () =>
    onChange([...sections, {
      id: `custom-${Date.now()}`, label: 'New Section', romeral: 'VI NEW SECTION',
      content: '• Add content here', visible: true
    }]);
  const remove = (id: string) => onChange(sections.filter(s => s.id !== id));

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '0.85rem' }}>Template Sections</Typography>
        <Button size="small" startIcon={<Plus style={{ width: 12, height: 12 }} />} onClick={add}
          sx={{ fontSize: '0.75rem', color: '#7A1F1F', borderColor: '#7A1F1F' }} variant="outlined">
          Add Section
        </Button>
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {sections.map((s) => (
          <Paper key={s.id} variant="outlined" sx={{
            p: 1.5, borderRadius: '8px',
            borderColor: s.visible ? 'rgba(122,31,31,0.2)' : 'rgba(90,58,34,0.1)',
            opacity: s.visible ? 1 : 0.5
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexGrow: 1 }}>
                <TextField
                  size="small" value={s.romeral || s.label}
                  onChange={e => update(s.id, 'romeral', e.target.value)}
                  placeholder="Section heading"
                  sx={{ '& .MuiInputBase-input': { fontSize: '0.8rem', fontWeight: 700 }, flexGrow: 1 }}
                />
              </Box>
              <Box sx={{ display: 'flex', gap: 0.5, ml: 1 }}>
                <Tooltip title={s.visible ? 'Hide section' : 'Show section'}>
                  <IconButton size="small" onClick={() => toggle(s.id)}
                    sx={{ color: s.visible ? '#5A3A22' : 'text.disabled' }}>
                    <CheckCircle style={{ width: 14, height: 14 }} />
                  </IconButton>
                </Tooltip>
                {!['members', 'prayer', 'welcome', 'leave', 'business', 'agenda', 'other', 'signatures'].includes(s.id) && (
                  <IconButton size="small" color="error" onClick={() => remove(s.id)}>
                    <Trash2 style={{ width: 14, height: 14 }} />
                  </IconButton>
                )}
              </Box>
            </Box>
            <TextField
              fullWidth multiline rows={2} size="small"
              value={s.content}
              onChange={e => update(s.id, 'content', e.target.value)}
              placeholder="Default content for this section..."
              sx={{ '& .MuiInputBase-input': { fontSize: '0.78rem' } }}
            />
          </Paper>
        ))}
      </Box>
    </Box>
  );
};

// ─── Main Component ───────────────────────────────────────────────────────────

export const Templates: React.FC = () => {
  const [templates, setTemplates] = useState<MomTemplate[]>(loadTemplates);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<MomTemplate | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [department, setDepartment] = useState('');
  const [address, setAddress] = useState('');
  const [meetingType, setMeetingType] = useState('FACULTY MEETING');
  const [sections, setSections] = useState<MomSection[]>([]);

  useEffect(() => { saveTemplates(templates); }, [templates]);

  // ── Open editor ──
  const openEditor = (t?: MomTemplate) => {
    if (t) {
      setEditTarget(t);
      setName(t.name);
      setInstitution(t.institution);
      setDepartment(t.department);
      setAddress(t.address);
      setMeetingType(t.meetingType);
      setSections(JSON.parse(JSON.stringify(t.sections)));
    } else {
      setEditTarget(null);
      setName('New Template');
      setInstitution('MADRAS CHRISTIAN COLLEGE (Autonomous)');
      setDepartment('DEPARTMENT OF [YOUR DEPT]');
      setAddress('Tambaram, Chennai – 600 059');
      setMeetingType('FACULTY MEETING');
      setSections(JSON.parse(JSON.stringify(DEFAULT_MCC_TEMPLATE.sections)));
    }
    setDialogOpen(true);
  };

  // ── Save ──
  const handleSave = () => {
    if (!name.trim()) return;
    const newT: MomTemplate = {
      id: editTarget?.id || `tpl-${Date.now()}`,
      name: name.trim(),
      institution, department, address, meetingType,
      isDefault: editTarget?.isDefault ?? false,
      sections,
      createdAt: editTarget?.createdAt || new Date().toISOString()
    };
    if (editTarget) {
      setTemplates(ts => ts.map(t => t.id === editTarget.id ? newT : t));
    } else {
      setTemplates(ts => [...ts, newT]);
    }
    setDialogOpen(false);
  };

  // ── Delete ──
  const handleDelete = (id: string) => {
    if (window.confirm('Delete this template? This cannot be undone.')) {
      setTemplates(ts => ts.filter(t => t.id !== id));
    }
  };

  // ── Duplicate ──
  const handleDuplicate = (t: MomTemplate) => {
    const copy: MomTemplate = {
      ...JSON.parse(JSON.stringify(t)),
      id: `tpl-copy-${Date.now()}`,
      name: `${t.name} (Copy)`,
      isDefault: false,
      createdAt: new Date().toISOString()
    };
    setTemplates(ts => [...ts, copy]);
  };

  // ── Preview ──
  const handlePreview = (t: MomTemplate) => {
    printTemplatePDF(t);
  };

  return (
    <Box sx={{ flexGrow: 1 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 4 }}>
        <Box>
          <Typography variant="h4" sx={{
            fontWeight: 800, fontFamily: "'Cormorant Garamond', Georgia, serif",
            fontSize: '2rem', color: 'text.primary', mb: 0.5
          }}>
            System Templates
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', maxWidth: 560 }}>
            Manage your MoM layout templates. The default MCC Faculty Meeting template is always available.
            Create new templates, edit sections, or export as PDF.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<Plus style={{ width: 16, height: 16 }} />}
          onClick={() => openEditor()}
          sx={{ bgcolor: '#7A1F1F', color: '#FFF5CB', borderRadius: '10px', fontWeight: 700, '&:hover': { bgcolor: '#8C4A2F' } }}
        >
          New Template
        </Button>
      </Box>

      {/* Info Banner */}
      <Alert severity="info" sx={{ mb: 3, borderRadius: '10px', border: '1px solid rgba(122,31,31,0.15)' }}>
        <strong>Default template</strong> is pre-configured with the official MCC Faculty Meeting format including all standard sections (Prayer, Welcome, Agenda, Signatures etc). You can duplicate and customize it.
      </Alert>

      {/* Template Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {templates.map(t => (
          <TemplateCard
            key={t.id}
            t={t}
            onEdit={openEditor}
            onDelete={handleDelete}
            onPreview={handlePreview}
            onDuplicate={handleDuplicate}
          />
        ))}
      </div>

      {/* ─── Editor Dialog ─── */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        maxWidth="md"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: '16px', maxHeight: '92vh' } } }}
      >
        <DialogTitle sx={{
          bgcolor: '#7A1F1F', color: '#FFF5CB',
          fontFamily: "'Cormorant Garamond', Georgia, serif",
          fontWeight: 700, fontSize: '1.3rem',
          display: 'flex', alignItems: 'center', gap: 1.5, py: 2.5
        }}>
          <Layers style={{ width: 22, height: 22 }} />
          {editTarget ? 'Edit Template' : 'Create New Template'}
        </DialogTitle>

        <DialogContent sx={{ p: 3 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            {/* Header fields */}
            <Typography sx={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#7A1F1F' }}>
              Template Identity
            </Typography>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField fullWidth label="Template Name" value={name} onChange={e => setName(e.target.value)} size="small" />
              <TextField fullWidth label="Meeting Type" value={meetingType} onChange={e => setMeetingType(e.target.value)} size="small"
                placeholder="FACULTY MEETING" />
            </Box>
            <TextField fullWidth label="Institution Name" value={institution} onChange={e => setInstitution(e.target.value)} size="small"
              placeholder="MADRAS CHRISTIAN COLLEGE (Autonomous)" />
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField fullWidth label="Department" value={department} onChange={e => setDepartment(e.target.value)} size="small" />
              <TextField fullWidth label="Address / Location" value={address} onChange={e => setAddress(e.target.value)} size="small" />
            </Box>

            <Divider sx={{ my: 1, borderColor: 'rgba(122,31,31,0.15)' }} />

            {/* Section editor */}
            <Typography sx={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#7A1F1F' }}>
              Template Sections — toggle visibility, edit headings & default content
            </Typography>
            <SectionEditor sections={sections} onChange={setSections} />

            <Alert severity="success" sx={{ borderRadius: '8px' }}>
              <strong>PDF Preview</strong> — click "Preview PDF" on any card to open a print-ready browser window formatted exactly like a formal MCC Faculty Meeting minutes document.
            </Alert>
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 3, pt: 1.5, borderTop: '1px solid rgba(90,58,34,0.12)', justifyContent: 'space-between' }}>
          <Button onClick={() => printTemplatePDF({
            id: 'preview', name, institution, department, address, meetingType,
            isDefault: false, sections, createdAt: new Date().toISOString()
          })} startIcon={<Eye style={{ width: 15, height: 15 }} />}
            sx={{ color: '#5A3A22', borderColor: '#5A3A22', borderRadius: '8px' }} variant="outlined">
            Preview PDF
          </Button>
          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <Button onClick={() => setDialogOpen(false)} color="inherit">Cancel</Button>
            <Button onClick={handleSave} variant="contained"
              disabled={!name.trim()}
              sx={{ bgcolor: '#7A1F1F', color: '#FFF5CB', borderRadius: '8px', fontWeight: 700, '&:hover': { bgcolor: '#8C4A2F' } }}>
              {editTarget ? 'Save Changes' : 'Create Template'}
            </Button>
          </Box>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
