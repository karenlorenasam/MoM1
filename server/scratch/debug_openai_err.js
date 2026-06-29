const { OpenAI } = require('openai');
require('dotenv').config();

const apiKey = process.env.OPENAI_API_KEY;
const client = new OpenAI({
  apiKey: apiKey,
  baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/'
});

async function main() {
  try {
    const response = await client.chat.completions.create({
      model: 'gemini-2.5-flash',
      messages: [{ role: 'user', content: 'Return a JSON containing key "greeting" with value "hello".' }],
      response_format: { type: 'json_object' }
    });
    console.log('Success:', response.choices[0].message.content);
  } catch (err) {
    console.error('Error Status:', err.status);
    console.error('Error Name:', err.name);
    console.error('Error Message:', err.message);
    if (err.response) {
      console.error('Response Headers:', err.response.headers);
    }
  }
}

main();
