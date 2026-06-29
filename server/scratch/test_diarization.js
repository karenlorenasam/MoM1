const db = require('../config/db');
const { OpenAI } = require('openai');
require('dotenv').config();

async function main() {
  await db.initDb();
  
  // Fetch the flat transcript text from meeting 95
  const rows = await db.query('SELECT text FROM transcripts WHERE meeting_id = 95 ORDER BY relative_time ASC, id ASC');
  const rawText = rows.rows.map(r => r.text).join(' ');
  console.log(`[Test] Raw transcript character length: ${rawText.length}`);

  const openRouterKey = process.env.OPENROUTER_API_KEY;
  if (!openRouterKey) {
    console.error('No OPENROUTER_API_KEY in .env');
    process.exit(1);
  }

  const client = new OpenAI({
    apiKey: openRouterKey,
    baseURL: 'https://openrouter.ai/api/v1'
  });

  const prompt = `
    You are an AI meeting diarization expert.
    Analyze the raw transcript text below, which is a continuous stream of words without speaker attributes.
    This meeting has a conversation between exactly 4 participants:
    1. Dr. Joyce (HOD / Meeting Organizer / Host)
    2. David (Quality Assurance lead)
    3. Michael (Infrastructure / Database engineer)
    4. Sarah (Product/Client manager, discussing client requests)
    There might also be a backend developer contributing to the conversation.
    
    YOUR TASK:
    1. Reconstruct a dialogue transcript. Break the raw text into individual, logical spoken turns.
    2. Use context, conversation flow (e.g. questions and answers, greetings, topic transitions), and the names addressed in the text to identify WHO is speaking for each turn.
    3. Assign the correct speaker name to each turn. Do NOT use generic placeholders like "Speaker 1" if the speaker can be identified as Joyce/Dr. Joyce, David, Michael, or Sarah based on context (e.g., when someone is asked a question like "David, can you provide an update?" and then answers "Sure...", or when Sarah is asked and responds, or when Joyce asks the questions).
    4. Ensure every turn has a speaker name. Never leave a speaker name empty. If a speaker cannot be identified as Joyce, David, Michael, or Sarah, identify them as "Speaker 1", "Speaker 2", etc. consistently based on their voice/role in the context.
    5. Maintain the verbatim text for each turn.
    
    Raw Transcript:
    ${rawText}
    
    Respond strictly in JSON format matching this structure:
    {
      "dialogue": [
        {
          "speaker_name": "Dr. Joyce (HOD)",
          "text": "verbatim text"
        },
        {
          "speaker_name": "David",
          "text": "verbatim text"
        }
      ]
    }
  `;

  console.log('Sending request to OpenRouter (openai/gpt-oss-120b)...');
  try {
    const response = await client.chat.completions.create({
      model: 'openai/gpt-oss-120b',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' }
    });

    const content = response.choices[0].message.content;
    console.log('--- RESPONSE ---');
    console.log(content);
    
    const parsed = JSON.parse(content);
    const uniqueSpeakers = [...new Set(parsed.dialogue.map(d => d.speaker_name))];
    console.log('--- UNIQUE SPEAKERS DETECTED ---');
    console.log(uniqueSpeakers);
  } catch (err) {
    console.error('Request failed:', err);
  }
}

main().catch(console.error).finally(() => process.exit(0));
