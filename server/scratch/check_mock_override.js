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
  db.all('SELECT * FROM audit_logs WHERE action = "Test Mock ASR Text" ORDER BY id DESC', [], (err, rows) => {
    if (err) {
      console.error(err);
    } else {
      console.log('Test Mock ASR Text rows found:', rows.length);
      console.log(JSON.stringify(rows, null, 2));
    }
    db.close();
  });
});
