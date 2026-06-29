const db = require('../config/db');

async function main() {
  await db.initDb();
  
  // Find the ID of the meeting containing "kay kay"
  const meetingsRes = await db.query('SELECT id, title FROM meetings');
  console.log('Current meetings before cleanup:', meetingsRes.rows);

  const kayKayMeeting = meetingsRes.rows.find(m => m.title.trim().toLowerCase() === 'kay kay');
  if (!kayKayMeeting) {
    console.error('Could not find a meeting with title "kay kay". Aborting deletion.');
    process.exit(1);
  }
  
  const targetId = kayKayMeeting.id;
  console.log(`Target meeting to KEEP: "${kayKayMeeting.title}" with ID: ${targetId}`);

  // Delete all others manually to guarantee no constraint violations
  console.log('Deleting from participants...');
  await db.query('DELETE FROM participants WHERE meeting_id != ?', [targetId]);
  
  console.log('Deleting from transcripts...');
  await db.query('DELETE FROM transcripts WHERE meeting_id != ?', [targetId]);
  
  console.log('Deleting from minutes_of_meeting...');
  await db.query('DELETE FROM minutes_of_meeting WHERE meeting_id != ?', [targetId]);
  
  console.log('Deleting from mom_comments...');
  await db.query('DELETE FROM mom_comments WHERE meeting_id != ?', [targetId]);
  
  console.log('Deleting from recordings...');
  await db.query('DELETE FROM recordings WHERE meeting_id != ?', [targetId]);
  
  console.log('Deleting from meetings...');
  const delRes = await db.query('DELETE FROM meetings WHERE id != ?', [targetId]);
  console.log(`Deleted ${delRes.changes || delRes.affectedRows || 'unknown number of'} other meetings.`);

  const remainingMeetings = await db.query('SELECT id, title FROM meetings');
  console.log('Remaining meetings in database:', remainingMeetings.rows);
}

main().catch(console.error).finally(() => process.exit(0));
