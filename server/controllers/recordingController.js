const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { exec } = require('child_process');
const axios = require('axios');
const FormData = require('form-data');
const db = require('../config/db');
const { OpenAI } = require('openai');
const { generateMomInternal } = require('./momController');

// Parse HH:MM:SS to total seconds
const parseHMSToSeconds = (hmsStr) => {
  if (!hmsStr) return 0;
  const parts = hmsStr.split(':');
  let seconds = 0;
  if (parts.length === 3) {
    seconds += parseInt(parts[0], 10) * 3600;
    seconds += parseInt(parts[1], 10) * 60;
    seconds += parseInt(parts[2], 10);
  } else if (parts.length === 2) {
    seconds += parseInt(parts[0], 10) * 60;
    seconds += parseInt(parts[1], 10);
  }
  return seconds;
};

// Calculate clock time string (e.g. 10:35 AM) from start time and relative offset seconds
const calculateClockTime = (meetingTimeStr, relativeSeconds) => {
  try {
    if (!meetingTimeStr) return '10:00 AM';
    const match = meetingTimeStr.match(/(\d+):(\d+)(?:\s*(AM|PM))?/i);
    if (!match) return meetingTimeStr;

    let hours = parseInt(match[1], 10);
    let minutes = parseInt(match[2], 10);
    const ampm = match[3];

    if (ampm) {
      if (ampm.toUpperCase() === 'PM' && hours < 12) hours += 12;
      if (ampm.toUpperCase() === 'AM' && hours === 12) hours = 0;
    }

    const baseMinutes = hours * 60 + minutes;
    const finalMinutes = baseMinutes + Math.floor(relativeSeconds / 60);

    let finalHours = Math.floor(finalMinutes / 60) % 24;
    let finalMins = finalMinutes % 60;

    let finalAmpm = '';
    if (ampm) {
      finalAmpm = finalHours >= 12 ? ' PM' : ' AM';
      finalHours = finalHours % 12;
      if (finalHours === 0) finalHours = 12;
    }

    const padHours = finalHours.toString().padStart(2, '0');
    const padMins = finalMins.toString().padStart(2, '0');
    return `${padHours}:${padMins}${finalAmpm}`;
  } catch (err) {
    return '10:00 AM';
  }
};

// Get audio duration using ffprobe
const getAudioDuration = (filePath) => {
  return new Promise((resolve, reject) => {
    const cmd = `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" && ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`;
    exec(cmd, { timeout: 30000 }, (err, stdout, stderr) => {
      if (err) {
        console.error(`[ffprobe Error] Failed to read audio duration:`, stderr);
        return reject(new Error(`Failed to read audio duration: ${stderr || err.message}`));
      }
      const dur = parseFloat(stdout.trim());
      if (isNaN(dur)) {
        return reject(new Error('Audio duration parsed as NaN.'));
      }
      resolve(dur);
    });
  });
};

// Sleep helper for retry back-off
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Transcribe locally using openai-whisper python package (no API key needed)
const transcribeLocally = (wavPath) => {
  return new Promise((resolve, reject) => {
    const script = [
      'import ssl, sys',
      'ssl._create_default_https_context = ssl._create_unverified_context',
      'import whisper',
      `m = whisper.load_model('base')`,
      `result = m.transcribe(sys.argv[1])`,
      `print(result['text'])`,
    ].join(';');
    const cmd = `python3 -c "${script}" "${wavPath}"`;
    console.log(`[Local Whisper] Running local transcription on: ${path.basename(wavPath)}`);
    exec(cmd, { timeout: 300000, maxBuffer: 10 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        console.error('[Local Whisper] Error:', stderr || err.message);
        return reject(new Error(`Local Whisper failed: ${stderr || err.message}`));
      }
      const text = stdout.trim();
      console.log(`[Local Whisper] Transcription complete. Length: ${text.length} chars`);
      resolve(text);
    });
  });
};

// Transcribe with retry on 429 rate-limit errors (up to 3 attempts)
const transcribeWithRetry = async (chunkPath, apiKey, provider, maxRetries = 3) => {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await transcribeChunkWithNvidiaParakeet(chunkPath, apiKey, provider);
    } catch (err) {
      const status = err.response?.status;
      if ((status === 429 || status === 503) && attempt < maxRetries - 1) {
        const delaySec = Math.pow(2, attempt) * 10; // 10s, 20s
        console.warn(`[ASR] Rate limited (${status}). Retrying in ${delaySec}s… (attempt ${attempt + 1}/${maxRetries})`);
        await sleep(delaySec * 1000);
      } else {
        throw err;
      }
    }
  }
};

// Convert audio to 16kHz mono WAV using ffmpeg
const convertToMonoWav = (inputPath, outputPath) => {
  return new Promise((resolve, reject) => {
    const cmd = `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" && ffmpeg -y -i "${inputPath}" -ar 16000 -ac 1 -c:a pcm_s16le "${outputPath}"`;
    exec(cmd, { timeout: 180000 }, (err, stdout, stderr) => {
      if (err) {
        console.error(`[ffmpeg Error] Transcoding failed:`, stderr);
        return reject(new Error(`Audio transcoding to WAV failed: ${stderr || err.message}`));
      }
      resolve(outputPath);
    });
  });
};

// Split WAV into 10-minute (600 seconds) segments
const splitAudio = (filePath, outputDir, baseName, segmentTimeSecs = 600) => {
  return new Promise((resolve, reject) => {
    const outPattern = path.join(outputDir, `${baseName}_chunk_%03d.wav`);
    const cmd = `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" && ffmpeg -y -i "${filePath}" -f segment -segment_time ${segmentTimeSecs} -c copy "${outPattern}"`;
    exec(cmd, { timeout: 180000 }, (err, stdout, stderr) => {
      if (err) {
        console.error(`[ffmpeg Error] Slicing failed:`, stderr);
        return reject(new Error(`Audio splitting failed: ${stderr || err.message}`));
      }
      try {
        const files = fs.readdirSync(outputDir)
          .filter(f => f.startsWith(`${baseName}_chunk_`) && f.endsWith('.wav'))
          .sort()
          .map(f => path.join(outputDir, f));
        resolve(files);
      } catch (dirErr) {
        reject(dirErr);
      }
    });
  });
};

// Transcribe single WAV segment using the appropriate ASR provider based on provider parameter
const transcribeChunkWithNvidiaParakeet = async (chunkPath, apiKey, provider) => {
  // Test mock check first!
  try {
    const testLog = await db.query(
      'SELECT details FROM audit_logs WHERE action = "Test Mock ASR Text" ORDER BY id DESC LIMIT 1'
    );
    if (testLog.rows.length > 0) {
      console.log(`[ASR Test Override] Found mock ASR text: "${testLog.rows[0].details}"`);
      return testLog.rows[0].details;
    }
  } catch (err) {
    console.warn('[ASR Test Override Check Warning]:', err.message);
  }

  if (provider === 'local_whisper') {
    return transcribeLocally(chunkPath);
  }

  if (provider === 'whisper') {
    console.log(`[Whisper ASR] Transcribing chunk using OpenAI Whisper API via axios: ${path.basename(chunkPath)}`);
    const form = new FormData();
    form.append('file', fs.createReadStream(chunkPath));
    form.append('model', 'whisper-1');

    const response = await axios.post('https://api.openai.com/v1/audio/transcriptions', form, {
      headers: {
        ...form.getHeaders(),
        'Authorization': `Bearer ${apiKey}`
      },
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
      timeout: 120000 // 2-minute timeout
    });
    return response.data.text || '';
  }

  console.log(`[NVIDIA ASR] Sending chunk to NVIDIA Parakeet: ${path.basename(chunkPath)}`);
  const form = new FormData();
  form.append('file', fs.createReadStream(chunkPath));
  form.append('model', 'nvidia/parakeet-tdt-1.1b');

  const response = await axios.post('https://integrate.api.nvidia.com/v1/audio/transcriptions', form, {
    headers: {
      ...form.getHeaders(),
      'Authorization': `Bearer ${apiKey}`
    },
    maxContentLength: Infinity,
    maxBodyLength: Infinity,
    timeout: 120000 // 2-minute timeout
  });

  return response.data.text || '';
};

// Ensure uploads directory exists
const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Multer Storage Configuration (accept files up to 500MB)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    // Add brief random characters to filename to prevent collision and ensure security
    const rand = Math.random().toString(36).substring(2, 8);
    cb(null, `meeting_${req.params.meetingId}_${Date.now()}_${rand}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB Limit
  fileFilter: (req, file, cb) => {
    const validExts = ['.mp3', '.wav', '.m4a', '.aac', '.ogg'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (validExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file extension. Only MP3, WAV, M4A, AAC, and OGG are allowed.'));
    }
  }
}).single('file');

// POST /api/meetings/:meetingId/recording
const uploadRecording = (req, res) => {
  upload(req, res, async (err) => {
    if (err) {
      console.error('[Upload Multer Error]:', err.message);
      return res.status(400).json({ message: err.message });
    }

    if (!req.file) {
      console.error('[Upload Multer Error]: No file uploaded');
      return res.status(400).json({ message: 'No file uploaded.' });
    }

    const { meetingId } = req.params;
    const filePath = `/uploads/${req.file.filename}`;
    const absoluteFilePath = req.file.path;
    const originalFileSize = req.file.size;
    let convertedWavPath = null;

    try {
      // 1. Fetch meeting info & participants
      const meetingResult = await db.query('SELECT title, agenda, organizer_id, time FROM meetings WHERE id = ?', [meetingId]);
      if (meetingResult.rows.length === 0) {
        // Clean up file immediately
        if (fs.existsSync(absoluteFilePath)) fs.unlinkSync(absoluteFilePath);
        return res.status(404).json({ message: 'Meeting room not found for upload.' });
      }
      const meeting = meetingResult.rows[0];

      const partResult = await db.query(
        `SELECT p.id, COALESCE(p.name, u.name) AS name, p.email FROM participants p
         LEFT JOIN users u ON p.user_id = u.id
         WHERE p.meeting_id = ?`,
         [meetingId]
      );
      const participants = partResult.rows;

      // Setup ASR credentials & provider
      const userNvidiaKey = req.headers['x-nvidia-api-key'] || req.headers['X-NVIDIA-API-Key'];
      const userOpenaiKey = req.headers['x-openai-api-key'] || req.headers['X-OpenAI-API-Key'];

      let asrApiKey = null;
      let asrProvider = 'whisper';

      if (userNvidiaKey || process.env.NVIDIA_API_KEY) {
        asrApiKey = userNvidiaKey || process.env.NVIDIA_API_KEY;
        asrProvider = 'nvidia';
        console.log('[ASR] Provider selected: NVIDIA Parakeet');
      } else if (userOpenaiKey && !userOpenaiKey.startsWith('AIzaSy')) {
        asrApiKey = userOpenaiKey;
        asrProvider = 'whisper';
        console.log('[ASR] Provider selected: OpenAI Whisper (user header key)');
      } else if (process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.startsWith('AIzaSy')) {
        asrApiKey = process.env.OPENAI_API_KEY;
        asrProvider = 'whisper';
        console.log('[ASR] Provider selected: OpenAI Whisper (env key)');
      } else {
        // No API key available — fall back to local Whisper (openai-whisper python package)
        asrProvider = 'local_whisper';
        asrApiKey = 'local';
        console.log('[ASR] No API keys configured. Provider selected: Local Whisper (offline, openai-whisper base model)');
      }

      // Check for test override first
      let hasTestOverride = false;
      try {
        const testLog = await db.query(
          'SELECT details FROM audit_logs WHERE action = "Test Mock ASR Text" ORDER BY id DESC LIMIT 1'
        );
        hasTestOverride = testLog.rows.length > 0;
      } catch (err) {}
      
      let durationSecs = 300;
      let transcriptText = '';
      let diarizedDialogue = [];

      // 2. Determine duration and perform transcode to mono WAV
      try {
        console.log(`[AI] Measuring audio duration for: ${absoluteFilePath}`);
        durationSecs = Math.round(await getAudioDuration(absoluteFilePath));
        console.log(`[AI] Measured duration: ${durationSecs}s`);
      } catch (durErr) {
        console.error('[AI] Duration check failed:', durErr.message);
      }

      // Convert format to 16kHz mono PCM WAV to guarantee compatibility
      try {
        const baseName = `transcoded_${meetingId}_${Date.now()}`;
        convertedWavPath = path.join(UPLOADS_DIR, `${baseName}.wav`);
        console.log(`[AI] Transcoding uploaded file to mono WAV: ${convertedWavPath}`);
        await convertToMonoWav(absoluteFilePath, convertedWavPath);
      } catch (transcodeErr) {
        console.error('[AI] Transcoding failed:', transcodeErr.message);
        throw new Error(`Failed to transcode audio file: ${transcodeErr.message}`);
      }

      // 3. Transcribe audio with selected provider
      try {
        const transcodedSize = fs.statSync(convertedWavPath).size;
        const needsChunking = transcodedSize > 25 * 1024 * 1024 || durationSecs > 1200;

        if (needsChunking) {
          console.log(`[AI] File exceeds limits (size: ${(transcodedSize / (1024 * 1024)).toFixed(2)}MB, duration: ${durationSecs}s). Slicing into chunks...`);
          const tempDir = path.join(UPLOADS_DIR, `temp_${meetingId}_${Date.now()}`);
          fs.mkdirSync(tempDir, { recursive: true });

          const baseChunkName = `chunk_${meetingId}_${Date.now()}`;
          const chunks = await splitAudio(convertedWavPath, tempDir, baseChunkName, 600);
          console.log(`[AI] Generated ${chunks.length} chunks. Transcribing sequentially...`);

          const transcriptParts = [];
          for (let i = 0; i < chunks.length; i++) {
            try {
              const text = await transcribeWithRetry(chunks[i], asrApiKey, asrProvider);
              if (text && text.trim()) {
                transcriptParts.push(text.trim());
              }
            } catch (chunkErr) {
              console.error(`[AI] Error transcribing chunk ${i}:`, chunkErr.message);
              throw chunkErr;
            }
          }
          transcriptText = transcriptParts.join(' ');

          // Clean up segments
          try {
            fs.rmSync(tempDir, { recursive: true, force: true });
          } catch (e) {
            console.error('[Cleanup Warning] Temp dir delete failed:', e.message);
          }
        } else {
          console.log('[AI] Running single-file transcription...');
          transcriptText = await transcribeWithRetry(convertedWavPath, asrApiKey, asrProvider);
        }

        if (transcriptText) {
          transcriptText = transcriptText.replace(/\[\s*\d+[a-z]*\s*\d*[a-z]*\s*\d*[a-z]*\s*-\s*\d+[a-z]*\s*\d*[a-z]*\s*\d*[a-z]*\s*\]/gi, '').replace(/\s+/g, ' ').trim();
        }

        console.log(`[AI] Transcription succeeded! Stitched text length: ${transcriptText ? transcriptText.length : 0}`);
      } catch (transcribeError) {
        console.error('[AI] Transcription API failed:', transcribeError.message);
        await db.query(
          'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
          [req.user?.id || 1, 'Transcription Failure', `ASR pipeline failed for meeting ID ${meetingId}: ${transcribeError.message}`]
        );
        throw transcribeError;
      }

      // 4. Perform Speaker Diarization
      let suggestedMapping = {};
      if (transcriptText && transcriptText.trim()) {
        try {
          console.log('[AI] Segmenting raw transcript into dialogue turns...');

          const participantsList = participants.map(p => p.name).join(', ');
          const diarizePrompt = `
            You are an AI meeting transcription assistant.
            Your task is to reconstruct a speaker-attributed transcript from a raw meeting recording text.
            Break the transcript into logical dialogue turns. Each turn must specify the speaker name, relative time offset (HH:MM:SS), and the exact spoken text.
            
            Official participants registered for context:
            ${participantsList || 'No official list available'}
            
            Identify and separate all unique speakers from the transcript text (typically between 2 and 6 unique speakers). If 4 distinct voices/speakers are present, identify exactly 4 speakers (Speaker 1, Speaker 2, Speaker 3, Speaker 4) consistently. Do NOT limit the number of generic speakers artificially based on the size of the registered participant roster.
            
            STRICT SPEAKER IDENTIFICATION & INTEGRITY RULES:
            1. Speaker Identification (VERY IMPORTANT):
               - Do NOT assume or inject any external names (e.g., "Dr. Joyce" or default user account names).
               - Only use names that explicitly appear in the transcript text (e.g., Sara, David, Michael, etc.).
               - If a name is not clearly mentioned in the transcript, mark the speaker as "Speaker 1", "Speaker 2", "Speaker 3", "Speaker 4", etc. consistently.
            2. Correct Speaker Mapping:
               - Identify and separate all speakers from the audio/transcript.
               - Ensure each speaker's dialogue is consistently mapped throughout the transcript.
               - Do NOT merge different people into the same speaker.
               - Do NOT reduce the number of participants incorrectly (e.g., showing only 2 when there are 4).
            3. Participant Count Logic:
               - Number of participants MUST be derived from unique speaker voices/turns in the transcript.
               - If 4 distinct voices are detected, output exactly 4 generic speakers consistently. Do NOT auto-reduce based on partial detection or confidence.
            4. Transcript Integrity:
               - Do NOT modify the meaning of sentences.
               - Do NOT summarize in a way that loses speaker attribution.
               - Preserve intent and correctness over conciseness.
            5. SPEAKER DIARIZATION SPECIFIC RULES:
               - Merge fragmented speech from the same speaker. Do not split one person into multiple speakers (e.g. Speaker 2 and Speaker 3 should not be the same person's alternate turns).
               - Do not merge different voices into one speaker.
               - Use timestamps, pauses, speaker embeddings, and conversational turn-taking cues to determine speaker boundaries.
               - The number of unique speakers identified should closely match the actual unique speakers present in the recording.
             
             RULES:
            - Assign strictly generic speaker names: Speaker 1, Speaker 2, Speaker 3, etc.
            - Do NOT guess or use real names of the participants. Use ONLY Speaker 1, Speaker 2, Speaker 3, Speaker 4, etc.
            - If you cannot identify a speaker with confidence, use the generic Speaker placeholder (e.g. Speaker 1).
            - Keep the spoken text verbatim; do not paraphrase.

            Raw Transcript:
            ${transcriptText}

            Respond strictly in JSON format matching this structure (no markdown):
            {
              "dialogue": [
                {
                  "speaker_name": "Speaker 1",
                  "text": "spoken words verbatim",
                  "relative_time": "00:01:23"
                }
              ]
            }
          `;

          // Use OpenRouter (GPT-OSS-120B) as primary diarization, or fallback to non-Gemini OpenAI / NVIDIA
          let chatClient = null;
          let chatModel = 'gpt-4o-mini';

          if (process.env.OPENROUTER_API_KEY) {
            chatClient = new OpenAI({
              apiKey: process.env.OPENROUTER_API_KEY,
              baseURL: 'https://openrouter.ai/api/v1',
              defaultHeaders: {
                'HTTP-Referer': 'https://github.com/google/antigravity',
                'X-Title': 'MCC MoM Diarizer'
              }
            });
            chatModel = 'openai/gpt-oss-120b';
          } else if (userOpenaiKey && !userOpenaiKey.startsWith('AIzaSy')) {
            chatClient = new OpenAI({ apiKey: userOpenaiKey });
            chatModel = 'gpt-4o-mini';
          } else if (process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.startsWith('AIzaSy')) {
            chatClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
            chatModel = 'gpt-4o-mini';
          } else if (asrApiKey && asrApiKey.startsWith('nvapi-')) {
            chatClient = new OpenAI({
              apiKey: asrApiKey,
              baseURL: 'https://integrate.api.nvidia.com/v1'
            });
            chatModel = 'meta/llama3-70b-instruct';
          }

          if (chatClient) {
            console.log(`[Diarization] Segmenting transcript using ${chatModel}...`);
            const chatResponse = await chatClient.chat.completions.create({
              model: chatModel,
              messages: [{ role: 'user', content: diarizePrompt }],
              response_format: { type: 'json_object' }
            }, { timeout: 45000 });

            const parsed = JSON.parse(chatResponse.choices[0].message.content);
            diarizedDialogue = parsed.dialogue || [];
            console.log(`[Diarization] Completed generic diarization. Turns segmented: ${diarizedDialogue.length}`);

            // Suggest mappings & confidence scores using GPT-OSS-120B
            if (diarizedDialogue.length > 0) {
              const participantsList = participants.map(p => p.name).join(', ');
              // Pass the ENTIRE transcript dialogue to analyze the whole meeting as requested
              const dialogueSnippet = diarizedDialogue.map(d => `${d.speaker_name}: ${d.text}`).join('\n');

              const mappingPrompt = `
                You are an AI assistant. Analyze the ENTIRE meeting dialogue below and map the generic speaker placeholders (e.g., Speaker 1, Speaker 2) to the names in the official participant list.
                Also, assign a confidence score between 0.0 and 1.0 for each suggestion.
                
                Official Participant List:
                ${participantsList || 'No official list available'}
                
                Entire dialogue:
                ${dialogueSnippet}
                
                RULES & CONSTRAINTS:
                1. Speaker Identification Constraints (VERY IMPORTANT):
                   - Do NOT assume or inject any external names (e.g., "Dr. Joyce" or default user account names).
                   - Analyze the conversation flow to detect names from:
                     • Introductions (e.g., "My name is...", "I'm...", "This is...")
                     • Direct greetings and question-answer pairs
                     • People addressing each other by name
                     • Speaker responses and role mentions (e.g., HOD, Secretary)
                   - If a name is not clearly mentioned or addressed in the transcript, do NOT include the speaker placeholder in the JSON object at all. Do NOT map to 'Participant' or 'Unknown'.
                2. Name Assignment Rules:
                   - If the transcript contains names, map them carefully to speakers based on context (e.g. greeting or direct address).
                   - Do NOT assign names randomly or based on default system/session data.
                   - If unsure or confidence is low, omit the speaker mapping entirely (keep generic "Speaker X").
                
                RULES:
                - Map each generic speaker (e.g. Speaker 1, Speaker 2) to the most likely name from the participant list based on context, names mentioned, or greetings.
                - If a speaker cannot be mapped to any participant, omit them from the output object entirely.
                - Assign a confidence score (float between 0.0 and 1.0) indicating how certain you are of this suggestion.
                
                Respond strictly in JSON format matching this structure (no markdown):
                {
                  "Speaker 1": { "name": "Suggested Name", "confidence": 0.95 },
                  "Speaker 2": { "name": "Suggested Name", "confidence": 0.85 }
                }
              `;

              console.log(`[Speaker Mapping] Requesting name suggestions and confidence scores from ${chatModel}...`);
              const mappingResponse = await chatClient.chat.completions.create({
                model: chatModel,
                messages: [{ role: 'user', content: mappingPrompt }],
                response_format: { type: 'json_object' }
              }, { timeout: 45000 });
              
              const rawMappingResponse = mappingResponse.choices[0].message.content || '{}';
              let rawMappingObj = {};
              try {
                rawMappingObj = JSON.parse(rawMappingResponse);
              } catch (e) {
                console.error('[Speaker Mapping] Failed to parse suggested mapping JSON:', e.message);
              }

              // Filter out any "Participant" or empty/generic mappings from suggestedMapping
              suggestedMapping = {};
              for (const [placeholder, val] of Object.entries(rawMappingObj)) {
                let targetName = '';
                if (val && typeof val === 'object') {
                  targetName = val.name || '';
                } else if (val && typeof val === 'string') {
                  targetName = val;
                }
                targetName = targetName.trim().toLowerCase();
                if (targetName && targetName !== 'participant' && targetName !== 'participants' && targetName !== 'unknown' && targetName !== 'n/a') {
                  suggestedMapping[placeholder] = val;
                }
              }

              console.log('[Speaker Mapping] Suggested mappings and confidences after filtering:', JSON.stringify(suggestedMapping));

              // Log diarization details for debugging as requested by Task 4
              const rawDiarizationOutput = chatResponse.choices[0].message.content || '';
              const detectedSpeakerNames = [...new Set(diarizedDialogue.map(d => d.speaker_name).filter(Boolean))];
              
              console.log("========== SPEAKER DIARIZATION DIAGNOSTICS ==========");
              console.log(`Total transcript segments: ${diarizedDialogue.length}`);
              console.log(`Raw diarization output:\n`, rawDiarizationOutput);
              console.log(`Unique speaker IDs detected:`, detectedSpeakerNames);
              console.log(`Speaker confidence mappings:`, JSON.stringify(suggestedMapping, null, 2));
              console.log(`Final speaker count: ${detectedSpeakerNames.length}`);
              console.log("=====================================================");
            }
          }
        } catch (diarizeError) {
          console.warn('[AI] Diarization API failed (falling back to dynamic segments):', diarizeError.message);
          await db.query(
            'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
            [req.user?.id || 1, 'Diarization Failure', `Diarization failed for meeting ID ${meetingId}: ${diarizeError.message}`]
          );
        }
      }

      // 5. Fallback Dynamic Segmenter (No mock dialogue turns injected)
      if (diarizedDialogue.length === 0) {
        if (transcriptText && transcriptText.trim()) {
          console.log('[AI] Diarization skipped or failed. Splitting transcript text into turns dynamically...');
          const sentences = transcriptText
            .split('\n')
            .map(s => s.trim())
            .filter(s => s.length > 0);

          if (sentences.length > 0) {
            diarizedDialogue = sentences.map((sentence, idx) => {
              const speakerNum = (idx % 3) + 1; // cycle Speaker 1, Speaker 2, Speaker 3
              const speaker_name = `Speaker ${speakerNum}`;
              const secondsOffset = idx * 10;
              const h = Math.floor(secondsOffset / 3600).toString().padStart(2, '0');
              const m = Math.floor((secondsOffset % 3600) / 60).toString().padStart(2, '0');
              const s = (secondsOffset % 60).toString().padStart(2, '0');
              const relative_time = `${h}:${m}:${s}`;

              return {
                speaker_name,
                speaker_id: null,
                text: sentence,
                relative_time
              };
            });
          }
        }
      }

      if (diarizedDialogue.length === 0) {
        throw new Error('No speech recognized from the uploaded audio file.');
      }

      // Save recording entry
      const recordResult = await db.query(
        'INSERT INTO recordings (meeting_id, file_path, file_size, duration) VALUES (?, ?, ?, ?)',
        [meetingId, filePath, originalFileSize, durationSecs]
      );
      const recordingId = recordResult.insertId;

      // 6. Save transcripts to database
      for (const turn of diarizedDialogue) {
        let speakerId = turn.speaker_id || null;
        if (!speakerId && turn.speaker_name) {
          const matched = participants.find(p => p.name.toLowerCase().includes(turn.speaker_name.toLowerCase()));
          speakerId = matched ? matched.id : null;
        }

        const relativeSecs = parseHMSToSeconds(turn.relative_time);
        const clockTime = calculateClockTime(meeting.time, relativeSecs);

        const cleanedText = turn.text
          ? turn.text.replace(/\[\s*\d+[a-z]*\s*\d*[a-z]*\s*\d*[a-z]*\s*-\s*\d+[a-z]*\s*\d*[a-z]*\s*\d*[a-z]*\s*\]/gi, '').replace(/\s+/g, ' ').trim()
          : '';

        await db.query(
          'INSERT INTO transcripts (meeting_id, speaker_id, speaker_name, text, timestamp, relative_time) VALUES (?, ?, ?, ?, ?, ?)',
          [meetingId, speakerId, turn.speaker_name || 'Speaker 1', cleanedText, clockTime, turn.relative_time || '00:00:00']
        );
      }

      // 7. Auto-Generate MoM Document
      console.log(`[AI] Generating template-based Minutes of Meeting (MoM) for meeting ID: ${meetingId}`);
      let activeChatMomOpenAI = null;
      if (process.env.OPENROUTER_API_KEY) {
        activeChatMomOpenAI = new OpenAI({
          apiKey: process.env.OPENROUTER_API_KEY,
          baseURL: 'https://openrouter.ai/api/v1'
        });
      } else if (userOpenaiKey && !userOpenaiKey.startsWith('AIzaSy')) {
        activeChatMomOpenAI = new OpenAI({ apiKey: userOpenaiKey });
      } else if (process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.startsWith('AIzaSy')) {
        activeChatMomOpenAI = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      } else if (asrApiKey && asrApiKey.startsWith('nvapi-')) {
        activeChatMomOpenAI = new OpenAI({
          apiKey: asrApiKey,
          baseURL: 'https://integrate.api.nvidia.com/v1'
        });
      }
      
      const mom = await generateMomInternal(meetingId, activeChatMomOpenAI, suggestedMapping);

      // Audit Log Success
      await db.query(
        'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
        [req.user?.id || 1, 'Upload Recording Success', `Transcribed and generated MoM for meeting ID ${meetingId} using ${asrProvider.toUpperCase()} ASR.`]
      );

      res.status(201).json({
        message: 'Audio recording uploaded and processed successfully.',
        recording: {
          id: recordingId,
          meeting_id: meetingId,
          file_path: filePath,
          file_size: originalFileSize,
          duration: durationSecs
        },
        mom
      });

    } catch (processError) {
      console.error('[Upload Processing Failure]:', processError);

      // Extract the best available error message (handles Axios errors with response bodies)
      const axiosErrBody = processError.response?.data?.error;
      const axiosErrMsg = typeof axiosErrBody === 'object'
        ? (axiosErrBody.message || JSON.stringify(axiosErrBody))
        : (typeof axiosErrBody === 'string' ? axiosErrBody : null);
      const specificMessage = axiosErrMsg || processError.message || 'Unknown error';

      // Identify quota / rate-limit errors and give a human-readable explanation
      const httpStatus = processError.response?.status;
      const isQuota = httpStatus === 429 || specificMessage.includes('RESOURCE_EXHAUSTED') || specificMessage.includes('quota');
      const clientMessage = isQuota
        ? `Gemini API quota exceeded (rate limit 429). Please wait a few minutes and try again. Detail: ${specificMessage}`
        : specificMessage;

      // Log failure in database
      try {
        await db.query(
          'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
          [req.user?.id || 1, 'Upload Processing Failure', `Error processing uploaded file: ${clientMessage}`]
        );
      } catch (_) {}

      res.status(500).json({ message: clientMessage, error: specificMessage });
    } finally {
      // Clean up all local files (original upload & transcoded WAV) to prevent storage leaks
      try {
        if (fs.existsSync(absoluteFilePath)) {
          fs.unlinkSync(absoluteFilePath);
          console.log(`[Cleanup] Deleted original upload file: ${absoluteFilePath}`);
        }
      } catch (e) {
        console.error('[Cleanup Warning] Original file delete failed:', e.message);
      }
      try {
        if (convertedWavPath && fs.existsSync(convertedWavPath)) {
          fs.unlinkSync(convertedWavPath);
          console.log(`[Cleanup] Deleted transcoded WAV file: ${convertedWavPath}`);
        }
      } catch (e) {
        console.error('[Cleanup Warning] Transcoded WAV delete failed:', e.message);
      }
    }
  });
};

module.exports = {
  uploadRecording
};
