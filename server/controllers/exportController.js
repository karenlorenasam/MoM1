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
      const LEFT   = 60;
      const RIGHT  = 540;
      const WIDTH  = RIGHT - LEFT;           // 480pt full text width

      const doc = new PDFDocument({ margin: 0, size: 'A4' });
      const buffers = [];
      doc.on('data', chunk => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', err => reject(err));

      // ── LETTERHEAD ──────────────────────────────────────────────────────────
      doc.y = 40;

      // Institution name
      doc.fillColor('#7A1F1F')
         .fontSize(15)
         .font('Helvetica-Bold')
         .text('MADRAS CHRISTIAN COLLEGE (AUTONOMOUS)', LEFT, doc.y, { width: WIDTH, align: 'center' });
      doc.moveDown(0.3);

      doc.fillColor('#333333')
         .fontSize(11)
         .font('Helvetica-Bold')
         .text('Department of Botany', LEFT, doc.y, { width: WIDTH, align: 'center' });
      doc.moveDown(0.2);

      doc.fillColor('#555555')
         .fontSize(9)
         .font('Helvetica')
         .text('Tambaram, Chennai - 600 059', LEFT, doc.y, { width: WIDTH, align: 'center' });
      doc.moveDown(0.5);

      // Thin rule
      doc.moveTo(LEFT, doc.y).lineTo(RIGHT, doc.y).strokeColor('#7A1F1F').lineWidth(1.5).stroke();
      doc.moveDown(0.4);

      // Document title
      doc.fillColor('#1a1a1a')
         .fontSize(13)
         .font('Helvetica-Bold')
         .text('MINUTES OF FACULTY MEETING', LEFT, doc.y, { width: WIDTH, align: 'center' });
      doc.moveDown(0.2);

      // Thick rule
      doc.moveTo(LEFT, doc.y).lineTo(RIGHT, doc.y).strokeColor('#7A1F1F').lineWidth(2).stroke();
      doc.moveDown(0.6);

      // ── MEETING METADATA (two columns, but rendered safely) ─────────────────
      const metaY = doc.y;
      const COL1_X = LEFT;
      const COL2_X = LEFT + 240;
      const COL_W  = 220;
      const LINE_H = 16;

      doc.fontSize(10).fillColor('#111111');

      const meta = [
        ['Meeting Title:', sanitizePdfText(meeting.title)],
        ['Date & Time:',  sanitizePdfText(`${meeting.date || ''} at ${meeting.time || ''}`)],
        ['Organizer:',    sanitizePdfText(meeting.organizer_name || 'N/A')],
        ['Venue/Link:',   sanitizePdfText(meeting.venue || 'N/A')],
      ];
      const metaRight = [
        ['Department:', sanitizePdfText(meeting.department_name || 'Botany')],
        ['Status:',     sanitizePdfText(mom.status || 'Draft')],
        ['Export Date:', new Date().toLocaleDateString('en-IN')],
      ];

      meta.forEach((row, i) => {
        const y = metaY + i * LINE_H;
        doc.font('Helvetica-Bold').text(row[0], COL1_X, y, { width: 90, lineBreak: false });
        doc.font('Helvetica').text(row[1], COL1_X + 92, y, { width: COL_W - 92, lineBreak: false });
      });
      metaRight.forEach((row, i) => {
        const y = metaY + i * LINE_H;
        doc.font('Helvetica-Bold').text(row[0], COL2_X, y, { width: 80, lineBreak: false });
        doc.font('Helvetica').text(row[1], COL2_X + 82, y, { width: COL_W - 82, lineBreak: false });
      });

      // Move cursor below the metadata block
      const metaRows = Math.max(meta.length, metaRight.length);
      doc.y = metaY + metaRows * LINE_H + 12;

      // Divider
      doc.moveTo(LEFT, doc.y).lineTo(RIGHT, doc.y).strokeColor('#cccccc').lineWidth(0.8).stroke();
      doc.y += 14;

      // ── SECTIONS ─────────────────────────────────────────────────────────────
      let sections = mom.sections;
      if (typeof sections === 'string') {
        try { sections = JSON.parse(sections); } catch (e) {}
      }

      // Helper: render a section heading + content block
      const renderSection = (headingText, rawContent) => {
        if (doc.y > 720) { doc.addPage(); doc.y = 50; }

        // Section heading — full width from LEFT margin
        doc.fillColor('#1e3a8a')
           .fontSize(11)
           .font('Helvetica-Bold')
           .text(sanitizePdfText(headingText), LEFT, doc.y, { width: WIDTH });
        doc.moveDown(0.3);

        // Content — clean bullet lines, always from LEFT margin
        const plainText = (rawContent || 'Nil')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/p>/gi, '\n')
          .replace(/<\/div>/gi, '\n')
          .replace(/<[^>]*>/g, '')
          .replace(/&nbsp;/g, ' ')
          .trim();

        const lines = plainText.split('\n').map(l => l.trim());
        doc.fillColor('#111827').fontSize(10).font('Helvetica');

        for (const line of lines) {
          if (!line) { doc.moveDown(0.25); continue; }
          if (doc.y > 730) { doc.addPage(); doc.y = 50; }
          doc.text(sanitizePdfText(line), LEFT, doc.y, { width: WIDTH });
        }
        doc.moveDown(1);
      };

      if (Array.isArray(sections) && sections.length > 0) {
        for (const sect of sections) {
          if (sect.visible === false) continue;
          const headingText = sect.romeral || (sect.label ? sect.label.toUpperCase() : (sect.id || '').toUpperCase());
          renderSection(headingText, sect.content);
        }
      } else {
        renderSection('AGENDA', meeting.agenda || 'No agenda provided.');
        if (mom.summary) renderSection('EXECUTIVE SUMMARY', mom.summary);
      }

      // ── SIGNATURES BLOCK ─────────────────────────────────────────────────────
      if (doc.y > 650) { doc.addPage(); doc.y = 50; }
      doc.y += 10;

      doc.moveTo(LEFT, doc.y).lineTo(RIGHT, doc.y).strokeColor('#cccccc').lineWidth(0.8).stroke();
      doc.y += 12;

      doc.fillColor('#1e3a8a').fontSize(11).font('Helvetica-Bold')
         .text('SIGNATURES', LEFT, doc.y, { width: WIDTH, align: 'center' });
      doc.y += 20;

      const sigY     = doc.y;
      const sigW     = 140;
      const sigGap   = 30;
      const sig1X    = LEFT;
      const sig2X    = LEFT + sigW + sigGap;
      const sig3X    = LEFT + (sigW + sigGap) * 2;

      [
        { x: sig1X, label: 'Faculty / Recorder', val: mom.faculty_signature   || 'Not Signed' },
        { x: sig2X, label: 'HOD Approval',        val: mom.hod_signature      || 'Not Signed' },
        { x: sig3X, label: 'Principal Sign-off',   val: mom.principal_signature || 'Not Signed' },
      ].forEach(sig => {
        doc.moveTo(sig.x, sigY + 30).lineTo(sig.x + sigW, sigY + 30).strokeColor('#9ca3af').lineWidth(1).stroke();
        doc.fillColor('#1f2937').fontSize(8).font('Helvetica-Bold')
           .text(sig.label, sig.x, sigY + 33, { width: sigW });
        doc.fillColor('#6b7280').fontSize(8).font('Helvetica-Oblique')
           .text(sanitizePdfText(sig.val), sig.x, sigY + 45, { width: sigW });
      });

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
            This is an automated institutional notification from the MCC VEMS & MoM portal.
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
            This is an automated institutional notification from the MCC VEMS & MoM portal.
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

  // Formulate Sections array
  const docChildren = [
    new Paragraph({
      text: "MADRAS CHRISTIAN COLLEGE (AUTONOMOUS)",
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
    }),
    new Paragraph({
      text: "Department of Botany",
      heading: HeadingLevel.HEADING_2,
      alignment: AlignmentType.CENTER,
    }),
    new Paragraph({
      text: "MINUTES OF FACULTY MEETING",
      heading: HeadingLevel.HEADING_3,
      alignment: AlignmentType.CENTER,
    }),
    new Paragraph({ text: "" }), // Space
    
    // Meeting metadata list
    new Paragraph({
      children: [
        new TextRun({ text: "Meeting Title: ", bold: true }),
        new TextRun(meeting.title || 'N/A'),
      ]
    }),
    new Paragraph({
      children: [
        new TextRun({ text: "Date & Time: ", bold: true }),
        new TextRun(`${meeting.date || ''} at ${meeting.time || meeting.start_time || ''}`),
      ]
    }),
    new Paragraph({
      children: [
        new TextRun({ text: "Organizer: ", bold: true }),
        new TextRun(meeting.organizer_name || 'N/A'),
      ]
    }),
    new Paragraph({
      children: [
        new TextRun({ text: "Venue/Link: ", bold: true }),
        new TextRun(meeting.venue || 'Zoom'),
      ]
    }),
    new Paragraph({
      children: [
        new TextRun({ text: "Department: ", bold: true }),
        new TextRun(meeting.department_name || 'CS Department'),
      ]
    }),
    new Paragraph({
      children: [
        new TextRun({ text: "Status: ", bold: true }),
        new TextRun(mom.status || 'Draft'),
      ]
    }),
    new Paragraph({ text: "" }),
  ];

  let sections = mom.sections;
  if (typeof sections === 'string') {
    try { sections = JSON.parse(sections); } catch (e) {}
  }

  if (Array.isArray(sections) && sections.length > 0) {
    for (const sect of sections) {
      if (sect.visible === false) continue;
      
      docChildren.push(new Paragraph({
        text: sect.romeral || sect.label || '',
        heading: HeadingLevel.HEADING_2,
      }));
      
      const plainText = (sect.content || 'Not discussed during this meeting.')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n')
        .replace(/<\/div>/gi, '\n')
        .replace(/<[^>]*>/g, '') // Strip remaining HTML tags
        .replace(/&nbsp;/g, ' ')
        .trim();
        
      const lines = plainText.split('\n');
      for (const line of lines) {
        if (line.trim()) {
          docChildren.push(new Paragraph({
            text: line.trim()
          }));
        }
      }
      docChildren.push(new Paragraph({ text: "" }));
    }
  } else {
    // Fallback if no sections
    docChildren.push(new Paragraph({ text: "Executive Summary", heading: HeadingLevel.HEADING_2 }));
    docChildren.push(new Paragraph({ text: mom.summary || "No summary available." }));
    docChildren.push(new Paragraph({ text: "" }));

    if (mom.agenda_discussion) {
      docChildren.push(new Paragraph({ text: "Agenda & Discussions", heading: HeadingLevel.HEADING_2 }));
      let agendaArr = mom.agenda_discussion;
      if (typeof agendaArr === 'string') {
        try { agendaArr = JSON.parse(agendaArr); } catch (e) {}
      }
      if (Array.isArray(agendaArr)) {
        for (const item of agendaArr) {
          docChildren.push(new Paragraph({
            children: [
              new TextRun({ text: `Agenda: ${item.agenda || ''}\n`, bold: true }),
              new TextRun(item.discussion || ''),
            ]
          }));
        }
      }
      docChildren.push(new Paragraph({ text: "" }));
    }

    // Decisions Resolved
    if (mom.decisions && mom.decisions.length > 0) {
      docChildren.push(new Paragraph({ text: "Decisions Resolved", heading: HeadingLevel.HEADING_2 }));
      for (const dec of mom.decisions) {
        docChildren.push(new Paragraph({
          children: [
            new TextRun({ text: "✓ ", bold: true, color: "047857" }),
            new TextRun(dec),
          ]
        }));
      }
      docChildren.push(new Paragraph({ text: "" }));
    }

    // Action Items Table
    if (mom.action_items && mom.action_items.length > 0) {
      docChildren.push(new Paragraph({ text: "Action Items Tracker", heading: HeadingLevel.HEADING_2 }));

      const tableRows = [
        new TableRow({
          children: [
            new TableCell({ children: [new Paragraph({ text: "Action Task / Deliverable", bold: true })], width: { size: 50, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [new Paragraph({ text: "Responsible", bold: true })], width: { size: 25, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [new Paragraph({ text: "Deadline", bold: true })], width: { size: 15, type: WidthType.PERCENTAGE } }),
            new TableCell({ children: [new Paragraph({ text: "Status", bold: true })], width: { size: 10, type: WidthType.PERCENTAGE } }),
          ],
        }),
      ];

      for (const act of mom.action_items) {
        tableRows.push(
          new TableRow({
            children: [
              new TableCell({ children: [new Paragraph(act.task || '')] }),
              new TableCell({ children: [new Paragraph(act.responsible_person || 'N/A')] }),
              new TableCell({ children: [new Paragraph(act.deadline || 'N/A')] }),
              new TableCell({ children: [new Paragraph(act.status || 'Pending')] }),
            ],
          })
        );
      }

      docChildren.push(
        new Table({
          rows: tableRows,
          width: { size: 100, type: WidthType.PERCENTAGE },
        })
      );
      docChildren.push(new Paragraph({ text: "" }));
    }

    // Recommendations & Benediction
    if (mom.recommendations) {
      docChildren.push(new Paragraph({ text: "Recommendations / Key Remarks", heading: HeadingLevel.HEADING_2 }));
      docChildren.push(new Paragraph({ text: mom.recommendations }));
      docChildren.push(new Paragraph({ text: "" }));
    }

    if (mom.benediction) {
      docChildren.push(new Paragraph({ text: "Benediction / Adjournment notes", heading: HeadingLevel.HEADING_2 }));
      docChildren.push(new Paragraph({ text: mom.benediction, italics: true }));
      docChildren.push(new Paragraph({ text: "" }));
    }

    // Signatures
    docChildren.push(new Paragraph({ text: "Approvals & Signatures", heading: HeadingLevel.HEADING_2 }));
    docChildren.push(new Paragraph({ text: "" }));
    docChildren.push(new Paragraph({
      children: [
        new TextRun({ text: "Faculty Recorder: ", bold: true }),
        new TextRun({ text: mom.faculty_signature || "Not Signed", italics: true }),
        new TextRun({ text: "   |   HOD Approval: ", bold: true }),
        new TextRun({ text: mom.hod_signature || "Not Signed", italics: true }),
        new TextRun({ text: "   |   Principal Sign-off: ", bold: true }),
        new TextRun({ text: mom.principal_signature || "Not Signed", italics: true }),
      ],
    }));
  }

  // Create DOCX Document object
  const doc = new Document({
    sections: [{
      properties: {},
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
