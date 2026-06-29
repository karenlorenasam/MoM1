const fs = require('fs');
const path = require('path');

const dir = '/Users/karenlorena/Downloads';
const files = [
  'Mom test audio-1.m4a',
  'Mom test audio.m4a',
  'audio.m4a',
  'audio1.m4a',
  'ranjith.mp3',
  'ravi.mp3'
];

files.forEach(f => {
  const p = path.join(dir, f);
  if (fs.existsSync(p)) {
    const stat = fs.statSync(p);
    console.log(`${f}: ${stat.size} bytes`);
  } else {
    console.log(`${f}: NOT FOUND`);
  }
});
