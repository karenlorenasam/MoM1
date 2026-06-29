const db = require('./config/db');
const fs = require('fs');
const path = require('path');

const cleanDatabaseAndUploads = async () => {
  try {
    console.log('🔄 Connecting to database...');
    await db.initDb();

    console.log('🗑️ Clearing meeting-related tables...');
    await db.query('DELETE FROM action_items');
    await db.query('DELETE FROM mom_comments');
    await db.query('DELETE FROM minutes_of_meeting');
    await db.query('DELETE FROM generated_minutes');
    await db.query('DELETE FROM agenda_items');
    await db.query('DELETE FROM transcripts');
    await db.query('DELETE FROM recordings');
    await db.query('DELETE FROM meeting_notes');
    await db.query('DELETE FROM participants');
    await db.query('DELETE FROM meetings');
    console.log('✅ Database meeting tables cleared.');

    // Clear uploads folder
    const uploadsDir = path.resolve(__dirname, '../uploads');
    console.log(`📂 Cleaning uploads folder at: ${uploadsDir}`);
    if (fs.existsSync(uploadsDir)) {
      const files = fs.readdirSync(uploadsDir);
      let count = 0;
      for (const file of files) {
        // Keep gitkeep or similar if present, delete all audio/transcoded files
        if (file !== '.gitkeep') {
          fs.unlinkSync(path.join(uploadsDir, file));
          count++;
        }
      }
      console.log(`✅ Deleted ${count} files from uploads directory.`);
    }

    console.log('🎉 Clean slate successfully prepared! Ready to sell to client.');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error during cleanup:', err.stack);
    process.exit(1);
  }
};

cleanDatabaseAndUploads();
