const fs = require('fs');
const path = require('path');

const src = '/Users/karenlorena/.gemini/antigravity/brain/d8e70bf6-3f2b-491f-9f03-0867d8181912/luxury_meeting_space_1779774140077.png';
const dest = '/Users/karenlorena/Desktop/anti gravity/client/public/luxury_meeting_space.png';

try {
  fs.copyFileSync(src, dest);
  console.log('Image copied successfully to ' + dest);
} catch (err) {
  console.error('Error copying file:', err);
  process.exit(1);
}
