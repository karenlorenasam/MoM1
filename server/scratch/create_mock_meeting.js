const db = require('../config/db');

async function createMock() {
  try {
    await db.initDb();
    
    // Check if CS department exists
    const csDeptRes = await db.query("SELECT id FROM departments WHERE name = 'Computer Science'");
    const csDeptId = csDeptRes.rows[0]?.id || 1;
    
    // Get first user
    const userRes = await db.query('SELECT id FROM users LIMIT 1');
    const userId = userRes.rows[0]?.id || 1;
    
    // Insert mock meeting
    const meetingTitle = 'Mock Committee Review Session';
    const date = '2026-06-11';
    const time = '03:30 PM';
    const venue = 'Conference Room 2';
    const agenda = 'Perform mock testing of the minutes generation feature.';
    
    const result = await db.query(
      `INSERT INTO meetings (title, department_id, date, time, venue, organizer_id, agenda, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [meetingTitle, csDeptId, date, time, venue, userId, agenda, 'Scheduled']
    );
    const meetingId = result.insertId;
    console.log(`Created mock meeting with ID: ${meetingId}`);
    
    // Add transcript lines
    await db.query(
      'INSERT INTO transcripts (meeting_id, speaker_name, text, relative_time) VALUES (?, ?, ?, ?)',
      [meetingId, 'Dr. Joyce (HOD)', 'Let us verify that mock minutes are working.', '00:00:00']
    );
    await db.query(
      'INSERT INTO transcripts (meeting_id, speaker_name, text, relative_time) VALUES (?, ?, ?, ?)',
      [meetingId, 'Prof. Rahul (Faculty)', 'Yes, the preview should show the text "TEST MINUTES GENERATED SUCCESSFULLY".', '00:00:10']
    );
    console.log('Mock segments inserted.');
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

createMock();
