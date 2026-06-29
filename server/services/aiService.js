const { OpenAI } = require('openai');
require('dotenv').config();

// ─── Global default client ──────────────────────────────────────────────────
let openai = null;
if (process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.startsWith('AIzaSy')) {
  openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
  });
}

// ─── Generate MoM using Gemini / OpenAI, or fall back to local summarizer ───
const generateStructuredMoM = async (meetingInfo, transcripts, notes = '', participants = [], template = null, activeOpenAI = null) => {

  // Build transcript text
  const transcriptText = transcripts
    .map(t => `${t.speaker_name || 'Speaker'}: ${t.text}`)
    .join('\n');

  console.log(`[DEBUG LOG] Transcript length (character count): ${transcriptText.length}`);
  console.log(`[DEBUG LOG] Transcript preview (first 500 characters):\n${transcriptText.substring(0, 500)}${transcriptText.length > 500 ? '...' : ''}`);

  // Build participant list text
  const participantListText = participants
    .map(p => `- ${p.name || p.displayName || 'Participant'} (${p.attendance_status || 'Present'})`)
    .join('\n');

  // ─── Parse visible template sections ───────────────────────────────────────
  let templateSections = [];
  if (template && template.sections) {
    try {
      const raw = typeof template.sections === 'string'
        ? JSON.parse(template.sections)
        : template.sections;
      if (Array.isArray(raw)) {
        templateSections = raw.filter(s => s.visible !== false);
      }
    } catch (e) {
      console.warn('[AI] Failed to parse template sections:', e.message);
    }
  }

  // If no template sections, default to basic MCC layout
  if (templateSections.length === 0) {
    templateSections = [
      { id: 'members', label: 'Members Present', romeral: 'MEMBERS PRESENT', content: '', visible: true },
      { id: 'prayer', label: 'Prayer', romeral: 'I PRAYER', content: '', visible: true },
      { id: 'welcome', label: 'Welcome and Greetings', romeral: 'II WELCOME AND GREETINGS', content: '', visible: true },
      { id: 'leave', label: 'Leave of Absence', romeral: 'III LEAVE OF ABSENCE', content: '', visible: true },
      { id: 'business', label: 'Business Arising from Minutes', romeral: 'IV BUSINESS ARISING FROM THE MINUTES', content: '', visible: true },
      { id: 'agenda', label: 'Agenda Discussion', romeral: 'V AGENDA', content: '', visible: true },
      { id: 'other', label: 'Any Other Points', romeral: 'ANY OTHER POINTS', content: '', visible: true },
      { id: 'signatures', label: 'Signatures Block', romeral: 'SIGNATURE', content: '', visible: true }
    ];
  }

  // Programmatic Members Present & Signatures (DO NOT use AI)
  // Helper: title-case a name (e.g. "ranjith kumar" → "Ranjith Kumar")
  const toTitleCase = (str) => str.replace(/\b\w/g, ch => ch.toUpperCase());
  // Generic placeholder names to exclude from Members Present
  const GENERIC_PLACEHOLDERS = ['participant', 'participants', 'unknown', 'n/a'];

  let uniqueSpeakers = [...new Set(transcripts.map(t => t.speaker_name || t.speaker).filter(Boolean))]
    .filter(name => !GENERIC_PLACEHOLDERS.includes(name.trim().toLowerCase()))
    .map(name => toTitleCase(name.trim()));

  if (uniqueSpeakers.length === 0) {
    uniqueSpeakers = ['Speaker 1', 'Speaker 2', 'Speaker 3'];
  }
  const speakerCount = uniqueSpeakers.length;

  console.log(`[DEBUG LOG] Number of detected speakers: ${speakerCount}`);
  console.log(`[DEBUG LOG] Detected speakers list:`, uniqueSpeakers);
  
  const membersPresent = `Number of members present: ${speakerCount}\n\n` + uniqueSpeakers.map(name => `• ${name}`).join('\n');

  const signatures = uniqueSpeakers.join('\n\n');

  // ─── Build the template block injected into the prompt ────────────────────
  const sectionLines = templateSections.map((s, i) => {
    const heading = s.romeral || s.label || s.id;
    return `  ${i + 1}. Section ID: "${s.id}"  |  Heading: "${heading}"`;
  }).join('\n');

  const templateBlock = `
SELECTED TEMPLATE: "${template?.name || 'Default Template'}"
You MUST populate ALL of the following sections inside the "sections" array.
Each section in the "sections" array must be an object with the keys "id" (the EXACT Section ID string) and "content" (the populated formal content).

${sectionLines}
`;

  // ─── Resolve the OpenRouter Client ─────────────────────────────────────────
  const openRouterKey = process.env.OPENROUTER_API_KEY || 
                        process.env.OPENAI_API_KEY || 
                        (activeOpenAI ? activeOpenAI.apiKey : null) || 
                        (openai ? openai.apiKey : null);

  if (!openRouterKey) {
    throw new Error('No API key configured. Please set OPENROUTER_API_KEY or OPENAI_API_KEY in the environment or headers.');
  }

  // Create a custom fetch interceptor to log all HTTP details
  const customFetch = async (url, init) => {
    const headersObj = {};
    if (init.headers) {
      if (typeof init.headers.forEach === 'function') {
        init.headers.forEach((val, key) => {
          const k = key.toLowerCase() === 'authorization' ? 'Authorization' : key;
          headersObj[k] = val;
        });
      } else {
        for (const [key, val] of Object.entries(init.headers)) {
          const k = key.toLowerCase() === 'authorization' ? 'Authorization' : key;
          headersObj[k] = val;
        }
      }
    }

    console.log('========== HTTP REQUEST CONFIGURATION ==========');
    console.log('Request URL:', url);
    console.log('Request Method:', init.method);
    const keyPreview = openRouterKey ? `${openRouterKey.substring(0, 8)}... (length: ${openRouterKey.length})` : 'MISSING';
    console.log('API Key Preview:', keyPreview);
    console.log('Request Headers:', JSON.stringify(headersObj, null, 2));

    if (init.body) {
      try {
        console.log('Request Body:', JSON.stringify(JSON.parse(init.body), null, 2));
      } catch {
        console.log('Request Body:', init.body);
      }
    }
    console.log('================================================');

    const cleanedInit = {
      ...init,
      headers: headersObj
    };

    const startTime = Date.now();
    let response;
    try {
      response = await fetch(url, cleanedInit);
    } catch (fetchErr) {
      console.error('Underlying HTTP fetch crashed:', fetchErr);
      throw fetchErr;
    }

    const duration = Date.now() - startTime;
    console.log('========== HTTP RESPONSE DETAILS ==========');
    console.log('Status Code:', response.status);
    console.log('Status Text:', response.statusText);
    console.log('Response Duration:', `${duration}ms`);
    
    const resHeaders = {};
    if (response.headers) {
      response.headers.forEach((val, key) => {
        resHeaders[key] = val;
      });
    }
    console.log('Response Headers:', JSON.stringify(resHeaders, null, 2));

    if (!response.ok) {
      let resBody = '';
      try {
        const clone = response.clone();
        resBody = await clone.text();
        console.log('Response Body:', resBody);
      } catch (bodyErr) {
        console.error('Failed to read response body:', bodyErr);
      }
    } else {
      console.log('Response Body: <200 OK - body omitted for performance>');
    }
    console.log('============================================');

    return response;
  };

  const client = new OpenAI({
    apiKey: openRouterKey,
    baseURL: 'https://openrouter.ai/api/v1',
    defaultHeaders: {
      'HTTP-Referer': 'https://github.com/google/antigravity',
      'X-Title': 'MCC MoM Generator'
    },
    fetch: customFetch
  });

  console.log('[AI Trace] OpenRouter client resolved successfully.');

  try {
      // ─── MCC Botany Department Official Minutes Secretary Prompt ───────────────
      const prompt = `You are the Department Secretary generating official faculty meeting minutes for the Madras Christian College (MCC) Department of Botany.

The transcript is a complete record of a faculty meeting discussion.
The output is NOT a summary. You must convert the discussion into formal, detailed, institutional meeting minutes following botany department conventions.

GENERATE DETAILED MINUTES BY SCANNING THE TRANSCRIPT LINE-BY-LINE AND PLACING EVENTS IN THEIR CORRECT SECTION.

═══════════════════════════════════════════════
MCC DEPARTMENT OF BOTANY MINUTES GENERATION RULES
═══════════════════════════════════════════════
1. PRAYER SECTION (ID: "prayer"):
   - Scan the beginning of the transcript. If someone leads a prayer (e.g. silent prayer, word of prayer), write exactly: "• The Faculty Meeting commenced with a word of prayer led by [Speaker Name]."
   - Example: "• The Faculty Meeting commenced with a word of prayer led by Dr. Joyce."
   - If no prayer is mentioned, write exactly: "Nil". Do NOT invent or truncate this section.

2. WELCOME AND GREETINGS SECTION (ID: "welcome"):
   - Identify who welcomed the members. Write exactly: "• [Speaker Name] welcomed all faculty members to the meeting."
   - Example: "• Dr. Joyce welcomed all faculty members to the meeting."
   - If no welcome is mentioned, write exactly: "Nil".

3. LEAVE OF ABSENCE SECTION (ID: "leave"):
   - If no leave of absence is discussed, write exactly: "Nil".

4. BUSINESS ARISING FROM THE MINUTES SECTION (ID: "business"):
   - Include any congratulatory remarks, follow-ups on previous decisions, appreciations, or ongoing matters discussed.
   - Example: Thanking faculty for Sunday Evening Service, appreciating courses offered via SWAYAM, or congratulating students on clearing NET/SLET exams.
   - Do NOT output "Not discussed" if any relevant discussion exists in the transcript. Write "Nil" if none.

5. AGENDA SECTION (ID: "agenda"):
   - Do NOT compress everything into a single general list.
   - For every major topic discussed, create a capital-letter heading in the content (e.g. HOD'S MEETING, PH.D ADMISSIONS, STUDY TRIPS, PROJECT STUDENT ALLOTMENT, ICA RETAKE POLICY).
   - Under each heading, list formal bullets of what was discussed, who highlighted it, and what was decided.
   - Example style:
     HOD'S MEETING
     • Dr. Joyce highlighted the following points:
     • Congratulations to BUCK badminton winners.
     • Temporary Philosophy faculty appointment.
     • Semester abroad programme pending university approval.
     
     PH.D ADMISSIONS
     • Dr. Joyce briefed the faculty on the following:
     • Seven candidates appeared for the entrance test.
     • Interviews scheduled for next Tuesday.
     
     STUDY TRIPS
     • Dr. Ranjith presented the details of the proposed study trip.
     • The department will organise a study trip for UG students in October.
   - Attribute important discussions to the correct speaker (e.g. Dr. Joyce, Dr. Ranjith, etc.) instead of generic statements.

6. ANY OTHER POINTS SECTION (ID: "other"):
   - Move all remaining discussions, administrative announcements, general notices, or other matters that do not fit in sections 1-5 here.
   - If absolutely nothing fits here, write: "• Not discussed during this meeting."

7. MEMBERS PRESENT (ID: "members") & SIGNATURES (ID: "signatures"):
   - Set the content for "members" to exactly "PROGRAMMATIC_MEMBERS".
   - Set the content for "signatures" to exactly "PROGRAMMATIC_SIGNATURES".
   - These will be overridden programmatically.

═══════════════════════════════════════════════
STRICT WRITING RULES:
═══════════════════════════════════════════════
- All section content uses bullet points starting with "• " (except uppercase headings in the agenda).
- Maximum ONE sentence per bullet point.
- Maximum 25 words per bullet point.
- Formal, factual, institutional language only.
- Do NOT use any markdown hashes, symbols, or bold formatting (like #, ##, ###, or **) inside the section contents.

═══════════════════════════════════════════════
MEETING INFORMATION
═══════════════════════════════════════════════
Title   : ${meetingInfo.title}
Date    : ${meetingInfo.date || 'Not specified'}
Time    : ${meetingInfo.time || 'Not specified'}
Venue   : ${meetingInfo.venue || 'Not specified'}
Agenda  : ${meetingInfo.agenda || 'None provided'}

═══════════════════════════════════════════════
MEETING TRANSCRIPT
═══════════════════════════════════════════════
${transcriptText || 'No transcript available.'}
${notes ? `\n═══════════════════════════════════════════════\nMANUAL NOTES\n═══════════════════════════════════════════════\n${notes}` : ''}

═══════════════════════════════════════════════
${templateBlock}
═══════════════════════════════════════════════

STEP 7 — OUTPUT FORMAT (STRICT JSON ONLY)
Return ONLY a valid JSON object. Do NOT wrap in markdown code fences or add text around it.

{
  "summary": "One formal sentence stating what the faculty meeting addressed (official record statement only).",
  "decisions": [
    "Formal institutional decision 1.",
    "Formal institutional decision 2."
  ],
  "actionItems": [
    {
      "task": "Specific actionable task",
      "responsible_person": "Speaker name or placeholder (e.g. Dr. Joyce or Speaker 1)",
      "deadline": "Deadline if stated, else leave blank"
    }
  ],
  "agenda_discussion": [
    {
      "agenda": "Agenda Item Topic",
      "discussion": "• Formal point 1\\n• Formal point 2"
    }
  ],
  "sections": [
    {
      "id": "EXACT_SECTION_ID_FROM_TEMPLATE",
      "content": "• Formal bullet point 1\\n• Formal bullet point 2"
    }
  ]
}`;

      console.log("[DEBUG LOG] Prompt sent to the LLM:\n", prompt);

      let response;
      let usedModel = 'openai/gpt-oss-120b';

      try {
        console.log(`[AI Trace] Attempting OpenRouter completion using primary model: ${usedModel}`);
        response = await client.chat.completions.create({
          model: usedModel,
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' }
        }, { timeout: 180000 });
      } catch (primaryError) {
        console.warn(`[AI Trace] Primary model ${usedModel} failed:`, primaryError.message);
        usedModel = 'nvidia/llama-3.1-nemotron-ultra-253b-v1';
        console.log(`[AI Trace] Retrying OpenRouter completion using fallback model: ${usedModel}`);
        try {
          response = await client.chat.completions.create({
            model: usedModel,
            messages: [{ role: 'user', content: prompt }],
            response_format: { type: 'json_object' }
          }, { timeout: 180000 });
        } catch (fallbackError) {
          console.warn(`[AI Trace] Fallback model ${usedModel} failed:`, fallbackError.message);
          usedModel = 'meta-llama/llama-3.3-70b-instruct';
          console.log(`[AI Trace] Retrying OpenRouter completion using stable fallback model: ${usedModel}`);
          response = await client.chat.completions.create({
            model: usedModel,
            messages: [{ role: 'user', content: prompt }],
            response_format: { type: 'json_object' }
          }, { timeout: 180000 });
        }
      }

      console.log(`[AI Trace] Structured OpenRouter response received from model: ${usedModel}`);

      const responseText = response.choices[0].message.content || '';
      console.log("[DEBUG LOG] Raw LLM response:\n", responseText);

      // Validate that responseText is not empty before attempting to parse
      if (!responseText.trim()) {
        const validationError = "Empty response from OpenRouter.";
        const missingFields = ["summary", "decisions", "actionItems", "agenda_discussion", "sections"];
        const expectedSchema = {
          summary: "One formal sentence stating what the faculty meeting addressed.",
          decisions: ["decision 1", "decision 2"],
          actionItems: [{ task: "task", responsible_person: "name", deadline: "" }],
          agenda_discussion: [{ agenda: "topic", discussion: "• points" }],
          sections: templateSections.map(s => ({ id: s.id, content: "• points" }))
        };

        console.error("========== MOM GENERATION VALIDATION FAILURE ==========");
        console.error("Validation Error Message:", validationError);
        console.error("Raw LLM Response text was empty.");
        console.error("Missing/Invalid Fields:", missingFields.join(', '));
        console.error("Expected JSON Schema structure:", JSON.stringify(expectedSchema, null, 2));
        console.error("=======================================================");
        throw new Error(`MoM generation failed: ${validationError}`);
      }

      let content = responseText;
      content = content
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();

      let parsed;
      try {
        parsed = JSON.parse(content);
      } catch (parseErr) {
        const expectedSchema = {
          summary: "One formal sentence stating what the faculty meeting addressed.",
          decisions: ["decision 1", "decision 2"],
          actionItems: [{ task: "task", responsible_person: "name", deadline: "" }],
          agenda_discussion: [{ agenda: "topic", discussion: "• points" }],
          sections: templateSections.map(s => ({ id: s.id, content: "• points" }))
        };

        console.error("========== MOM GENERATION JSON PARSE FAILURE ==========");
        console.error("Parse Error Message:", parseErr.message);
        console.error("Raw LLM Response text was:");
        console.error(responseText);
        console.error("Expected JSON Schema structure:", JSON.stringify(expectedSchema, null, 2));
        console.error("========================================================");
        throw new Error(`MoM generation failed: LLM output is not valid JSON. Parse error: ${parseErr.message}`);
      }

      console.log("[DEBUG LOG] Parsed JSON:\n", JSON.stringify(parsed, null, 2));

      // Validate sections keys and expected structure against the actual schema used in the project
      const expectedIds = templateSections.map(s => s.id);
      let validationError = null;
      let missingFields = [];

      if (!parsed || typeof parsed !== 'object') {
        validationError = "Parsed JSON is not an object.";
        missingFields = ["summary", "decisions", "actionItems", "agenda_discussion", "sections"];
      } else {
        if (!parsed.summary || typeof parsed.summary !== 'string') {
          missingFields.push("summary");
        }
        if (!parsed.decisions || !Array.isArray(parsed.decisions)) {
          missingFields.push("decisions");
        }
        if (!parsed.actionItems && !parsed.action_items) {
          missingFields.push("actionItems");
        }
        if (!parsed.sections || !Array.isArray(parsed.sections)) {
          validationError = "sections property is missing or not an array in parsed JSON.";
          missingFields.push("sections");
        } else {
          const returnedIds = parsed.sections.map(s => s.id);
          const missingSections = expectedIds.filter(k => !returnedIds.includes(k));
          if (missingSections.length > 0) {
            validationError = `Missing required template sections inside sections array: ${missingSections.join(', ')}`;
            missingFields.push(...missingSections.map(id => `sections[id=${id}]`));
          }
        }
      }

      if (validationError || missingFields.length > 0) {
        if (!validationError) {
          validationError = `Required schema properties are missing: ${missingFields.join(', ')}`;
        }
        const expectedSchema = {
          summary: "One formal sentence stating what the faculty meeting addressed.",
          decisions: ["decision 1", "decision 2"],
          actionItems: [{ task: "task", responsible_person: "name", deadline: "" }],
          agenda_discussion: [{ agenda: "topic", discussion: "• points" }],
          sections: templateSections.map(s => ({ id: s.id, content: "• points" }))
        };

        console.error("========== MOM GENERATION VALIDATION FAILURE ==========");
        console.error("Validation Error Message:", validationError);
        console.error("Raw LLM Response text was:");
        console.error(responseText);
        console.error("Missing/Invalid Fields:", missingFields.join(', '));
        console.error("Expected JSON Schema structure:", JSON.stringify(expectedSchema, null, 2));
        console.error("=======================================================");
        throw new Error(`MoM generation failed: LLM response failed validation. Error: ${validationError}`);
      }

      // Apply Programmatic overrides for members and signatures (DO NOT use AI)
      const finalSections = parsed.sections.map(s => {
        if (s.id === 'members' || s.id === 'attendance') {
          return { ...s, content: membersPresent };
        }
        if (s.id === 'signatures' || s.id === 'signatures-block') {
          return { ...s, content: signatures };
        }
        // Ensure bullet formatting and normalization to "• " for other sections
        let sectionContent = s.content || '';
        if (sectionContent && sectionContent.trim().toLowerCase() !== 'nil.' && sectionContent.trim().toLowerCase() !== 'nil') {
          sectionContent = sectionContent.split('\n').map(line => {
            let l = line.trim();
            if (!l) return '';
            
            // Loop to repeatedly strip bullets, numbers, hashes, and bold wrappers
            let changed = true;
            while (changed) {
              const before = l;
              
              // Strip leading bullets / list marks
              l = l.replace(/^[-*•]\s*/, '');
              l = l.replace(/^\d+\.\s*/, '');
              
              // Strip leading hashes (markdown headings)
              l = l.replace(/^#+\s*/, '');
              
              // Strip bold wrappers
              if (l.startsWith('**') && l.endsWith('**')) {
                l = l.slice(2, -2).trim();
              }
              
              l = l.trim();
              if (l === before) {
                changed = false;
              }
            }
            
            if (!l) return '';
            
            // If the line is an uppercase heading (like "PROJECT STATUS"), keep it as is without a bullet
            if (l === l.toUpperCase() && /[A-Z]{3,}/.test(l)) {
              return l;
            }
            
            // Otherwise, return as a formal bullet point
            return `• ${l}`;
          }).filter(Boolean).join('\n');
        }
        return { ...s, content: sectionContent };
      });

      // Construct generatedContent programmatically
      const sectionMap = new Map(finalSections.map(s => [s.id, s.content]));
      const generatedContent = templateSections.map(s => {
        const heading = s.romeral || s.label || s.id;
        const sectionContent = sectionMap.get(s.id) || 'Nil';
        return `${heading}:\n${sectionContent}`;
      }).join('\n\n');

      console.log('[AI Trace] OpenRouter response parsed successfully.');
      
      const participantsListExtracted = uniqueSpeakers;

      const finalMoM = {
        summary: parsed.summary || '',
        decisions: parsed.decisions || [],
        actionItems: parsed.actionItems || [],
        action_items: parsed.actionItems || [],
        sections: finalSections,
        membersPresent,
        signatures,
        generatedContent,
        agenda_discussion: parsed.agenda_discussion || [],
        templateId: template?.id || 'default',
        participants: participantsListExtracted
      };

      console.log("[DEBUG LOG] Final MoM object before saving/rendering:\n", JSON.stringify(finalMoM, null, 2));

      return finalMoM;

    } catch (err) {
      console.error('[AI Trace] OpenRouter request failed:', err.message);
      throw new Error(`OpenRouter request failed: ${err.message}`);
    }
};

const generateMoM = async (meetingInfo, transcripts, notes = '', participants = [], template = null, activeOpenAI = null) => {
  console.log("USING generateMoM()");
  return generateStructuredMoM(meetingInfo, transcripts, notes, participants, template, activeOpenAI);
};

module.exports = { generateMoM, generateStructuredMoM };

