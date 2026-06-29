const db = require('../config/db');

async function main() {
  await db.initDb();
  console.log('--- ALL USERS ---');
  const users = await db.query('SELECT id, name, email, role FROM users');
  console.log(users.rows);
}

main().catch(console.error).finally(() => process.exit(0));
