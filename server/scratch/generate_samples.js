const db = require('../config/db');
const fs = require('fs');
const path = require('path');
const exportController = require('../controllers/exportController');

async function main() {
  console.log('Initializing database...');
  await db.initDb();

  console.log('Generating test PDF and DOCX files for meeting 107...');

  const pdfRes = {
    buffers: [],
    setHeader(name, val) {
      console.log(`[PDF Header] ${name}: ${val}`);
    },
    on(event, cb) {
      return this;
    },
    once(event, cb) {
      return this;
    },
    emit(event) {
      return this;
    },
    write(chunk) {
      this.buffers.push(chunk);
      return true;
    },
    send(buffer) {
      this.buffers.push(buffer);
      this.end();
    },
    end() {
      const finalBuffer = Buffer.concat(this.buffers);
      const outPath = path.join(__dirname, 'sample_mom_107.pdf');
      fs.writeFileSync(outPath, finalBuffer);
      console.log(`✓ Sample PDF written successfully to: ${outPath} (${finalBuffer.length} bytes)`);
    },
    status(code) {
      console.log(`[PDF Status] ${code}`);
      return this;
    },
    json(obj) {
      console.error('[PDF Error JSON]:', obj);
    }
  };

  const docxRes = {
    buffer: null,
    setHeader(name, val) {
      console.log(`[DOCX Header] ${name}: ${val}`);
    },
    send(buffer) {
      this.buffer = buffer;
      const outPath = path.join(__dirname, 'sample_mom_107.docx');
      fs.writeFileSync(outPath, buffer);
      console.log(`✓ Sample DOCX written successfully to: ${outPath} (${buffer.length} bytes)`);
    },
    status(code) {
      console.log(`[DOCX Status] ${code}`);
      return this;
    },
    json(obj) {
      console.error('[DOCX Error JSON]:', obj);
    }
  };

  const req = {
    params: { meetingId: 107 },
    query: {}
  };

  await exportController.exportToPDF(req, pdfRes);
  await exportController.exportToDOCX(req, docxRes);

  console.log('Sample generation complete.');
  process.exit(0);
}

main().catch(err => {
  console.error('Error generating samples:', err);
  process.exit(1);
});
