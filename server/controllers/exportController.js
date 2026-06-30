const db = require('../config/db');
const PDFDocument = require('pdfkit');
const { Document, Packer, Paragraph, TextRun, AlignmentType, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle } = require('docx');
const { sendEmail, isValidEmail } = require('../services/emailService');

const applySpeakerMapping = (text, mapping) => {
  if (!text || !mapping || typeof text !== 'string') return text;
  let result = text;
  Object.keys(mapping).forEach(key => {
    if (key && mapping[key]) {
      const escapedKey = key.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      const regex = new RegExp(escapedKey, 'g');
      const val = mapping[key];
      const nameStr = (val && typeof val === 'object') ? (val.name || '') : (val || '');
      result = result.replace(regex, nameStr);
    }
  });
  return result;
};

const sanitizePdfText = (text) => {
  if (!text || typeof text !== 'string') return text || '';
  return text
    .replace(/\u2011/g, '-')  // Non-breaking hyphen
    .replace(/\u2013/g, '-')  // En dash
    .replace(/\u2014/g, '-')  // Em dash
    .replace(/\u202F/g, ' ')  // Narrow non-breaking space
    .replace(/\u2009/g, ' ')  // Thin space
    .replace(/[\u2018\u2019]/g, "'") // Curly single quotes
    .replace(/[\u201C\u201D]/g, '"') // Curly double quotes
    // Replace any other unsupported high Unicode characters with ASCII approximation or ?
    .replace(/[^\x00-\x7F\u2022\u00A9\u00AE]/g, (match) => {
      if (match === '•') return '•';
      return '?';
    });
};

const mapSpeakersInObject = (obj, mapping) => {
  if (!mapping || Object.keys(mapping).length === 0) return obj;
  if (!obj) return obj;
  
  if (typeof obj === 'string') {
    return applySpeakerMapping(obj, mapping);
  }
  if (Array.isArray(obj)) {
    return obj.map(item => mapSpeakersInObject(item, mapping));
  }
  if (typeof obj === 'object') {
    const newObj = {};
    for (const key in obj) {
      newObj[key] = mapSpeakersInObject(obj[key], mapping);
    }
    return newObj;
  }
  return obj;
};

// Helper: format date for header
const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    return `${match[3]}.${match[2]}.${match[1]}`;
  }
  return dateStr;
};

// Helper: get dynamic header title
const getMeetingHeaderTitle = (m) => {
  const cleanTitle = (m.title || 'FACULTY MEETING').toUpperCase().trim();
  const cleanDate = formatDate(m.date);
  const cleanTime = (m.time || '').trim();
  const cleanVenue = (m.venue || '').toUpperCase().trim();
  
  let result = 'MINUTES OF ';
  if (cleanTitle.startsWith('MINUTES OF')) {
    result = cleanTitle;
  } else {
    result += cleanTitle;
  }
  
  if (cleanDate || cleanTime || cleanVenue) {
    result += ' HELD ON ';
    if (cleanDate) result += cleanDate;
    if (cleanTime) result += ` AT ${cleanTime}`;
    if (cleanVenue) result += ` IN THE ${cleanVenue}`;
  }
  return result.toUpperCase();
};

// Helper: clean raw html content and extract lines without bullets/markup
const cleanLines = (rawContent) => {
  if (!rawContent) return [];
  const plainText = rawContent
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
  return plainText
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.length > 0)
    .map(l => l.replace(/^[•\-\*\s]+/, '').trim()); // Strip leading bullet/dash/asterisk
};

// Helper: check if a section should be omitted from export
const shouldOmitSection = (content) => {
  if (!content) return true;
  const clean = content.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().toLowerCase();
  if (clean === '' || clean === 'nil' || clean === 'nill' || clean === 'not discussed' || clean === 'not discussed during this meeting.') {
    return true;
  }
  return false;
};

// Helper: check if a line is a subheading (entirely uppercase)
const isSubheading = (text) => {
  const clean = text.trim();
  if (clean.length < 3) return false;
  if (/^\d+$/.test(clean)) return false;
  return clean === clean.toUpperCase();
};

// Helper to fetch and normalize export data
const fetchMeetingExportData = async (meetingId) => {
  const meetingRes = await db.query(
    `SELECT m.*, d.name as department_name, u.name as organizer_name
     FROM meetings m
     LEFT JOIN departments d ON m.department_id = d.id
     LEFT JOIN users u ON m.organizer_id = u.id
     WHERE m.id = ?`,
    [meetingId]
  );
  
  if (meetingRes.rows.length === 0) return null;
  const meeting = meetingRes.rows[0];

  const participantsRes = await db.query(
    `SELECT p.*, u.name, u.email
     FROM participants p
     LEFT JOIN users u ON p.user_id = u.id
     WHERE p.meeting_id = ?`,
    [meetingId]
  );
  meeting.participants = participantsRes.rows;

  const momRes = await db.query(
    'SELECT * FROM minutes_of_meeting WHERE meeting_id = ?',
    [meetingId]
  );
  
  let mom = momRes.rows[0] || null;
  if (mom) {
    if (typeof mom.agenda_discussion === 'string') {
      try { mom.agenda_discussion = JSON.parse(mom.agenda_discussion); } catch (e) {}
    }
    if (typeof mom.decisions === 'string') {
      try { mom.decisions = JSON.parse(mom.decisions); } catch (e) {}
    }
    if (typeof mom.action_items === 'string') {
      try { mom.action_items = JSON.parse(mom.action_items); } catch (e) {}
    }
    if (typeof mom.sections === 'string') {
      try { mom.sections = JSON.parse(mom.sections); } catch (e) {}
    }
    if (typeof mom.speaker_mapping === 'string') {
      try { mom.speaker_mapping = JSON.parse(mom.speaker_mapping); } catch (e) {}
    }
  }
  
  meeting.mom = mom;
  
  const mapping = mom && mom.speaker_mapping ? mom.speaker_mapping : null;
  if (mapping) {
    return mapSpeakersInObject(meeting, mapping);
  }
  
  return meeting;
};

const generatePDFBuffer = (meeting) => {
  return new Promise((resolve, reject) => {
    try {
      const { mom } = meeting;
      const LEFT   = 72;
      const RIGHT  = 523;
      const WIDTH  = RIGHT - LEFT; // 451pt text width

      const doc = new PDFDocument({ margin: 72, size: 'A4', bufferPages: true });
      const buffers = [];
      doc.on('data', chunk => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', err => reject(err));

      // ── LETTERHEAD ──────────────────────────────────────────────────────────
      doc.y = 72;

      // Department of Botany
      doc.fillColor('#000000')
         .fontSize(12)
         .font('Times-Bold')
         .text('DEPARTMENT OF BOTANY', LEFT, doc.y, { width: WIDTH, align: 'center' });
      doc.moveDown(0.2);

      // Institution name
      doc.text('MADRAS CHRISTIAN COLLEGE (AUTONOMOUS)', LEFT, doc.y, { width: WIDTH, align: 'center' });
      doc.moveDown(0.2);

      // Location
      doc.fontSize(10.5)
         .text('Tambaram, Chennai – 600 059, India', LEFT, doc.y, { width: WIDTH, align: 'center' });
      doc.moveDown(0.2);

      // Accreditation
      doc.fontSize(9.5)
         .font('Times-Italic')
         .text("UGC- College with Potential for Excellence. Reaccredited with 'A' Grade by NAAC", LEFT, doc.y, { width: WIDTH, align: 'center' });
      doc.moveDown(1.5);

      // Header title
      const headerTitle = getMeetingHeaderTitle(meeting);
      doc.font('Times-Bold')
         .fontSize(11.5)
         .text(headerTitle, LEFT, doc.y, { width: WIDTH, align: 'center' });
      doc.moveDown(2);

      // ── SECTIONS ─────────────────────────────────────────────────────────────
      let sections = mom.sections;
      if (typeof sections === 'string') {
        try { sections = JSON.parse(sections); } catch (e) {}
      }

      const renderSectionPDF = (sect) => {
        if (sect.visible === false) return;
        const rawContent = sect.content || '';
        if (shouldOmitSection(rawContent)) return;
        if (doc.y > 700) { doc.addPage(); }

        const headingName = sect.romeral || (sect.label ? sect.label.toUpperCase() : (sect.id || '').toUpperCase());

        if (sect.id === 'members') {
          doc.font('Times-Bold').fontSize(11).text(headingName.toUpperCase(), LEFT, doc.y, { width: WIDTH });
          doc.moveDown(0.4);

          const names = cleanLines(rawContent);
          doc.font('Times-Roman').fontSize(10.5);
          names.forEach(name => {
            if (doc.y > 720) { doc.addPage(); }
            doc.text(sanitizePdfText(name), LEFT, doc.y, { width: WIDTH, align: 'left' });
            doc.moveDown(0.2);
          });
          doc.moveDown(0.8);
        } else if (sect.id === 'prayer' || sect.id === 'welcome' || sect.id === 'leave') {
          const cleanText = cleanLines(rawContent).join(' ');
          doc.font('Times-Bold').fontSize(10.5).text(`${headingName.toUpperCase()}: `, LEFT, doc.y, { lineBreak: false });
          doc.font('Times-Roman').fontSize(10.5).text(sanitizePdfText(cleanText), { width: WIDTH, align: 'justify' });
          doc.moveDown(0.8);
        } else {
          doc.font('Times-Bold').fontSize(11).text(`${headingName.toUpperCase()}:`, LEFT, doc.y, { width: WIDTH });
          doc.moveDown(0.4);

          const paragraphs = cleanLines(rawContent);
          paragraphs.forEach(p => {
            if (doc.y > 700) { doc.addPage(); }
            if (isSubheading(p)) {
              doc.font('Times-Bold').fontSize(10.5);
              doc.text(sanitizePdfText(p), LEFT + 12, doc.y, { width: WIDTH - 12, align: 'left' });
            } else {
              doc.font('Times-Roman').fontSize(10.5);
              doc.text('\u2022  ', LEFT + 12, doc.y, { lineBreak: false });
              doc.text(sanitizePdfText(p), LEFT + 24, doc.y, { width: WIDTH - 24, align: 'justify' });
            }
            doc.moveDown(0.4);
          });
          doc.moveDown(0.8);
        }
      };

      if (Array.isArray(sections) && sections.length > 0) {
        for (const sect of sections) {
          renderSectionPDF(sect);
        }
      } else {
        // Fallback fields from mom
        if (mom.summary && !shouldOmitSection(mom.summary)) {
          renderSectionPDF({ id: 'summary', label: 'EXECUTIVE SUMMARY', content: mom.summary });
        }
        if (mom.agenda_discussion) {
          let agendaArr = mom.agenda_discussion;
          if (typeof agendaArr === 'string') {
            try { agendaArr = JSON.parse(agendaArr); } catch (e) {}
          }
          if (Array.isArray(agendaArr)) {
            let agendaStr = '';
            agendaArr.forEach(item => {
              agendaStr += `AGENDA: ${item.agenda || ''}\n${item.discussion || ''}\n\n`;
            });
            if (!shouldOmitSection(agendaStr)) {
              renderSectionPDF({ id: 'agenda', label: 'AGENDA & DISCUSSIONS', content: agendaStr });
            }
          }
        }
        if (mom.decisions && mom.decisions.length > 0) {
          const decisionsStr = mom.decisions.map(d => `• ${d}`).join('\n');
          if (!shouldOmitSection(decisionsStr)) {
            renderSectionPDF({ id: 'decisions', label: 'DECISIONS RESOLVED', content: decisionsStr });
          }
        }
        if (mom.action_items && mom.action_items.length > 0) {
          const itemsStr = mom.action_items.map(act => `• Task: ${act.task || ''} | Responsible: ${act.responsible_person || 'N/A'} | Deadline: ${act.deadline || 'N/A'}`).join('\n');
          if (!shouldOmitSection(itemsStr)) {
            renderSectionPDF({ id: 'action_items', label: 'ACTION ITEMS TRACKER', content: itemsStr });
          }
        }
        if (mom.recommendations && !shouldOmitSection(mom.recommendations)) {
          renderSectionPDF({ id: 'recommendations', label: 'RECOMMENDATIONS', content: mom.recommendations });
        }
        if (mom.benediction && !shouldOmitSection(mom.benediction)) {
          renderSectionPDF({ id: 'benediction', label: 'BENEDICTION', content: mom.benediction });
        }
      }

      // Add page numbers at the bottom of each page
      const range = doc.bufferedPageRange();
      for (let i = 0; i < range.count; i++) {
        doc.switchToPage(i);
        const oldBottomMargin = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        
        doc.fillColor('#555555')
           .fontSize(9)
           .font('Times-Roman')
           .text(`Page ${i + 1} of ${range.count}`, LEFT, 800, { width: WIDTH, align: 'center', lineBreak: false });
           
        doc.page.margins.bottom = oldBottomMargin;
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

const exportToPDF = async (req, res) => {
  try {
    const { meetingId } = req.params;
    let meeting = await fetchMeetingExportData(meetingId);

    if (!meeting) {
      return res.status(404).json({ message: 'Meeting details not found.' });
    }

    if (req.query.speakerMapping) {
      try {
        const queryMapping = JSON.parse(req.query.speakerMapping);
        meeting = mapSpeakersInObject(meeting, queryMapping);
      } catch (e) {
        console.error('Failed to parse query speakerMapping:', e);
      }
    }

    if (!meeting.mom) {
      return res.status(400).json({ message: 'Minutes of Meeting have not been generated yet.' });
    }

    const safeFilename = sanitizePdfText(meeting.title).replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
    const pdfBuffer = await generatePDFBuffer(meeting);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="MoM_${safeFilename}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Error exporting PDF:', error);
    if (!res.headersSent) {
      res.status(500).json({ message: 'Error exporting PDF document.', error: error.message });
    }
  }
};

const emailPDF = async (req, res) => {
  try {
    const { meetingId } = req.params;
    let meeting = await fetchMeetingExportData(meetingId);

    if (!meeting) {
      return res.status(404).json({ message: 'Meeting details not found.' });
    }

    if (req.body.speakerMapping || req.query.speakerMapping) {
      try {
        const mappingObj = req.body.speakerMapping || JSON.parse(req.query.speakerMapping);
        meeting = mapSpeakersInObject(meeting, mappingObj);
      } catch (e) {
        console.error('Failed to parse speakerMapping:', e);
      }
    }

    if (!meeting.mom) {
      return res.status(400).json({ message: 'Minutes of Meeting have not been generated yet.' });
    }

    const { mom } = meeting;
    const safeFilename = sanitizePdfText(meeting.title).replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');

    // Get recipients list
    let recipientEmails = [];
    if (req.body.recipients && Array.isArray(req.body.recipients)) {
      recipientEmails = req.body.recipients;
    } else {
      // Default recipients: all participants with an email + meeting organizer (if email exists)
      const participantEmails = meeting.participants
        .map(p => p.email)
        .filter(email => email && email.includes('@'));
      
      recipientEmails = [...new Set(participantEmails)];
      
      // Also add organizer if not already included
      const organizerRes = await db.query('SELECT email FROM users WHERE id = ?', [meeting.organizer_id]);
      if (organizerRes.rows.length > 0 && organizerRes.rows[0].email) {
        recipientEmails.push(organizerRes.rows[0].email);
      }
      recipientEmails = [...new Set(recipientEmails)];
    }

    if (recipientEmails.length === 0) {
      return res.status(400).json({ message: 'No recipient email addresses found for this meeting.' });
    }

    // Generate PDF buffer
    const pdfBuffer = await generatePDFBuffer(meeting);

    // Send Email via SMTP
    const subject = `Faculty Meeting Minutes: ${meeting.title}`;
    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
        <div style="background-color: #7A1F1F; color: #FFF5CB; padding: 20px; text-align: center;">
          <h2 style="margin: 0; font-size: 20px;">MADRAS CHRISTIAN COLLEGE</h2>
          <h3 style="margin: 5px 0 0; font-size: 14px; font-weight: normal; opacity: 0.9;">Department of Botany</h3>
        </div>
        <div style="padding: 24px; background-color: #fdfdfd;">
          <p>Dear Faculty Members,</p>
          <p>Please find attached the official **Minutes of Meeting (MoM)** for the faculty meeting:</p>
          
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            <tr>
              <td style="padding: 8px 0; font-weight: bold; width: 120px; border-bottom: 1px solid #eee;">Meeting Title:</td>
              <td style="padding: 8px 0; border-bottom: 1px solid #eee;">${meeting.title}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #eee;">Date:</td>
              <td style="padding: 8px 0; border-bottom: 1px solid #eee;">${meeting.date}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #eee;">Venue/Link:</td>
              <td style="padding: 8px 0; border-bottom: 1px solid #eee;">${meeting.venue || 'Zoom'}</td>
            </tr>
          </table>
          
          <p>The PDF document includes the full agenda, discussion points, action items, and official approvals.</p>
          
          <p style="margin-top: 30px; font-size: 12px; color: #6b7280; border-top: 1px solid #eee; padding-top: 15px;">
            This is an automated institutional notification from the MoM portal.
          </p>
        </div>
      </div>
    `;

    const emailResult = await sendEmail({
      to: recipientEmails.join(', '),
      subject,
      html,
      attachments: [
        {
          filename: `MoM_${safeFilename}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf'
        }
      ]
    });

    res.json({
      message: 'Minutes of Meeting email sent successfully.',
      recipients: recipientEmails,
      previewUrl: emailResult.previewUrl
    });

  } catch (error) {
    console.error('Error sending PDF via email:', error);
    res.status(500).json({ message: 'Error sending PDF via email.', error: error.message });
  }
};

const sendMomEmail = async (req, res) => {
  try {
    const { meetingId, selectedEmails } = req.body;

    if (!meetingId || !selectedEmails || !Array.isArray(selectedEmails) || selectedEmails.length === 0) {
      return res.status(400).json({ message: 'Meeting ID and selectedEmails array are required.' });
    }

    let meeting = await fetchMeetingExportData(meetingId);
    if (!meeting) {
      return res.status(404).json({ message: 'Meeting details not found.' });
    }

    if (!meeting.mom) {
      return res.status(400).json({ message: 'Minutes of Meeting have not been generated yet.' });
    }

    const { mom } = meeting;
    const safeFilename = sanitizePdfText(meeting.title).replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');

    // Calculate attendance summary
    const totalCount = meeting.participants ? meeting.participants.length : 0;
    const presentCount = meeting.participants 
      ? meeting.participants.filter(p => p.attendance_status === 'Present').length 
      : 0;

    // Generate Buffers in-memory
    console.log('[SMTP] Generating attachments...');
    const pdfBuffer = await generatePDFBuffer(meeting);
    const docxBuffer = await generateDOCXBuffer(meeting);

    // Send Email via SMTP
    const subject = `Faculty Meeting Minutes: ${meeting.title}`;
    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
        <div style="background-color: #7A1F1F; color: #FFF5CB; padding: 20px; text-align: center;">
          <h2 style="margin: 0; font-size: 20px;">MADRAS CHRISTIAN COLLEGE</h2>
          <h3 style="margin: 5px 0 0; font-size: 14px; font-weight: normal; opacity: 0.9;">Department of Botany</h3>
        </div>
        <div style="padding: 24px; background-color: #fdfdfd;">
          <p>Dear Faculty Members,</p>
          <p>Please find attached the official **Minutes of Meeting (MoM)** for the faculty meeting details below:</p>
          
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            <tr>
              <td style="padding: 8px 0; font-weight: bold; width: 150px; border-bottom: 1px solid #eee;">Meeting Title:</td>
              <td style="padding: 8px 0; border-bottom: 1px solid #eee;">${meeting.title}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #eee;">Date & Time:</td>
              <td style="padding: 8px 0; border-bottom: 1px solid #eee;">${meeting.date} at ${meeting.time || meeting.start_time || 'N/A'}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #eee;">Department Name:</td>
              <td style="padding: 8px 0; border-bottom: 1px solid #eee;">${meeting.department_name || 'Department of Botany'}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: bold; border-bottom: 1px solid #eee;">Attendance Summary:</td>
              <td style="padding: 8px 0; border-bottom: 1px solid #eee;">${presentCount} Present / ${totalCount} Total Invited</td>
            </tr>
          </table>
          
          <p>We have attached the minutes in both PDF and Word (.docx) formats for your reference.</p>
          
          <p style="margin-top: 30px; font-size: 12px; color: #6b7280; border-top: 1px solid #eee; padding-top: 15px;">
            This is an automated institutional notification from the MoM portal.
          </p>
        </div>
      </div>
    `;

    console.log(`[SMTP] Sending MoM to ${selectedEmails.join(', ')}...`);
    const emailResult = await sendEmail({
      to: selectedEmails.join(', '),
      subject,
      html,
      attachments: [
        {
          filename: `MoM_${safeFilename}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf'
        },
        {
          filename: `MoM_${safeFilename}.docx`,
          content: docxBuffer,
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        }
      ]
    });

    res.json({
      message: 'Minutes of Meeting email sent successfully.',
      recipients: selectedEmails,
      previewUrl: emailResult.previewUrl
    });

  } catch (error) {
    console.error('Error sending MoM email:', error);
    res.status(500).json({ message: 'Error sending MoM email.', error: error.message });
  }
};

const generateDOCXBuffer = async (meeting) => {
  const { mom } = meeting;

  const docChildren = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({ text: "DEPARTMENT OF BOTANY", bold: true, size: 24 }),
      ],
      spacing: { after: 40 },
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({ text: "MADRAS CHRISTIAN COLLEGE (AUTONOMOUS)", bold: true, size: 24 }),
      ],
      spacing: { after: 40 },
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({ text: "Tambaram, Chennai – 600 059, India", bold: true, size: 21 }),
      ],
      spacing: { after: 40 },
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({ text: "UGC- College with Potential for Excellence. Reaccredited with 'A' Grade by NAAC", italic: true, size: 19 }),
      ],
      spacing: { after: 240 },
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({ text: getMeetingHeaderTitle(meeting), bold: true, size: 23 }),
      ],
      spacing: { after: 360 },
    }),
  ];

  let sections = mom.sections;
  if (typeof sections === 'string') {
    try { sections = JSON.parse(sections); } catch (e) {}
  }

  const renderSectionDOCX = (sect) => {
    if (sect.visible === false) return;
    const rawContent = sect.content || '';
    if (shouldOmitSection(rawContent)) return;
    
    const headingName = sect.romeral || (sect.label ? sect.label.toUpperCase() : (sect.id || '').toUpperCase());

    if (sect.id === 'members') {
      docChildren.push(new Paragraph({
        children: [
          new TextRun({ text: headingName.toUpperCase(), bold: true, size: 22 }),
        ],
        spacing: { before: 240, after: 120 },
      }));

      const names = cleanLines(rawContent);
      names.forEach(name => {
        docChildren.push(new Paragraph({
          children: [
            new TextRun({ text: name, size: 21 }),
          ],
          spacing: { after: 60 },
        }));
      });
      docChildren.push(new Paragraph({ text: "", spacing: { after: 120 } }));
    } else if (sect.id === 'prayer' || sect.id === 'welcome' || sect.id === 'leave') {
      const cleanText = cleanLines(rawContent).join(' ');
      docChildren.push(new Paragraph({
        alignment: AlignmentType.BOTH,
        children: [
          new TextRun({ text: `${headingName.toUpperCase()}: `, bold: true, size: 21 }),
          new TextRun({ text: cleanText, size: 21 }),
        ],
        spacing: { before: 120, after: 120 },
      }));
    } else {
      docChildren.push(new Paragraph({
        children: [
          new TextRun({ text: `${headingName.toUpperCase()}:`, bold: true, size: 22 }),
        ],
        spacing: { before: 240, after: 60 },
      }));

      const paragraphs = cleanLines(rawContent);
      paragraphs.forEach(p => {
        const isSub = isSubheading(p);
        docChildren.push(new Paragraph({
          alignment: AlignmentType.BOTH,
          indent: { left: isSub ? 288 : 432 },
          children: [
            new TextRun({
              text: isSub ? p : `•  ${p}`,
              bold: isSub,
              size: 21
            }),
          ],
          spacing: { after: 120 },
        }));
      });
    }
  };

  if (Array.isArray(sections) && sections.length > 0) {
    for (const sect of sections) {
      renderSectionDOCX(sect);
    }
  } else {
    // Fallback if no sections
    if (mom.summary && !shouldOmitSection(mom.summary)) {
      renderSectionDOCX({ id: 'summary', label: 'EXECUTIVE SUMMARY', content: mom.summary });
    }
    if (mom.agenda_discussion) {
      let agendaArr = mom.agenda_discussion;
      if (typeof agendaArr === 'string') {
        try { agendaArr = JSON.parse(agendaArr); } catch (e) {}
      }
      if (Array.isArray(agendaArr)) {
        let agendaStr = '';
        agendaArr.forEach(item => {
          agendaStr += `AGENDA: ${item.agenda || ''}\n${item.discussion || ''}\n\n`;
        });
        if (!shouldOmitSection(agendaStr)) {
          renderSectionDOCX({ id: 'agenda', label: 'AGENDA & DISCUSSIONS', content: agendaStr });
        }
      }
    }
    if (mom.decisions && mom.decisions.length > 0) {
      const decisionsStr = mom.decisions.map(d => `• ${d}`).join('\n');
      if (!shouldOmitSection(decisionsStr)) {
        renderSectionDOCX({ id: 'decisions', label: 'DECISIONS RESOLVED', content: decisionsStr });
      }
    }
    if (mom.action_items && mom.action_items.length > 0) {
      const itemsStr = mom.action_items.map(act => `• Task: ${act.task || ''} | Responsible: ${act.responsible_person || 'N/A'} | Deadline: ${act.deadline || 'N/A'}`).join('\n');
      if (!shouldOmitSection(itemsStr)) {
        renderSectionDOCX({ id: 'action_items', label: 'ACTION ITEMS TRACKER', content: itemsStr });
      }
    }
    if (mom.recommendations && !shouldOmitSection(mom.recommendations)) {
      renderSectionDOCX({ id: 'recommendations', label: 'RECOMMENDATIONS', content: mom.recommendations });
    }
    if (mom.benediction && !shouldOmitSection(mom.benediction)) {
      renderSectionDOCX({ id: 'benediction', label: 'BENEDICTION', content: mom.benediction });
    }
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: "Times New Roman",
            size: 21, // 10.5pt
            color: "000000",
          },
        },
      },
    },
    sections: [{
      properties: {
        page: {
          margin: {
            top: 1440,
            bottom: 1440,
            left: 1440,
            right: 1440,
          }
        }
      },
      children: docChildren,
    }],
  });

  return await Packer.toBuffer(doc);
};

// GET /api/export/:meetingId/docx
const exportToDOCX = async (req, res) => {
  try {
    const { meetingId } = req.params;
    let meeting = await fetchMeetingExportData(meetingId);

    if (!meeting) {
      return res.status(404).json({ message: 'Meeting details not found.' });
    }

    if (req.query.speakerMapping) {
      try {
        const queryMapping = JSON.parse(req.query.speakerMapping);
        meeting = mapSpeakersInObject(meeting, queryMapping);
      } catch (e) {
        console.error('Failed to parse query speakerMapping:', e);
      }
    }

    if (!meeting.mom) {
      return res.status(400).json({ message: 'Minutes of Meeting have not been generated yet.' });
    }

    const buffer = await generateDOCXBuffer(meeting);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="MoM_${meeting.title.replace(/\s+/g, '_')}.docx"`);
    res.send(buffer);
  } catch (error) {
    console.error('Error exporting DOCX:', error);
    res.status(500).json({ message: 'Error exporting Word Document.', error: error.message });
  }
};

// GET /api/export/department/:deptId/excel
const exportDepartmentExcel = async (req, res) => {
  try {
    const { deptId } = req.params;

    // Fetch department details
    const deptRes = await db.query('SELECT name FROM departments WHERE id = ?', [deptId]);
    if (deptRes.rows.length === 0) {
      return res.status(404).json({ message: 'Department not found.' });
    }
    const deptName = deptRes.rows[0].name;

    // Fetch all completed/processed meetings in this department
    const meetingsRes = await db.query(
      `SELECT m.id, m.title, m.date, m.time, m.venue, m.status, u.name as organizer_name,
              (SELECT COUNT(*) FROM participants WHERE meeting_id = m.id AND attendance_status = 'Present') as present_count,
              (SELECT COUNT(*) FROM participants WHERE meeting_id = m.id) as total_participants
       FROM meetings m
       LEFT JOIN users u ON m.organizer_id = u.id
       WHERE m.department_id = ?
       ORDER BY m.date DESC`,
      [deptId]
    );

    const meetings = meetingsRes.rows;

    // Compile CSV Data Content
    let csvContent = 'Meeting ID,Title,Date,Time,Venue,Organizer,Presenter Count,Total Invited,Attendance Rate (%)\n';
    
    for (const m of meetings) {
      const attendanceRate = m.total_participants > 0 
        ? Math.round((m.present_count / m.total_participants) * 100) 
        : 0;

      // Sanitize fields (wrap in quotes to support commas)
      const cleanTitle = `"${m.title.replace(/"/g, '""')}"`;
      const cleanOrganizer = `"${(m.organizer_name || 'N/A').replace(/"/g, '""')}"`;
      
      csvContent += `${m.id},${cleanTitle},${m.date},${m.time || 'N/A'},${m.venue || 'Zoom'},${cleanOrganizer},${m.present_count},${m.total_participants},${attendanceRate}%\n`;
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="Meetings_Metrics_${deptName.replace(/\s+/g, '_')}.csv"`);
    res.send(csvContent);
  } catch (error) {
    console.error('Error exporting department statistics:', error);
    res.status(500).json({ message: 'Error exporting department statistics.', error: error.message });
  }
};

/**
 * POST /api/mom/:meetingId/send-email
 * ─────────────────────────────────────────────────────────────────────────
 * Generates PDF + Word in-memory, then emails them to every recipient.
 *
 * Request body: { "recipients": ["a@b.com", "c@d.com"] }
 */
const sendMomEmailByMeetingId = async (req, res) => {
  const startTime = Date.now();
  const { meetingId } = req.params;
  const { recipients } = req.body;

  console.log(`[SMTP] ── sendMomEmailByMeetingId ──────────────────────────────`);
  console.log(`[SMTP] Meeting ID : ${meetingId}`);
  console.log(`[SMTP] Recipients : ${JSON.stringify(recipients)}`);

  // ── Validation ──────────────────────────────────────────────────────────
  if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
    return res.status(400).json({ message: 'recipients array is required and must not be empty.' });
  }

  const invalidEmails = recipients.filter(e => !isValidEmail(e));
  if (invalidEmails.length > 0) {
    return res.status(400).json({
      message: `Invalid email address(es): ${invalidEmails.join(', ')}`
    });
  }

  // ── Load meeting ─────────────────────────────────────────────────────────
  let meeting;
  try {
    meeting = await fetchMeetingExportData(meetingId);
  } catch (err) {
    console.error('[SMTP] fetchMeetingExportData error:', err.message);
    return res.status(500).json({ message: 'Failed to load meeting data.', error: err.message });
  }

  if (!meeting) {
    return res.status(404).json({ message: 'Meeting not found.' });
  }

  if (!meeting.mom) {
    return res.status(400).json({ message: 'Minutes of Meeting have not been generated yet for this meeting.' });
  }

  // ── Generate PDF buffer ──────────────────────────────────────────────────
  let pdfBuffer;
  try {
    pdfBuffer = await generatePDFBuffer(meeting);
    console.log(`[SMTP] PDF generated — ${pdfBuffer.length} bytes`);
  } catch (err) {
    console.error('[SMTP] PDF generation failed:', err.message);
    return res.status(500).json({ message: 'PDF generation failed.', error: err.message });
  }

  // ── Generate Word buffer ─────────────────────────────────────────────────
  let docxBuffer;
  try {
    docxBuffer = await generateDOCXBuffer(meeting);
    console.log(`[SMTP] Word generated — ${docxBuffer.length} bytes`);
  } catch (err) {
    console.error('[SMTP] Word generation failed:', err.message);
    return res.status(500).json({ message: 'Word document generation failed.', error: err.message });
  }

  const safeFilename = sanitizePdfText(meeting.title)
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_-]/g, '');

  // ── Build email ──────────────────────────────────────────────────────────
  const subject = `Minutes of Meeting - ${meeting.title}`;

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.7; color: #333; max-width: 620px; margin: 0 auto; border: 1px solid #e2e2e2; border-radius: 8px; overflow: hidden;">
      <!-- Header -->
      <div style="background-color: #7A1F1F; color: #FFF5CB; padding: 24px 28px; text-align: center;">
        <h2 style="margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.5px;">MADRAS CHRISTIAN COLLEGE</h2>
        <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.88;">AI Meeting Recorder &mdash; Minutes of Meeting</p>
      </div>

      <!-- Body -->
      <div style="padding: 28px; background-color: #fdfdf9;">
        <p style="margin: 0 0 16px;">Dear Team,</p>

        <p style="margin: 0 0 20px;">
          Please find attached the <strong>Minutes of Meeting</strong> generated by the AI Meeting Recorder
          for the following meeting:
        </p>

        <table style="width: 100%; border-collapse: collapse; margin: 0 0 24px; font-size: 14px;">
          <tr>
            <td style="padding: 9px 12px; font-weight: 600; width: 140px; background: #f5f0e8; border: 1px solid #e8e0d0;">Meeting Title</td>
            <td style="padding: 9px 12px; border: 1px solid #e8e0d0;">${meeting.title}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: 600; background: #f5f0e8; border: 1px solid #e8e0d0;">Date &amp; Time</td>
            <td style="padding: 9px 12px; border: 1px solid #e8e0d0;">${meeting.date || 'N/A'} at ${meeting.time || 'N/A'}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: 600; background: #f5f0e8; border: 1px solid #e8e0d0;">Department</td>
            <td style="padding: 9px 12px; border: 1px solid #e8e0d0;">${meeting.department_name || 'N/A'}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: 600; background: #f5f0e8; border: 1px solid #e8e0d0;">Organizer</td>
            <td style="padding: 9px 12px; border: 1px solid #e8e0d0;">${meeting.organizer_name || 'N/A'}</td>
          </tr>
        </table>

        <p style="margin: 0 0 10px;"><strong>Attachments included:</strong></p>
        <ul style="margin: 0 0 24px; padding-left: 20px; color: #555;">
          <li>Minutes of Meeting &mdash; PDF format (MoM_${safeFilename}.pdf)</li>
          <li>Minutes of Meeting &mdash; Word format (MoM_${safeFilename}.docx)</li>
        </ul>

        <p style="margin: 0;">Regards,<br/><strong>MCC AI Meeting Recorder</strong></p>
      </div>

      <!-- Footer -->
      <div style="background: #f5f0e8; padding: 14px 28px; font-size: 11px; color: #888; text-align: center; border-top: 1px solid #e2e2e2;">
        This is an automated notification. Please do not reply directly to this email.
      </div>
    </div>
  `;

  const text = `Dear Team,\n\nPlease find attached the Minutes of Meeting for: ${meeting.title}\nDate: ${meeting.date || 'N/A'} at ${meeting.time || 'N/A'}\nDepartment: ${meeting.department_name || 'N/A'}\n\nAttachments: PDF and Word document\n\nRegards,\nMCC AI Meeting Recorder`;

  // ── Send via SMTP ─────────────────────────────────────────────────────────
  let emailResult;
  try {
    emailResult = await sendEmail({
      to:          recipients,
      subject,
      html,
      text,
      attachments: [
        {
          filename:    `MoM_${safeFilename}.pdf`,
          content:     pdfBuffer,
          contentType: 'application/pdf'
        },
        {
          filename:    `MoM_${safeFilename}.docx`,
          content:     docxBuffer,
          contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        }
      ]
    });
  } catch (err) {
    console.error('[SMTP] sendMail failed:', err.message);
    return res.status(500).json({
      message: `SMTP error: ${err.message}`,
      error: err.message
    });
  }

  const elapsed = Date.now() - startTime;
  console.log(`[SMTP] ✓ MoM emailed in ${elapsed}ms →`, {
    meetingId,
    recipients,
    pdfBytes:  pdfBuffer.length,
    docxBytes: docxBuffer.length,
    messageId: emailResult.messageId,
    smtp_response: emailResult.messageId
  });

  return res.status(200).json({
    message:    'Emails sent successfully.',
    recipients,
    messageId:  emailResult.messageId,
    elapsed_ms: elapsed,
    ...(emailResult.previewUrl ? { previewUrl: emailResult.previewUrl } : {})
  });
};

module.exports = {
  exportToPDF,
  exportToDOCX,
  exportDepartmentExcel,
  emailPDF,
  sendMomEmail,
  sendMomEmailByMeetingId
};
