const db = require('../config/db');

async function checkMom() {
  try {
    await db.initDb();
    const result = await db.query('SELECT * FROM minutes_of_meeting WHERE meeting_id = 95');
    console.log('Minutes of Meeting:');
    console.log(JSON.stringify(result.rows, null, 2));
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

checkMom();
