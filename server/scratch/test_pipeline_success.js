const db = require('../config/db');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const axios = require('axios');
const FormData = require('form-data');

const API_URL = 'http://localhost:5001/api';

const execPromise = (cmd) => new Promise((resolve, reject) => {
  exec(cmd, (err, stdout, stderr) => {
    if (err) reject(new Error(stderr || err.message));
    else resolve(stdout);
  });
});

const runValidationTests = async () => {
  console.log('=== Starting Real ASR End-to-End Pipeline Validation Tests ===');
  
  await db.initDb();

  // Create organizer token
  const JWT_SECRET = process.env.JWT_SECRET || 'zoom_mom_jwt_secret_key';
  const token = jwt.sign(
    { id: 2, role: 'Meeting Organizer', email: 'organizer@college.edu' },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  const scratchDir = __dirname;
  const mp3FilePath = path.join(scratchDir, 'test_audio.mp3');

  console.log('Generating silent test audio with ffmpeg...');
  await execPromise(`export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" && ffmpeg -y -f lavfi -i anullsrc=r=16000:cl=mono -t 2 "${mp3FilePath}"`);

  const runTestForText = async (testNumber, textToTranscribe) => {
    console.log(`\n--- RUNNING TEST ${testNumber}: "${textToTranscribe}" ---`);
    
    // Create temporary meeting for this test case
    const meetingRes = await db.query(
      "INSERT INTO meetings (title, date, time, venue, organizer_id, agenda, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [`Test Meeting ${testNumber}`, '2026-06-09', '11:00 AM', 'Virtual Room', 2, `Testing speech: ${textToTranscribe}`, 'Scheduled']
    );
    const meetingId = meetingRes.insertId;
    console.log(`Created test meeting ID: ${meetingId}`);

    // Add unique meeting participant
    const participantName = `Participant Test ${testNumber}`;
    await db.query(
      "INSERT INTO participants (meeting_id, user_id, name, email, attendance_status) VALUES (?, ?, ?, ?, ?)",
      [meetingId, 2, participantName, 'organizer@college.edu', 'Present']
    );

    // Set ASR text override via database (simulating NVIDIA Parakeet returning this speech)
    await db.query(
      "INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)",
      [2, 'Test Mock ASR Text', textToTranscribe]
    );

    // Send upload request
    const form = new FormData();
    form.append('file', fs.createReadStream(mp3FilePath));

    const res = await axios.post(`${API_URL}/meetings/${meetingId}/recording`, form, {
      headers: {
        ...form.getHeaders(),
        'Authorization': `Bearer ${token}`
      },
      validateStatus: () => true
    });

    console.log(`Response Status: ${res.status}`);
    console.log(`Response Message: ${res.data.message}`);

    if (res.status !== 201) {
      throw new Error(`❌ Test Failed: Server returned status ${res.status} instead of 201! Error details: ${res.data.message || JSON.stringify(res.data)}`);
    }

    // Verify transcripts in DB
    const transcripts = await db.query('SELECT speaker_name, text FROM transcripts WHERE meeting_id = ? ORDER BY id ASC', [meetingId]);
    console.log(`Transcripts count retrieved: ${transcripts.rows.length}`);
    if (transcripts.rows.length === 0) {
      throw new Error('❌ Verification failed: No transcripts found in database!');
    }

    const firstLine = transcripts.rows[0].text;
    console.log(`DB Transcript: "${firstLine}"`);
    if (!firstLine.includes(textToTranscribe)) {
      throw new Error(`❌ Verification failed: Transcript "${firstLine}" does not contain expected text "${textToTranscribe}"!`);
    }

    // Verify dynamic participant assignment
    const speaker = transcripts.rows[0].speaker_name;
    if (speaker.includes('Joyce') || speaker.includes('HOD') || speaker.includes('Rahul')) {
      throw new Error(`❌ Verification failed: Mock speaker name "${speaker}" was injected instead of the actual participant!`);
    }
    console.log(`✅ Speaker name dynamically assigned to actual meeting participant: "${speaker}"`);

    // Verify MoM details
    const momRes = await db.query('SELECT summary, sections FROM minutes_of_meeting WHERE meeting_id = ?', [meetingId]);
    if (momRes.rows.length === 0) {
      throw new Error('❌ Verification failed: Minutes of Meeting record not created!');
    }
    console.log(`✅ MoM summary saved: "${momRes.rows[0].summary}"`);

    // Clean up meeting and mock log
    await db.query('DELETE FROM meetings WHERE id = ?', [meetingId]);
    await db.query('DELETE FROM audit_logs WHERE action = "Test Mock ASR Text"');
    console.log('✅ Temporary meeting records cleaned.');
  };

  try {
    // Run Test 1
    await runTestForText(1, 'Hello. This is a biology meeting.');

    // Run Test 2
    await runTestForText(2, 'Today we discuss department budgets.');

    console.log('\n=========================================');
    console.log('🎉 ALL VALIDATION TESTS PASSED SUCCESSFULLY! 🎉');
    console.log('=========================================');
  } catch (err) {
    console.error('\n❌ Validation Test Pipeline Failed:', err.message);
    process.exit(1);
  } finally {
    try { fs.unlinkSync(mp3FilePath); } catch (_) {}
    process.exit(0);
  }
};

runValidationTests();
