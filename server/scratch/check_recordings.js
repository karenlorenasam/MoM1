const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, '../../zoom_mom.sqlite');
const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    process.exit(1);
  }
});

db.serialize(() => {
  console.log('=== RECORDINGS ===');
  db.all('SELECT * FROM recordings ORDER BY id DESC LIMIT 15', [], (err, rows) => {
    if (err) console.error(err);
    console.log(JSON.stringify(rows, null, 2));
  });

  console.log('\n=== MEETINGS ===');
  db.all('SELECT id, title, status FROM meetings ORDER BY id DESC LIMIT 15', [], (err, rows) => {
    if (err) console.error(err);
    console.log(JSON.stringify(rows, null, 2));
    db.close();
  });
});
