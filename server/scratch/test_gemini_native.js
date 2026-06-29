const axios = require('axios');
require('dotenv').config();

const apiKey = process.env.OPENAI_API_KEY;
console.log('Testing native Gemini API with key:', apiKey);

async function main() {
  try {
    // Try gemini-2.5-flash
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const response = await axios.post(url, {
      contents: [
        {
          parts: [
            { text: 'Say "Hello World" if you hear me.' }
          ]
        }
      ]
    });
    console.log('Success! Response:', JSON.stringify(response.data, null, 2));
  } catch (err) {
    console.error('Error:', err.response ? { status: err.response.status, data: err.response.data } : err.message);
  }
}

main();
