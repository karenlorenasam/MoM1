const { OpenAI } = require('openai');
require('dotenv').config();

const apiKey = process.env.OPENAI_API_KEY;
console.log('Testing with API key:', apiKey);

const isGemini = apiKey.startsWith('AIzaSy');
console.log('Is Gemini:', isGemini);

const client = new OpenAI({
  apiKey: apiKey,
  baseURL: isGemini ? 'https://generativelanguage.googleapis.com/v1beta/openai/' : undefined
});

async function main() {
  try {
    console.log('Sending chat completion request...');
    const response = await client.chat.completions.create({
      model: isGemini ? 'gemini-2.5-flash' : 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'Say "Hello World" if you hear me.' }]
    }, {
      timeout: 30000
    });
    console.log('Success! Response:', response.choices[0].message.content);
  } catch (err) {
    console.error('Error:', err.message);
  }
}

main();
