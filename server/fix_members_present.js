const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('/Users/karenlorena/Desktop/anti gravity/zoom_mom.sqlite');

const toTitleCase = (str) => str.replace(/\b\w/g, ch => ch.toUpperCase());
const GENERIC_PLACEHOLDERS = ['participant', 'participants', 'unknown', 'n/a'];

db.get('SELECT id, sections FROM minutes_of_meeting WHERE meeting_id = 92', [], (err, row) => {
  if (err || !row) { console.error('Error or no row:', err); db.close(); return; }
  
  // Get transcripts
  db.all('SELECT DISTINCT speaker_name FROM transcripts WHERE meeting_id = 92 ORDER BY id ASC', [], (err2, rows) => {
    if (err2) { console.error(err2); db.close(); return; }
    
    const rawSpeakers = rows.map(r => r.speaker_name).filter(Boolean);
    const uniqueSpeakers = [...new Set(
      rawSpeakers
        .filter(n => !GENERIC_PLACEHOLDERS.includes(n.trim().toLowerCase()))
        .map(n => toTitleCase(n.trim()))
    )];
    
    console.log('Raw speakers from DB:', rawSpeakers);
    console.log('Clean speakers after fix:', uniqueSpeakers);
    
    let sections = [];
    try { sections = JSON.parse(row.sections); } catch(e) { console.error('parse error', e); }
    
    const membersContent = 'Number of members present: ' + uniqueSpeakers.length + '\n\n' + 
      (uniqueSpeakers.length > 0 ? uniqueSpeakers.map(n => '• ' + n).join('\n') : 'Nil');
    
    const signatureList = uniqueSpeakers.length > 0 ? uniqueSpeakers : ['Speaker 1'];
    const signaturesContent = signatureList.map((m, i) => m + (i === 0 ? ' - Head of the Department' : '')).join('\n\n');
    
    sections = sections.map(s => {
      if (s.id === 'members' || s.id === 'attendance') return { ...s, content: membersContent };
      if (s.id === 'signatures' || s.id === 'signatures-block') return { ...s, content: signaturesContent };
      return s;
    });
    
    db.run('UPDATE minutes_of_meeting SET sections = ? WHERE meeting_id = 92', [JSON.stringify(sections)], function(err3) {
      if (err3) { console.error('Update error:', err3); }
      else { console.log('SUCCESS: Members Present updated. Changes:', this.changes); }
      console.log('\nNew Members Present content:\n' + membersContent);
      db.close();
    });
  });
});
