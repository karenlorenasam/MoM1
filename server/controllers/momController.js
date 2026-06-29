const db = require('../config/db');
const aiService = require('../services/aiService');
const { createNotificationHelper } = require('./notificationController');
const { OpenAI } = require('openai');

const parseMomJsonFields = (mom) => {
  if (!mom) return mom;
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
  if (typeof mom.detected_speakers === 'string') {
    try { mom.detected_speakers = JSON.parse(mom.detected_speakers); } catch (e) {}
  }
  if (mom.detected_speakers) {
    mom.participants = mom.detected_speakers;
  }
  return mom;
};

const replaceText = (text, oldName, newName) => {
  if (!text || typeof text !== 'string') return text;
  if (!oldName || !newName || oldName === newName) return text;
  const escapedOld = oldName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
  const regex = new RegExp(escapedOld, 'g');
  return text.replace(regex, newName);
};

const applyMappingToField = (field, mappingsList) => {
  if (!field) return field;
  if (typeof field === 'string') {
    let res = field;
    for (const { oldName, newName } of mappingsList) {
      res = replaceText(res, oldName, newName);
    }
    return res;
  }
  if (Array.isArray(field)) {
    return field.map(item => applyMappingToField(item, mappingsList));
  }
  if (typeof field === 'object') {
    const res = {};
    for (const [k, v] of Object.entries(field)) {
      res[k] = applyMappingToField(v, mappingsList);
    }
    return res;
  }
  return field;
};

// GET /api/mom/:meetingId
const getMomByMeetingId = async (req, res) => {
  try {
    const { meetingId } = req.params;

    const result = await db.query(
      'SELECT * FROM minutes_of_meeting WHERE meeting_id = $1',
      [meetingId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'MoM not generated yet for this meeting.' });
    }

    res.json(parseMomJsonFields(result.rows[0]));
  } catch (error) {
    console.error('Error in getMomByMeetingId:', error);
    res.status(500).json({ message: 'Error retrieving MoM.', error: error.message });
  }
};

const generateMomInternal = async (meetingId, activeOpenAI = null, suggestedMapping = null) => {
  // Fetch meeting details
  const meetingResult = await db.query('SELECT * FROM meetings WHERE id = $1', [meetingId]);
  if (meetingResult.rows.length === 0) {
    throw new Error('Meeting not found.');
  }
  const meeting = meetingResult.rows[0];
  
  // Reverted: Do not apply suggestedMapping to transcripts in database before generation.
  // Keep Speaker placeholders until mapping is confirmed by clicking Done.

  // Fetch transcripts
  const transcriptsResult = await db.query(
    'SELECT * FROM transcripts WHERE meeting_id = $1 ORDER BY relative_time ASC, id ASC',
    [meetingId]
  );

  if (transcriptsResult.rows.length === 0) {
    throw new Error('Cannot generate MoM. No transcripts exist for this meeting.');
  }
  console.log('[AI Trace] Transcript retrieved successfully.');

  // Fetch meeting notes
  const notesResult = await db.query('SELECT content FROM meeting_notes WHERE meeting_id = $1', [meetingId]);
  const notes = notesResult.rows.length > 0 ? notesResult.rows[0].content : '';

  // Fetch participants
  const participantsResult = await db.query('SELECT * FROM participants WHERE meeting_id = $1', [meetingId]);
  const participants = participantsResult.rows;

  // Fetch selected template
  let template = null;
  const templateId = meeting.template_id;
  if (templateId) {
    if (templateId === 'mcc-faculty-default') {
      template = {
        id: 'mcc-faculty-default',
        name: 'MCC Faculty Meeting (Default)',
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
    } else if (templateId === 'academic') {
      template = {
        id: 'academic',
        name: 'Academic Senate Format',
        sections: [
          { id: 'members', label: 'Members Present', romeral: 'MEMBERS PRESENT', content: '', visible: true },
          { id: 'prayer', label: 'Prayer', romeral: 'I PRAYER', content: '', visible: true },
          { id: 'welcome', label: 'Welcome', romeral: 'II WELCOME AND GREETINGS', content: '', visible: true },
          { id: 'business', label: 'Curriculum Revision', romeral: 'III CURRICULUM REVISION', content: '', visible: true },
          { id: 'agenda', label: 'Accreditation', romeral: 'IV ACCREDITATION STATUS', content: '', visible: true },
          { id: 'signatures', label: 'Signatures', romeral: 'SIGNATURE', content: '', visible: true }
        ]
      };
    } else if (templateId === 'executive') {
      template = {
        id: 'executive',
        name: 'Executive Summary Only',
        sections: [
          { id: 'summary', label: 'Executive Summary', romeral: 'EXECUTIVE SUMMARY', content: '', visible: true },
          { id: 'resolutions', label: 'Key Resolutions', romeral: 'KEY RESOLUTIONS', content: '', visible: true }
        ]
      };
    } else {
      const templateResult = await db.query('SELECT * FROM templates WHERE id = $1', [templateId]);
      if (templateResult.rows.length > 0) {
        template = templateResult.rows[0];
      }
    }
  }
  console.log('[AI Trace] Selected template retrieved successfully.');

  // Call AI Summarization service with all retrieved context
  console.log("USING generateStructuredMoM()");
  const momData = await aiService.generateStructuredMoM(meeting, transcriptsResult.rows, notes, participants, template, activeOpenAI);

  // Format action items to ensure they contain unique IDs and Pending status
  let actionItemsArray = momData.actionItems || momData.action_items || [];
  if (actionItemsArray && Array.isArray(actionItemsArray)) {
    actionItemsArray = actionItemsArray.map((item, idx) => ({
      id: item.id || `item_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
      status: item.status || 'Pending',
      task: item.task || '',
      responsible_person: item.responsible_person || item.responsiblePerson || '',
      deadline: item.deadline || ''
    }));
  }
  momData.action_items = actionItemsArray;
  momData.actionItems = actionItemsArray;

  // Structure template sections based on generated text contents
  let sectionsJson = null;
  let summaryText = momData.summary || '';
  
  let templateSections = [];
  if (template && template.sections) {
    try {
      templateSections = typeof template.sections === 'string' ? JSON.parse(template.sections) : template.sections;
    } catch (e) {
      console.error('Error parsing sections for generated minutes:', e);
    }
  }

  const sectionMap = new Map(
    (momData.sections || []).map(s => [s.id, s.content])
  );

  const expectedIds = templateSections.map(s => s.id);
  const returnedIds = (momData.sections || []).map(s => s.id);
  const missingIds = expectedIds.filter(id => !returnedIds.includes(id));
  console.log('Expected IDs:', expectedIds);
  console.log('Returned IDs:', returnedIds);
  console.log('Missing IDs:', missingIds);

  if (sectionMap.has('summary')) {
    summaryText = sectionMap.get('summary');
  } else if (sectionMap.has('executive')) {
    summaryText = sectionMap.get('executive');
  }

  if (Array.isArray(templateSections) && templateSections.length > 0) {
    sectionsJson = templateSections.map(sect => {
      let content = sectionMap.get(sect.id) || sect.content || '';
      // Fallback for members or attendance if empty/missing
      if ((sect.id === 'members' || sect.id === 'attendance') && !content) {
        const toTitleCase = (str) => str.replace(/\b\w/g, ch => ch.toUpperCase());
        const GENERIC_PLACEHOLDERS = ['participant', 'participants', 'unknown', 'n/a'];
        const uniqueSpeakers = [...new Set(transcriptsResult.rows.map(t => t.speaker_name).filter(Boolean))]
          .filter(name => !GENERIC_PLACEHOLDERS.includes(name.trim().toLowerCase()))
          .map(name => toTitleCase(name.trim()));
        content = `Number of members present: ${uniqueSpeakers.length}\n\n` + uniqueSpeakers.map(name => `• ${name}`).join('\n');
      }
      return {
        ...sect,
        content
      };
    });
  }

  const templateSectionIds = expectedIds;
  const returnedSectionIds = returnedIds;
  const sections = sectionsJson;
  console.log("Expected IDs:", templateSectionIds);
  console.log("Returned IDs:", returnedSectionIds);
  console.log("Mapped Sections:", sections);

  // Construct generatedContent programmatically if not present
  let generatedContent = momData.generatedContent || '';
  if (!generatedContent && sectionsJson) {
    generatedContent = sectionsJson.map(sect => {
      const heading = sect.romeral || sect.label || sect.id;
      return `${heading}:\n${sect.content || ''}`;
    }).join('\n\n');
  }

  // Save MoM to database (Upsert) asynchronously in the background
  const performSave = async () => {
    const checkResult = await db.query('SELECT id FROM minutes_of_meeting WHERE meeting_id = $1', [meetingId]);
    const mappingVal = suggestedMapping ? JSON.stringify(suggestedMapping) : null;
    const participantsVal = JSON.stringify(momData.participants || []);
    if (checkResult.rows.length > 0) {
      // Update
      await db.query(
        `UPDATE minutes_of_meeting 
         SET summary = $1, 
             agenda_discussion = $2, 
             decisions = $3, 
             action_items = $4,
             sections = $5,
             recommendations = $6,
             benediction = $7,
             template_id = $8,
             speaker_mapping = COALESCE($9, speaker_mapping),
             detected_speakers = $10,
             updated_at = CURRENT_TIMESTAMP
         WHERE meeting_id = $11`,
        [
          summaryText, 
          momData.agenda_discussion || [], 
          momData.decisions || [], 
          actionItemsArray, 
          sectionsJson,
          momData.recommendations || null,
          momData.benediction || null,
          templateId || null,
          mappingVal,
          participantsVal,
          meetingId
        ]
      );
    } else {
      // Insert
      await db.query(
        `INSERT INTO minutes_of_meeting (meeting_id, summary, agenda_discussion, decisions, action_items, sections, recommendations, benediction, template_id, status, speaker_mapping, detected_speakers) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          meetingId, 
          summaryText, 
          momData.agenda_discussion || [], 
          momData.decisions || [], 
          actionItemsArray, 
          sectionsJson,
          momData.recommendations || null,
          momData.benediction || null,
          templateId || null,
          'Draft',
          mappingVal,
          participantsVal
        ]
      );
    }

    // Also update the meeting status to completed if not already
    await db.query('UPDATE meetings SET status = $1 WHERE id = $2', ['Completed', meetingId]);
  };

  performSave().catch(err => {
    console.error('[AI Trace] Background database save failed:', err.message);
  });

  const minutesResult = {
    // Existing fields for backward compatibility
    meeting_id: meetingId,
    summary: summaryText,
    agenda_discussion: momData.agenda_discussion || [],
    decisions: momData.decisions || [],
    action_items: actionItemsArray,
    sections: sectionsJson,
    recommendations: momData.recommendations || null,
    benediction: momData.benediction || null,
    template_id: templateId || null,
    status: 'Draft',
    speaker_mapping: suggestedMapping || null,
    detected_speakers: momData.participants || [],

    // New required fields
    templateId: templateId || null,
    generatedContent: generatedContent,
    actionItems: actionItemsArray,
    decisions: momData.decisions || [],
    summary: summaryText,
    membersPresent: momData.membersPresent,
    signatures: momData.signatures,
    participants: momData.participants || []
  };

  console.log('[AI Trace] Minutes generated successfully.');
  return parseMomJsonFields(minutesResult);
};

// POST /api/mom/:meetingId/generate
const generateMom = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { templateId } = req.body || {};

    if (templateId) {
      await db.query('UPDATE meetings SET template_id = $1 WHERE id = $2', [templateId, meetingId]);
      await db.query('UPDATE minutes_of_meeting SET template_id = $1 WHERE meeting_id = $2', [templateId, meetingId]);
    }
    
    // Setup OpenAI client dynamically based on user header or env
    const userKey = req.headers['x-openai-api-key'] || req.headers['X-OpenAI-API-Key'] || req.headers['x-openai-api-key'.toLowerCase()];
    let activeOpenAI = null;
    if (userKey && !userKey.startsWith('AIzaSy')) {
      activeOpenAI = new OpenAI({
        apiKey: userKey
      });
    }
    
    const mom = await generateMomInternal(meetingId, activeOpenAI);
    res.json(mom);
  } catch (error) {
    console.error('Error in generateMom:', error);
    res.status(500).json({ message: 'Error generating MoM using AI.', error: error.message });
  }
};

// PUT /api/mom/:meetingId
const updateMom = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { 
      summary, 
      agenda_discussion, 
      decisions, 
      action_items, 
      status, 
      faculty_signature, 
      hod_signature,
      principal_signature,
      template_id,
      sections,
      recommendations,
      benediction,
      speaker_mapping
    } = req.body;

    // Fetch existing MoM to compare status and title for notifications
    const existingResult = await db.query(
      `SELECT m.status as old_status, mt.title 
       FROM minutes_of_meeting m 
       JOIN meetings mt ON m.meeting_id = mt.id 
       WHERE m.meeting_id = $1`, 
      [meetingId]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({ message: 'MoM not found.' });
    }

    const { old_status, title } = existingResult.rows[0];

    // Format action items if they are provided
    let formattedActionItems = action_items;
    if (action_items && Array.isArray(action_items)) {
      formattedActionItems = action_items.map((item, idx) => ({
        id: item.id || `item_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
        status: item.status || 'Pending',
        task: item.task || '',
        responsible_person: item.responsible_person || '',
        deadline: item.deadline || ''
      }));
    }

    const result = await db.query(
      `UPDATE minutes_of_meeting 
       SET summary = COALESCE($1, summary), 
           agenda_discussion = COALESCE($2, agenda_discussion), 
           decisions = COALESCE($3, decisions), 
           action_items = COALESCE($4, action_items), 
           status = COALESCE($5, status),
           faculty_signature = COALESCE($6, faculty_signature),
           hod_signature = COALESCE($7, hod_signature),
           principal_signature = COALESCE($8, principal_signature),
           template_id = COALESCE($9, template_id),
           sections = COALESCE($10, sections),
           recommendations = COALESCE($11, recommendations),
           benediction = COALESCE($12, benediction),
           speaker_mapping = COALESCE($13, speaker_mapping),
           updated_at = CURRENT_TIMESTAMP
       WHERE meeting_id = $14 RETURNING *`,
      [
        summary, 
        agenda_discussion, 
        decisions, 
        formattedActionItems, 
        status, 
        faculty_signature, 
        hod_signature, 
        principal_signature,
        template_id,
        sections,
        recommendations,
        benediction,
        speaker_mapping ? (typeof speaker_mapping === 'object' ? JSON.stringify(speaker_mapping) : speaker_mapping) : null,
        meetingId
      ]
    );

    // Send notifications if status changed
    if (status && status !== old_status) {
      await sendStatusNotifications(meetingId, old_status, status, title);
    }

    res.json(parseMomJsonFields(result.rows[0]));
  } catch (error) {
    console.error('Error in updateMom:', error);
    res.status(500).json({ message: 'Error updating MoM.', error: error.message });
  }
};

// GET /api/mom/:meetingId/transcript
const getTranscripts = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const result = await db.query(
      'SELECT * FROM transcripts WHERE meeting_id = $1 ORDER BY relative_time ASC, id ASC',
      [meetingId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error in getTranscripts:', error);
    res.status(500).json({ message: 'Error fetching transcripts.', error: error.message });
  }
};

// PUT /api/mom/:meetingId/transcript/:lineId
const updateTranscriptLine = async (req, res) => {
  try {
    const { lineId } = req.params;
    const { text, speaker_name, speaker_zoom_id } = req.body;

    const result = await db.query(
      `UPDATE transcripts 
       SET text = COALESCE($1, text), 
           speaker_name = COALESCE($2, speaker_name),
           speaker_zoom_id = COALESCE($3, speaker_zoom_id)
       WHERE id = $4 RETURNING *`,
      [text, speaker_name, speaker_zoom_id, lineId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Transcript line not found.' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error in updateTranscriptLine:', error);
    res.status(500).json({ message: 'Error updating transcript line.', error: error.message });
  }
};

// POST /api/mom/:meetingId/transcript
const addTranscriptLine = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { speaker_name, speaker_zoom_id, text, relative_time } = req.body;

    if (!speaker_name || !text) {
      return res.status(400).json({ message: 'Speaker name and text are required.' });
    }

    const result = await db.query(
      `INSERT INTO transcripts (meeting_id, speaker_name, speaker_zoom_id, text, relative_time) 
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [meetingId, speaker_name, speaker_zoom_id || 'manual_entry', text, relative_time || '00:00:00']
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error in addTranscriptLine:', error);
    res.status(500).json({ message: 'Error adding transcript line.', error: error.message });
  }
};

const sendStatusNotifications = async (meetingId, oldStatus, newStatus, meetingTitle) => {
  if (oldStatus === newStatus || !newStatus) return;

  try {
    if (newStatus === 'Pending HOD Approval') {
      const HODs = await db.query("SELECT id FROM users WHERE role = 'HOD'");
      for (const hod of HODs.rows) {
        await createNotificationHelper(
          hod.id,
          'MoM Pending HOD Approval',
          `The Minutes of Meeting for "${meetingTitle}" is ready and pending your approval.`
        );
      }
    } else if (newStatus === 'Pending Principal Approval') {
      const Principals = await db.query("SELECT id FROM users WHERE role = 'Principal'");
      for (const p of Principals.rows) {
        await createNotificationHelper(
          p.id,
          'MoM Pending Principal Approval',
          `The Minutes of Meeting for "${meetingTitle}" has been signed by the HOD and is pending your final sign-off.`
        );
      }
    } else if (newStatus === 'Approved') {
      // Notify meeting owner and participants
      const meeting = await db.query("SELECT created_by FROM meetings WHERE id = $1", [meetingId]);
      const participants = await db.query("SELECT email FROM participants WHERE meeting_id = $1", [meetingId]);
      
      const notifyUsers = [];
      if (meeting.rows.length > 0) notifyUsers.push(meeting.rows[0].created_by);

      if (participants.rows.length > 0) {
        const emails = participants.rows.map(p => p.email).filter(Boolean);
        if (emails.length > 0) {
          const placeholders = emails.map((_, i) => `$${i + 1}`).join(',');
          const usersRes = await db.query(`SELECT id FROM users WHERE email IN (${placeholders})`, emails);
          usersRes.rows.forEach(u => notifyUsers.push(u.id));
        }
      }

      const uniqueUserIds = [...new Set(notifyUsers)];
      for (const uid of uniqueUserIds) {
        await createNotificationHelper(
          uid,
          'MoM Approved',
          `The Minutes of Meeting for "${meetingTitle}" has been fully approved and signed.`
        );
      }
    }
  } catch (err) {
    console.error('Error sending status notifications:', err.message);
  }
};

// GET /api/mom/:meetingId/comments
const getComments = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const result = await db.query(
      'SELECT * FROM mom_comments WHERE meeting_id = $1 ORDER BY created_at ASC',
      [meetingId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error in getComments:', error);
    res.status(500).json({ message: 'Error retrieving comments.', error: error.message });
  }
};

// POST /api/mom/:meetingId/comments
const addComment = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { comment } = req.body;
    const user = req.user;

    if (!comment) {
      return res.status(400).json({ message: 'Comment text is required.' });
    }

    const result = await db.query(
      `INSERT INTO mom_comments (meeting_id, user_id, user_name, user_role, comment)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [meetingId, user.id, user.name, user.role, comment]
    );

    // Notify meeting creator if reviewer commented
    const meeting = await db.query('SELECT title, created_by FROM meetings WHERE id = $1', [meetingId]);
    if (meeting.rows.length > 0 && meeting.rows[0].created_by !== user.id) {
      await createNotificationHelper(
        meeting.rows[0].created_by,
        'New Comment on MoM',
        `${user.name} (${user.role}) added a comment on your MoM for "${meeting.rows[0].title}": "${comment.substring(0, 50)}${comment.length > 50 ? '...' : ''}"`
      );
    }

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error in addComment:', error);
    res.status(500).json({ message: 'Error adding comment.', error: error.message });
  }
};

// PUT /api/mom/:meetingId/action-items/:itemId
const updateActionItemStatus = async (req, res) => {
  try {
    const { meetingId, itemId } = req.params;
    const { status } = req.body; // 'Pending' | 'In Progress' | 'Completed'

    if (!status) {
      return res.status(400).json({ message: 'Status is required.' });
    }

    const checkResult = await db.query('SELECT action_items FROM minutes_of_meeting WHERE meeting_id = $1', [meetingId]);
    if (checkResult.rows.length === 0) {
      return res.status(404).json({ message: 'MoM not found.' });
    }

    let actionItems = checkResult.rows[0].action_items;
    
    if (typeof actionItems === 'string') {
      try { actionItems = JSON.parse(actionItems); } catch (e) {}
    }

    if (!Array.isArray(actionItems)) {
      return res.status(400).json({ message: 'Action items format is invalid.' });
    }

    let itemFound = false;
    const updatedActionItems = actionItems.map(item => {
      if (item.id === itemId) {
        itemFound = true;
        return { ...item, status };
      }
      return item;
    });

    if (!itemFound) {
      return res.status(404).json({ message: 'Action item not found.' });
    }

    const result = await db.query(
      `UPDATE minutes_of_meeting
       SET action_items = $1, updated_at = CURRENT_TIMESTAMP
       WHERE meeting_id = $2 RETURNING *`,
      [updatedActionItems, meetingId]
    );

    res.json(parseMomJsonFields(result.rows[0]));
  } catch (error) {
    console.error('Error in updateActionItemStatus:', error);
    res.status(500).json({ message: 'Error updating action item status.', error: error.message });
  }
};

// POST /api/mom/generate
const generateMomFromBody = async (req, res) => {
  try {
    const { meetingId, templateId } = req.body;
    if (!meetingId) {
      return res.status(400).json({ message: 'meetingId is required.' });
    }

    // Set templateId on the meeting if provided in the body
    if (templateId) {
      await db.query('UPDATE meetings SET template_id = $1 WHERE id = $2', [templateId, meetingId]);
      // Also update in minutes_of_meeting if it exists
      await db.query('UPDATE minutes_of_meeting SET template_id = $1 WHERE meeting_id = $2', [templateId, meetingId]);
    }

    const userKey = req.headers['x-openai-api-key'] || req.headers['X-OpenAI-API-Key'];
    let activeOpenAI = null;
    if (userKey && !userKey.startsWith('AIzaSy')) {
      activeOpenAI = new OpenAI({
        apiKey: userKey
      });
    }

    const mom = await generateMomInternal(meetingId, activeOpenAI);
    res.json(mom);
  } catch (error) {
    console.error('Error in generateMomFromBody:', error);
    res.status(500).json({ message: 'Error generating MoM.', error: error.message });
  }
};

const applySpeakerMapping = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { speakerMapping } = req.body; // {"Speaker 1": {"name": "Dr. Joyce", ...} or {"Speaker 1": "Dr. Joyce"}
    
    if (!meetingId) {
      return res.status(400).json({ message: 'meetingId is required.' });
    }
    
    // Normalize mapping
    const normalizedMapping = {};
    for (const [key, val] of Object.entries(speakerMapping || {})) {
      if (val && typeof val === 'object') {
        normalizedMapping[key] = val.name || '';
      } else {
        normalizedMapping[key] = val || '';
      }
    }

    console.log(`[Apply Speaker Mapping] Normalized mapping:`, JSON.stringify(normalizedMapping));

    // Fetch existing MoM record
    const momResult = await db.query(
      'SELECT * FROM minutes_of_meeting WHERE meeting_id = $1',
      [meetingId]
    );
    if (momResult.rows.length === 0) {
      return res.status(404).json({ message: 'MoM not generated yet for this meeting.' });
    }
    const existingMom = parseMomJsonFields(momResult.rows[0]);

    // Load previous mappings
    const prevMappingRaw = existingMom.speaker_mapping || {};
    const prevMapping = {};
    for (const [key, val] of Object.entries(prevMappingRaw)) {
      if (val && typeof val === 'object') {
        prevMapping[key] = val.name || '';
      } else {
        prevMapping[key] = val || '';
      }
    }

    // 1. Update transcripts table & build mapping list
    const mappingsList = [];
    const isGenericName = (name) => {
      const n = name.trim().toLowerCase();
      return !n || n === 'participant' || n === 'participants' || n === 'unknown' || n === 'n/a';
    };
    for (const [placeholder, newName] of Object.entries(normalizedMapping)) {
      const oldName = prevMapping[placeholder] || placeholder;
      const targetNewName = newName ? newName.trim() : '';

      if (targetNewName && !isGenericName(targetNewName)) {
        // Update database transcripts
        if (oldName !== targetNewName) {
          await db.query(
            'UPDATE transcripts SET speaker_name = $1 WHERE meeting_id = $2 AND speaker_name = $3',
            [targetNewName, meetingId, oldName]
          );
        }
        if (placeholder !== targetNewName) {
          await db.query(
            'UPDATE transcripts SET speaker_name = $1 WHERE meeting_id = $2 AND speaker_name = $3',
            [targetNewName, meetingId, placeholder]
          );
        }

        mappingsList.push({
          oldName: oldName,
          newName: targetNewName
        });
        
        // Also map placeholder if it is still used in any text
        if (placeholder !== oldName) {
          mappingsList.push({
            oldName: placeholder,
            newName: targetNewName
          });
        }
      }
    }

    // Sort mapping replacements by oldName length descending to avoid substring conflicts
    mappingsList.sort((a, b) => b.oldName.length - a.oldName.length);

    console.log(`[Apply Speaker Mapping] Replacements list:`, JSON.stringify(mappingsList));

    // 2. Perform global string replacements on existing MoM text fields
    let summaryText = applyMappingToField(existingMom.summary || '', mappingsList);
    let agendaDiscussion = applyMappingToField(existingMom.agenda_discussion || [], mappingsList);
    let decisions = applyMappingToField(existingMom.decisions || [], mappingsList);
    let actionItems = applyMappingToField(existingMom.action_items || [], mappingsList);
    let sectionsJson = applyMappingToField(existingMom.sections || [], mappingsList);
    let facultySignature = applyMappingToField(existingMom.faculty_signature || '', mappingsList);
    let hodSignature = applyMappingToField(existingMom.hod_signature || '', mappingsList);
    let principalSignature = applyMappingToField(existingMom.principal_signature || '', mappingsList);
    let recommendations = applyMappingToField(existingMom.recommendations || null, mappingsList);
    let benediction = applyMappingToField(existingMom.benediction || null, mappingsList);

    // 3. Extract updated unique speakers from transcripts to update participants array and members list
    const transcriptsResult = await db.query(
      'SELECT speaker_name FROM transcripts WHERE meeting_id = $1 ORDER BY relative_time ASC, id ASC',
      [meetingId]
    );
    const toTitleCase = (str) => str.replace(/\b\w/g, ch => ch.toUpperCase());
    const GENERIC_PLACEHOLDERS = ['participant', 'participants', 'unknown', 'n/a'];
    const uniqueSpeakers = transcriptsResult.rows.map(r => r.speaker_name).filter(Boolean)
      .filter(name => !GENERIC_PLACEHOLDERS.includes(name.trim().toLowerCase()))
      .map(name => toTitleCase(name.trim()));
    // Deduplicate after title-casing
    const uniqueSpeakersDeduped = [...new Set(uniqueSpeakers)];
    const speakerCount = uniqueSpeakersDeduped.length;

    // Dynamically rebuild members and signatures sections content
    const membersContent = `Number of members present: ${speakerCount}\n\n` + (uniqueSpeakersDeduped.length > 0 
      ? uniqueSpeakersDeduped.map(name => `• ${name}`).join('\n') 
      : 'Nil');

    const signatureList = uniqueSpeakersDeduped.length > 0 ? uniqueSpeakersDeduped : ['Speaker 1'];
    const signaturesContent = signatureList.join('\n\n');

    if (Array.isArray(sectionsJson)) {
      sectionsJson = sectionsJson.map(sect => {
        if (sect.id === 'members' || sect.id === 'attendance') {
          return { ...sect, content: membersContent };
        }
        if (sect.id === 'signatures' || sect.id === 'signatures-block') {
          return { ...sect, content: signaturesContent };
        }
        return sect;
      });
    }

    // Rebuild generatedContent string
    let generatedContent = '';
    if (sectionsJson && Array.isArray(sectionsJson)) {
      generatedContent = sectionsJson.map(sect => {
        const heading = sect.romeral || sect.label || sect.id;
        return `${heading}:\n${sect.content || ''}`;
      }).join('\n\n');
    }

    // 4. Update the database record with mapped content
    await db.query(
      `UPDATE minutes_of_meeting 
       SET summary = $1, 
           agenda_discussion = $2, 
           decisions = $3, 
           action_items = $4,
           sections = $5,
           faculty_signature = $6,
           hod_signature = $7,
           principal_signature = $8,
           recommendations = $9,
           benediction = $10,
           speaker_mapping = $11,
           detected_speakers = $12,
           updated_at = CURRENT_TIMESTAMP
       WHERE meeting_id = $13`,
      [
        summaryText,
        JSON.stringify(agendaDiscussion),
        JSON.stringify(decisions),
        JSON.stringify(actionItems),
        JSON.stringify(sectionsJson),
        facultySignature || null,
        hodSignature || null,
        principalSignature || null,
        recommendations,
        benediction,
        JSON.stringify(speakerMapping),
        JSON.stringify(uniqueSpeakers),
        meetingId
      ]
    );

    const minutesResult = {
      meeting_id: meetingId,
      summary: summaryText,
      agenda_discussion: agendaDiscussion,
      decisions: decisions,
      action_items: actionItems,
      sections: sectionsJson,
      recommendations: recommendations,
      benediction: benediction,
      template_id: existingMom.template_id,
      status: existingMom.status || 'Draft',
      speaker_mapping: speakerMapping,
      detected_speakers: uniqueSpeakers,
      faculty_signature: facultySignature,
      hod_signature: hodSignature,
      principal_signature: principalSignature,

      // UI/Workspace fields
      templateId: existingMom.template_id,
      generatedContent: generatedContent,
      actionItems: actionItems,
      membersPresent: membersContent,
      signatures: signaturesContent,
      participants: uniqueSpeakers
    };

    res.json(parseMomJsonFields(minutesResult));
  } catch (error) {
    console.error('Error in applySpeakerMapping:', error);
    res.status(500).json({ message: 'Error applying speaker mapping.', error: error.message });
  }
};

module.exports = {
  getMomByMeetingId,
  generateMom,
  generateMomInternal,
  generateMomFromBody,
  updateMom,
  getTranscripts,
  updateTranscriptLine,
  addTranscriptLine,
  getComments,
  addComment,
  updateActionItemStatus,
  applySpeakerMapping
};
