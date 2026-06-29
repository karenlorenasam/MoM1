const db = require('../config/db');

async function listMeetings() {
  try {
    await db.initDb();
    const result = await db.query('SELECT id, title, agenda, status FROM meetings');
    console.log('Meetings in database:');
    console.log(JSON.stringify(result.rows, null, 2));
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

listMeetings();
