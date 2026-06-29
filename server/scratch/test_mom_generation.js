const db = require('../config/db');
const { generateMomInternal } = require('../controllers/momController');
require('dotenv').config();

async function runTest() {
  console.log('=== Starting End-to-End MoM Generation E2E Test ===');
  try {
    await db.initDb();
    
    // 1. Create a mock meeting for testing
    const meetingTitle = 'Budget and Finance Planning Board';
    const date = '2026-06-11';
    const time = '02:00 PM';
    const venue = 'Conference Room 1';
    const agenda = 'Review first quarter budget, discuss hiring priorities, and decide hardware allocation.';
    
    // We get the CS department ID if exists
    const csDeptRes = await db.query("SELECT id FROM departments WHERE name = 'Computer Science'");
    const csDeptId = csDeptRes.rows[0]?.id || 1;
    
    const organizerRes = await db.query("SELECT id FROM users LIMIT 1");
    const organizerId = organizerRes.rows[0]?.id || 1;
    
    // Seed Template: "Executive Summary Only"
    // Check if it exists or seed it
    let templateId = 'executive';
    
    const meetingResult = await db.query(
      `INSERT INTO meetings (title, department_id, date, time, venue, organizer_id, agenda, status, template_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [meetingTitle, csDeptId, date, time, venue, organizerId, agenda, 'Scheduled', templateId]
    );
    const meetingId = meetingResult.insertId;
    console.log(`Created test meeting with ID: ${meetingId}`);
    
    // 2. Add participants
    await db.query(
      'INSERT INTO participants (meeting_id, user_id, attendance_status) VALUES (?, ?, ?)',
      [meetingId, organizerId, 'Present']
    );
    
    // 3. Add transcript lines (short transcript)
    const transcriptLines = [
      { speaker_name: 'Dr. Joyce (HOD)', text: 'Thank you for coming. Today we need to approve the first quarter budget of 50,000 rupees.' },
      { speaker_name: 'Prof. Rahul (Faculty)', text: 'I agree with the budget allocation. Let us also allocate 10,000 rupees specifically for new lab monitors.' },
      { speaker_name: 'Dr. Joyce (HOD)', text: 'Excellent, that is approved. We will finalize the hardware purchase list by Friday.' }
    ];
    
    for (const turn of transcriptLines) {
      await db.query(
        'INSERT INTO transcripts (meeting_id, speaker_name, text, relative_time) VALUES (?, ?, ?, ?)',
        [meetingId, turn.speaker_name, turn.text, '00:00:00']
      );
    }
    console.log('Seeded transcript segments.');

    // 4. Run the generation pipeline
    console.log('Triggering MoM generation...');
    const startTime = Date.now();
    const momResult = await generateMomInternal(meetingId);
    const duration = (Date.now() - startTime) / 1000;
    
    console.log(`\n=== MoM Generation Results (Time taken: ${duration.toFixed(2)}s) ===`);
    console.log('Returned Object Structure:', JSON.stringify(momResult, null, 2));
    
    // Assertions
    if (!momResult) throw new Error('Result is empty!');
    if (!momResult.summary) throw new Error('Summary is missing!');
    if (!momResult.sections || !Array.isArray(momResult.sections)) throw new Error('Sections list is invalid or missing!');
    
    console.log('\n✅ E2E TEST PASSED SUCCESSFULLY!');
    
    // Clean up
    await db.query('DELETE FROM meetings WHERE id = ?', [meetingId]);
    await db.query('DELETE FROM transcripts WHERE meeting_id = ?', [meetingId]);
    await db.query('DELETE FROM participants WHERE meeting_id = ?', [meetingId]);
    await db.query('DELETE FROM minutes_of_meeting WHERE meeting_id = ?', [meetingId]);
    console.log('Cleaned up test data.');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ E2E Test Failed:', err.message);
    process.exit(1);
  }
}

runTest();
