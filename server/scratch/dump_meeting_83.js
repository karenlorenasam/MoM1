const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');

const dbPath = path.resolve(__dirname, '../../zoom_mom.sqlite');

const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    process.exit(1);
  }
});

db.serialize(() => {
  console.log('=== MEETING DETAILS ===');
  db.get('SELECT * FROM meetings WHERE id = 83', [], (err, row) => {
    if (err) console.error(err);
    console.log(JSON.stringify(row, null, 2));
  });

  console.log('\n=== RECORDING DETAILS ===');
  db.all('SELECT * FROM recordings WHERE meeting_id = 83', [], (err, rows) => {
    if (err) console.error(err);
    console.log(JSON.stringify(rows, null, 2));
  });

  console.log('\n=== TRANSCRIPT ENTRIES ===');
  db.all('SELECT id, speaker_id, speaker_name, speaker_zoom_id, text, relative_time FROM transcripts WHERE meeting_id = 83 ORDER BY id ASC', [], (err, rows) => {
    if (err) console.error(err);
    rows.forEach((r, idx) => {
      console.log(`[${idx}] ${r.relative_time} - ${r.speaker_name || 'NULL'} (${r.speaker_zoom_id || 'NULL'}): ${r.text}`);
    });
  });

  console.log('\n=== GENERATED MOM ===');
  db.all('SELECT * FROM minutes_of_meeting WHERE meeting_id = 83', [], (err, rows) => {
    if (err) console.error(err);
    console.log(JSON.stringify(rows, null, 2));
    db.close();
  });
});
