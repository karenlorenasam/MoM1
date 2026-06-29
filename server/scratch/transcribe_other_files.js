const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');
const { exec } = require('child_process');

const apiKey = 'AIzaSyBJzh4P1uObZuv9smCC_G2CAVE22xg7fiw';

const convertToMonoWav = (inputPath, outputPath) => {
  return new Promise((resolve, reject) => {
    const cmd = `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" && ffmpeg -y -i "${inputPath}" -ar 16000 -ac 1 -c:a pcm_s16le "${outputPath}"`;
    exec(cmd, (err, stdout, stderr) => {
      if (err) reject(err);
      else resolve(outputPath);
    });
  });
};

const transcribeFile = async (filePath) => {
  if (!fs.existsSync(filePath)) {
    return 'FILE NOT FOUND';
  }
  const baseName = `temp_${Date.now()}_${path.basename(filePath)}.wav`;
  const wavPath = path.join(__dirname, baseName);
  
  try {
    await convertToMonoWav(filePath, wavPath);
    
    const uploadForm = new FormData();
    uploadForm.append('metadata', JSON.stringify({
      file: { display_name: `test_${Date.now()}` }
    }), { contentType: 'application/json' });
    uploadForm.append('file', fs.createReadStream(wavPath), {
      contentType: 'audio/wav',
      filename: path.basename(wavPath)
    });

    const uploadResponse = await axios.post(
      `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey}`,
      uploadForm,
      {
        headers: {
          ...uploadForm.getHeaders(),
          'X-Goog-Upload-Protocol': 'multipart'
        },
        maxContentLength: Infinity,
        maxBodyLength: Infinity
      }
    );

    const fileUri = uploadResponse.data.file.uri;

    // Wait 3 seconds for file processing
    await new Promise(resolve => setTimeout(resolve, 3000));

    const response = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
      contents: [{
        parts: [
          { fileData: { mimeType: 'audio/wav', fileUri } },
          { text: 'Transcribe the first 45 seconds of this audio accurately. Verbatim only.' }
        ]
      }]
    });

    // Cleanup
    try { await axios.delete(`${fileUri}?key=${apiKey}`); } catch (e) {}
    try { fs.unlinkSync(wavPath); } catch (e) {}

    const text = response.data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return text.trim();
  } catch (e) {
    try { fs.unlinkSync(wavPath); } catch (ex) {}
    return `Error: ${e.message}`;
  }
};

(async () => {
  const files = [
    '/Users/karenlorena/Downloads/audio.m4a',
    '/Users/karenlorena/Downloads/audio1.m4a',
    '/Users/karenlorena/Downloads/ranjith.mp3',
    '/Users/karenlorena/Downloads/ravi.mp3'
  ];

  for (const f of files) {
    const text = await transcribeFile(f);
    console.log(`\n=== TRANSCRIPT FOR ${f} ===`);
    console.log(text);
  }
})();
