const db = require('../config/db');

async function main() {
  await db.initDb();
  const res = await db.query('SELECT * FROM templates');
  console.log('Templates in Database:', JSON.stringify(res.rows, null, 2));
  process.exit(0);
}

main();
