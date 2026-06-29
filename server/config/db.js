const mysql = require('mysql2/promise');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

let mysqlConn = null;
let sqliteDb = null;
let isSqlite = false;

// Initialize Database
const initDb = async () => {
  // Try connecting to MySQL first
  if (process.env.DB_HOST && process.env.DB_NAME) {
    try {
      console.log('Attempting to connect to MySQL...');
      mysqlConn = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        port: parseInt(process.env.DB_PORT || '3306')
      });
      console.log('MySQL connected successfully.');
      isSqlite = false;
      await runMysqlMigrations();
      await seedDefaultData();
      return;
    } catch (err) {
      console.warn('MySQL connection failed. Falling back to SQLite.');
      console.warn('Error detail:', err.message);
      mysqlConn = null;
    }
  } else {
    console.log('No MySQL configuration found. Using SQLite fallback.');
  }

  // SQLite Fallback
  isSqlite = true;
  const dbPath = path.resolve(__dirname, '../../zoom_mom.sqlite');
  console.log(`Initializing SQLite database at: ${dbPath}`);
  
  sqliteDb = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Error opening SQLite database:', err.message);
    } else {
      console.log('SQLite database connected.');
    }
  });

  await runSqliteMigrations();

  // Safe SQLite Alter Tables — ignore errors if column already exists
  const safeAlter = (sql) => new Promise((resolve) => sqliteDb.run(sql, () => resolve()));

  await safeAlter("ALTER TABLE users ADD COLUMN subscription_tier TEXT DEFAULT 'Free'");
  await safeAlter("ALTER TABLE transcripts ADD COLUMN speaker_name TEXT");
  await safeAlter("ALTER TABLE transcripts ADD COLUMN speaker_zoom_id TEXT");
  await safeAlter("ALTER TABLE transcripts ADD COLUMN relative_time TEXT DEFAULT '00:00:00'");

  // Zoom-specific columns
  await safeAlter("ALTER TABLE meetings ADD COLUMN zoom_meeting_id TEXT");
  await safeAlter("ALTER TABLE meetings ADD COLUMN scheduled_time TEXT");
  await safeAlter("ALTER TABLE meetings ADD COLUMN template_id TEXT");
  await safeAlter("ALTER TABLE participants ADD COLUMN zoom_id TEXT");
  await safeAlter("ALTER TABLE participants ADD COLUMN name TEXT");
  await safeAlter("ALTER TABLE participants ADD COLUMN email TEXT");
  await safeAlter("ALTER TABLE participants ADD COLUMN join_time TEXT");
  await safeAlter("ALTER TABLE participants ADD COLUMN leave_time TEXT");
  await safeAlter("ALTER TABLE participants ADD COLUMN duration INTEGER DEFAULT 0");
  await safeAlter("ALTER TABLE participants ADD COLUMN is_host INTEGER DEFAULT 0");
  await safeAlter("ALTER TABLE minutes_of_meeting ADD COLUMN sections TEXT");
  await safeAlter("ALTER TABLE minutes_of_meeting ADD COLUMN speaker_mapping TEXT");
  await safeAlter("ALTER TABLE minutes_of_meeting ADD COLUMN detected_speakers TEXT");

  // Backfill speaker names
  await new Promise((resolve) => {
    sqliteDb.run(`UPDATE transcripts SET speaker_name = (SELECT name FROM users WHERE users.id = transcripts.speaker_id) WHERE speaker_name IS NULL AND speaker_id IS NOT NULL`, () => resolve());
  });

  await seedDefaultData();
};

// MySQL Migrations
const runMysqlMigrations = async () => {
  console.log('Running MySQL migrations...');
  
  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS departments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE,
      description TEXT
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(150) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(50) DEFAULT 'Participant' NOT NULL,
      department_id INT,
      subscription_tier VARCHAR(50) DEFAULT 'Free',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
    ) ENGINE=InnoDB;
  `);

  try {
    await mysqlConn.query("ALTER TABLE users ADD COLUMN subscription_tier VARCHAR(50) DEFAULT 'Free'");
  } catch (err) {
    // Ignore duplicate column error
  }

  try {
    await mysqlConn.query("ALTER TABLE transcripts ADD COLUMN speaker_name VARCHAR(100)");
  } catch (err) {}
  try {
    await mysqlConn.query("ALTER TABLE transcripts ADD COLUMN speaker_zoom_id VARCHAR(100)");
  } catch (err) {}
  try {
    await mysqlConn.query("ALTER TABLE transcripts ADD COLUMN relative_time VARCHAR(20) DEFAULT '00:00:00'");
  } catch (err) {}

  try {
    await mysqlConn.query(`
      UPDATE transcripts t
      JOIN users u ON t.speaker_id = u.id
      SET t.speaker_name = u.name
      WHERE t.speaker_name IS NULL AND t.speaker_id IS NOT NULL
    `);
  } catch (err) {}

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS meetings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      department_id INT,
      date DATE,
      time VARCHAR(20),
      venue VARCHAR(255) DEFAULT 'Zoom',
      organizer_id INT,
      zoom_meeting_id VARCHAR(100),
      scheduled_time DATETIME,
      agenda TEXT,
      status VARCHAR(50) DEFAULT 'Scheduled' NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
      FOREIGN KEY (organizer_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB;
  `);

  try { await mysqlConn.query("ALTER TABLE meetings ADD COLUMN zoom_meeting_id VARCHAR(100)"); } catch (e) {}
  try { await mysqlConn.query("ALTER TABLE meetings ADD COLUMN scheduled_time DATETIME"); } catch (e) {}

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS participants (
      id INT AUTO_INCREMENT PRIMARY KEY,
      meeting_id INT,
      user_id INT,
      zoom_id VARCHAR(100),
      name VARCHAR(150),
      email VARCHAR(150),
      join_time DATETIME,
      leave_time DATETIME,
      duration INT DEFAULT 0,
      is_host BOOLEAN DEFAULT FALSE,
      attendance_status VARCHAR(50) DEFAULT 'Present' NOT NULL,
      speaking_duration INT DEFAULT 0,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  try { await mysqlConn.query("ALTER TABLE participants ADD COLUMN zoom_id VARCHAR(100)"); } catch (e) {}
  try { await mysqlConn.query("ALTER TABLE participants ADD COLUMN name VARCHAR(150)"); } catch (e) {}
  try { await mysqlConn.query("ALTER TABLE participants ADD COLUMN email VARCHAR(150)"); } catch (e) {}
  try { await mysqlConn.query("ALTER TABLE participants ADD COLUMN join_time DATETIME"); } catch (e) {}
  try { await mysqlConn.query("ALTER TABLE participants ADD COLUMN leave_time DATETIME"); } catch (e) {}
  try { await mysqlConn.query("ALTER TABLE participants ADD COLUMN duration INT DEFAULT 0"); } catch (e) {}
  try { await mysqlConn.query("ALTER TABLE participants ADD COLUMN is_host BOOLEAN DEFAULT FALSE"); } catch (e) {}

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS meeting_notes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      meeting_id INT UNIQUE,
      content LONGTEXT,
      author VARCHAR(150) DEFAULT 'AI Assistant',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS recordings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      meeting_id INT,
      file_path VARCHAR(255) NOT NULL,
      file_size INT DEFAULT 0,
      duration INT DEFAULT 0,
      uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS transcripts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      meeting_id INT,
      speaker_id INT,
      speaker_name VARCHAR(100),
      speaker_zoom_id VARCHAR(100),
      text TEXT NOT NULL,
      timestamp VARCHAR(20),
      relative_time VARCHAR(20) DEFAULT '00:00:00',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
      FOREIGN KEY (speaker_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS agenda_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      meeting_id INT,
      topic VARCHAR(255) NOT NULL,
      description TEXT,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS generated_minutes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      meeting_id INT UNIQUE,
      title VARCHAR(255) NOT NULL,
      date DATE NOT NULL,
      time VARCHAR(20) NOT NULL,
      venue VARCHAR(255) NOT NULL,
      summary TEXT,
      decisions TEXT,
      next_meeting_date DATE,
      status VARCHAR(50) DEFAULT 'Draft' NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS minutes_of_meeting (
      id INT AUTO_INCREMENT PRIMARY KEY,
      meeting_id INT UNIQUE,
      summary TEXT,
      agenda_discussion TEXT,
      decisions TEXT,
      action_items TEXT,
      sections LONGTEXT,
      status VARCHAR(50) DEFAULT 'Draft' NOT NULL,
      faculty_signature VARCHAR(150),
      hod_signature VARCHAR(150),
      principal_signature VARCHAR(150),
      recommendations TEXT,
      benediction TEXT,
      template_id INT,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS templates (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      description VARCHAR(255),
      department VARCHAR(100),
      committee VARCHAR(100),
      sections TEXT,
      created_by INT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS mom_comments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      meeting_id INT,
      user_id INT,
      user_name VARCHAR(100) NOT NULL,
      user_role VARCHAR(50) NOT NULL,
      comment TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS action_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      meeting_id INT,
      task TEXT NOT NULL,
      assigned_to INT,
      deadline VARCHAR(50),
      priority VARCHAR(20) DEFAULT 'Medium' NOT NULL,
      status VARCHAR(20) DEFAULT 'Pending' NOT NULL,
      FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
      FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT,
      title VARCHAR(150) NOT NULL,
      message TEXT NOT NULL,
      \`read\` BOOLEAN DEFAULT FALSE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await mysqlConn.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT,
      action VARCHAR(255) NOT NULL,
      details TEXT,
      ip_address VARCHAR(50),
      timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB;
  `);

  try { await mysqlConn.query("ALTER TABLE minutes_of_meeting ADD COLUMN sections LONGTEXT"); } catch (e) {}
  try { await mysqlConn.query("ALTER TABLE minutes_of_meeting ADD COLUMN speaker_mapping TEXT"); } catch (e) {}
  try { await mysqlConn.query("ALTER TABLE minutes_of_meeting ADD COLUMN detected_speakers TEXT"); } catch (e) {}
};

// SQLite Migrations
const runSqliteMigrations = () => {
  return new Promise((resolve, reject) => {
    sqliteDb.serialize(() => {
      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS departments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          description TEXT
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password TEXT NOT NULL,
          role TEXT DEFAULT 'Participant' NOT NULL,
          department_id INTEGER,
          subscription_tier TEXT DEFAULT 'Free',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS meetings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          department_id INTEGER,
          date DATE,
          time TEXT,
          venue TEXT DEFAULT 'Zoom',
          organizer_id INTEGER,
          zoom_meeting_id TEXT,
          scheduled_time TEXT,
          template_id TEXT,
          agenda TEXT,
          status TEXT DEFAULT 'Scheduled' NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
          FOREIGN KEY (organizer_id) REFERENCES users(id) ON DELETE SET NULL
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS participants (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER,
          user_id INTEGER,
          zoom_id TEXT,
          name TEXT,
          email TEXT,
          join_time TEXT,
          leave_time TEXT,
          duration INTEGER DEFAULT 0,
          is_host INTEGER DEFAULT 0,
          attendance_status TEXT DEFAULT 'Present' NOT NULL,
          speaking_duration INTEGER DEFAULT 0,
          FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS meeting_notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER UNIQUE,
          content TEXT,
          author TEXT DEFAULT 'AI Assistant',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS recordings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER,
          file_path TEXT NOT NULL,
          file_size INTEGER DEFAULT 0,
          duration INTEGER DEFAULT 0,
          uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS transcripts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER,
          speaker_id INTEGER,
          speaker_name TEXT,
          speaker_zoom_id TEXT,
          text TEXT NOT NULL,
          timestamp TEXT,
          relative_time TEXT DEFAULT '00:00:00',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
          FOREIGN KEY (speaker_id) REFERENCES users(id) ON DELETE SET NULL
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS agenda_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER,
          topic TEXT NOT NULL,
          description TEXT,
          FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS generated_minutes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER UNIQUE,
          title TEXT NOT NULL,
          date DATE NOT NULL,
          time TEXT NOT NULL,
          venue TEXT NOT NULL,
          summary TEXT,
          decisions TEXT,
          next_meeting_date DATE,
          status TEXT DEFAULT 'Draft' NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS minutes_of_meeting (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER UNIQUE,
          summary TEXT,
          agenda_discussion TEXT,
          decisions TEXT,
          action_items TEXT,
          sections TEXT,
          status TEXT DEFAULT 'Draft' NOT NULL,
          faculty_signature TEXT,
          hod_signature TEXT,
          principal_signature TEXT,
          recommendations TEXT,
          benediction TEXT,
          template_id INTEGER,
          speaker_mapping TEXT,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS templates (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          description TEXT,
          department TEXT,
          committee TEXT,
          sections TEXT,
          created_by INTEGER,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS mom_comments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER,
          user_id INTEGER,
          user_name TEXT NOT NULL,
          user_role TEXT NOT NULL,
          comment TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS action_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          meeting_id INTEGER,
          task TEXT NOT NULL,
          assigned_to INTEGER,
          deadline TEXT,
          priority TEXT DEFAULT 'Medium' NOT NULL,
          status TEXT DEFAULT 'Pending' NOT NULL,
          FOREIGN KEY (meeting_id) REFERENCES meetings(id) ON DELETE CASCADE,
          FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS notifications (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          read INTEGER DEFAULT 0 NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER,
          action TEXT NOT NULL,
          details TEXT,
          ip_address TEXT,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
        );
      `);

      sqliteDb.run(`
        CREATE TABLE IF NOT EXISTS smtp_settings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          host TEXT,
          port INTEGER,
          secure INTEGER,
          username TEXT,
          password TEXT,
          sender_name TEXT
        );
      `, () => {
        sqliteDb.get("SELECT COUNT(*) as count FROM smtp_settings", (err, row) => {
          if (row && row.count === 0) {
            sqliteDb.run("INSERT INTO smtp_settings (host, port, secure, username, password, sender_name) VALUES (?, ?, ?, ?, ?, ?)",
              ['smtp.gmail.com', 587, 0, '', '', 'MCC VEMS']
            );
          }
        });
      });

      sqliteDb.run("SELECT 1", (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  });
};

// Seed default departments & users
const seedDefaultData = async () => {
  try {
    // Check if departments exist
    const deptCheck = await query('SELECT id FROM departments LIMIT 1');
    if (deptCheck.rows.length === 0) {
      console.log('Seeding departments...');
      await query("INSERT INTO departments (name, description) VALUES ('Administration', 'General college admin board')");
      await query("INSERT INTO departments (name, description) VALUES ('Computer Science', 'CS department curriculum reviewers')");
      await query("INSERT INTO departments (name, description) VALUES ('Human Resources', 'HR management board')");
    }

    // Check if templates exist
    const templateCheck = await query('SELECT id FROM templates LIMIT 1');
    if (templateCheck.rows.length === 0) {
      console.log('Seeding templates...');
      const defaultSections = JSON.stringify([
        { id: 'header', label: 'College Header', visible: true },
        { id: 'agenda', label: 'Agenda Discussion', visible: true },
        { id: 'decisions', label: 'Decisions List', visible: true },
        { id: 'actions', label: 'Action Items Tracker', visible: true },
        { id: 'signatures', label: 'Signatures Block', visible: true }
      ]);
      await query(
        "INSERT INTO templates (name, description, department, committee, sections) VALUES (?, ?, ?, ?, ?)",
        ['Academic Board Template', 'Standard outline for curriculum review and board planning.', 'Computer Science', 'Curriculum Board', defaultSections]
      );
    }

    // Check if users exist
    const userCheck = await query('SELECT id FROM users LIMIT 1');
    if (userCheck.rows.length === 0) {
      console.log('Seeding default users...');
      const passwordHash = await bcrypt.hash('password', 10);
      
      // Get Administration department ID
      const deptRes = await query("SELECT id FROM departments WHERE name = 'Administration'");
      const adminDeptId = deptRes.rows[0]?.id || 1;

      const csDeptRes = await query("SELECT id FROM departments WHERE name = 'Computer Science'");
      const csDeptId = csDeptRes.rows[0]?.id || 2;

      // Seed Admin
      await query(
        'INSERT INTO users (name, email, password, role, department_id) VALUES (?, ?, ?, ?, ?)',
        ['College Admin', 'admin@college.edu', passwordHash, 'Admin', adminDeptId]
      );
      
      // Seed Organizer
      await query(
        'INSERT INTO users (name, email, password, role, department_id) VALUES (?, ?, ?, ?, ?)',
        ['Dr. Joyce (HOD)', 'organizer@college.edu', passwordHash, 'Meeting Organizer', csDeptId]
      );
      
      // Seed Participant
      await query(
        'INSERT INTO users (name, email, password, role, department_id) VALUES (?, ?, ?, ?, ?)',
        ['Prof. Rahul (Faculty)', 'participant@college.edu', passwordHash, 'Participant', csDeptId]
      );

      console.log('Default users seeded successfully.');
      console.log('Default users seeded successfully.');
    }
  } catch (err) {
    console.error('Error seeding database:', err.message);
  }
};

const seedSampleMeetings = async () => {
  try {
    console.log('Seeding sample meetings...');
    const organizerRes = await query("SELECT id FROM users WHERE email = 'organizer@college.edu'");
    const organizerId = organizerRes.rows[0]?.id || 2;

    const participantRes = await query("SELECT id FROM users WHERE email = 'participant@college.edu'");
    const participantId = participantRes.rows[0]?.id || 3;

    const csDeptRes = await query("SELECT id FROM departments WHERE name = 'Computer Science'");
    const csDeptId = csDeptRes.rows[0]?.id || 2;

    // Insert sample meeting 1
    const meetingResult = await query(
      `INSERT INTO meetings (title, department_id, date, time, venue, organizer_id, agenda, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'Curriculum Electives Planning Board',
        csDeptId,
        new Date().toISOString().split('T')[0],
        '10:30 AM',
        'Zoom Room A',
        organizerId,
        'Discuss course topics for Cloud Elective, approve credits distribution, and select lab manuals.',
        'Completed'
      ]
    );

    const meetingId = meetingResult.insertId;

    // Seed participants
    await query(
      'INSERT INTO participants (meeting_id, user_id, attendance_status, speaking_duration) VALUES (?, ?, ?, ?)',
      [meetingId, organizerId, 'Present', 240]
    );
    await query(
      'INSERT INTO participants (meeting_id, user_id, attendance_status, speaking_duration) VALUES (?, ?, ?, ?)',
      [meetingId, participantId, 'Present', 180]
    );

    // Seed agenda_items
    await query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      meetingId,
      'Introduce Cloud Elective',
      'Discussion on containerization and Cloud syllabus.'
    ]);
    await query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      meetingId,
      'Credit Split Ratios',
      'Resolve credit allocations for laboratory exercises.'
    ]);

    // Seed transcripts (dialogue)
    await query(
      'INSERT INTO transcripts (meeting_id, speaker_id, text, timestamp) VALUES (?, ?, ?, ?)',
      [meetingId, organizerId, 'Welcome. Let us review the CSE curriculum proposals today.', '10:05 AM']
    );
    await query(
      'INSERT INTO transcripts (meeting_id, speaker_id, text, timestamp) VALUES (?, ?, ?, ?)',
      [meetingId, participantId, 'I suggest we launch a Cloud Computing and Kubernetes elective for sixth-semester students.', '10:07 AM']
    );
    await query(
      'INSERT INTO transcripts (meeting_id, speaker_id, text, timestamp) VALUES (?, ?, ?, ?)',
      [meetingId, organizerId, 'Excellent idea. Dr. Kumar, please draft the syllabus by next week.', '10:09 AM']
    );

    // Seed generated_minutes (legacy support)
    const decisions = JSON.stringify([
      'Introduce Cloud Computing & Kubernetes elective course.',
      'Approve 3 credits for theory and 1 credit for practical labs.'
    ]);
    
    await query(
      `INSERT INTO generated_minutes (meeting_id, title, date, time, venue, summary, decisions, next_meeting_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        meetingId,
        'Curriculum Electives Planning Board',
        new Date().toISOString().split('T')[0],
        '10:30 AM',
        'Zoom Room A',
        'The committee gathered to outline syllabus updates for the upcoming Computer Science studies. Rahul presented cloud Elective structures. The proposed credit division of 3-1 was resolved.',
        decisions,
        new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().split('T')[0], // 7 days later
        'Approved'
      ]
    );

    // Seed minutes_of_meeting (active support)
    const momSummary = 'The committee gathered to outline syllabus updates for the upcoming Computer Science studies. Rahul presented cloud Elective structures. The proposed credit division of 3-1 was resolved.';
    const momAgendas = [
      { agenda: 'Introduce Cloud Elective', discussion: 'Prof. Rahul suggested Kubernetes & Cloud computing syllabus. Dr. Joyce approved.' },
      { agenda: 'Credit Split Ratios', discussion: 'Deliberation occurred on credit breakdown. Finalized 3 credits theory, 1 lab.' }
    ];
    const momDecisions = [
      'Introduce Cloud Computing & Kubernetes elective course.',
      'Approve 3 credits for theory and 1 credit for practical labs.'
    ];
    const momActionItems = [
      { id: 'item_seed_1', task: 'Design course syllabus outline and draft lab manual exercises.', responsible_person: 'Prof. Rahul (Faculty)', deadline: 'By next Monday', status: 'Pending' },
      { id: 'item_seed_2', task: 'Prepare credit comparison index sheet across autonomous institutes.', responsible_person: 'Joyce Member', deadline: 'Next Wednesday', status: 'In Progress' }
    ];

    await query(
      `INSERT INTO minutes_of_meeting (meeting_id, summary, agenda_discussion, decisions, action_items, status, faculty_signature, hod_signature, principal_signature, recommendations, benediction, template_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        meetingId,
        momSummary,
        momAgendas,
        momDecisions,
        momActionItems,
        'Approved',
        'Prof. Rahul (Faculty)',
        'Dr. Joyce (HOD)',
        null,
        'Recommend sandbox instances setups.',
        'The meeting closed with thanks.',
        1 // Template ID
      ]
    );

    // Seed action items
    await query(
      'INSERT INTO action_items (meeting_id, task, assigned_to, deadline, priority, status) VALUES (?, ?, ?, ?, ?, ?)',
      [meetingId, 'Draft syllabus manual and outline lab worksheets.', participantId, 'Next Friday', 'High', 'Pending']
    );
    await query(
      'INSERT INTO action_items (meeting_id, task, assigned_to, deadline, priority, status) VALUES (?, ?, ?, ?, ?, ?)',
      [meetingId, 'Submit board approval summary report to principal.', organizerId, 'Next Monday', 'Medium', 'In Progress']
    );

    console.log('Sample meetings datasets seeded successfully.');
  } catch (err) {
    console.error('Error seeding sample meeting data:', err.message);
  }
};

// SQL Queries Wrapper
const query = async (text, params = []) => {
  // Normalize placeholders from PostgreSQL style ($1, $2) to standard (?) style for MySQL and SQLite
  let normalizedText = text;
  normalizedText = normalizedText.replace(/\$\d+/g, '?');

  // Convert array or object parameters to JSON strings for MySQL/SQLite storage
  const normalizedParams = params.map(param => {
    if (param !== null && typeof param === 'object') {
      return JSON.stringify(param);
    }
    return param;
  });

  if (isSqlite) {
    return new Promise((resolve, reject) => {
      const trimmedText = normalizedText.trim().toUpperCase();
      const isSelect = trimmedText.startsWith('SELECT') || trimmedText.startsWith('PRAGMA') || trimmedText.startsWith('SHOW') || trimmedText.includes('RETURNING');
      
      if (isSelect) {
        sqliteDb.all(normalizedText, normalizedParams, (err, rows) => {
          if (err) return reject(err);
          resolve({ rows, rowCount: rows.length });
        });
      } else {
        sqliteDb.run(normalizedText, normalizedParams, function (err) {
          if (err) return reject(err);
          resolve({ rows: [], rowCount: this.changes, insertId: this.lastID });
        });
      }
    });
  } else {
    // Strip RETURNING clause for MySQL compatibility
    let mySqlText = normalizedText;
    if (mySqlText.toUpperCase().includes('RETURNING')) {
      mySqlText = mySqlText.replace(/\s+RETURNING\s+.*$/i, '');
    }
    const [rows, fields] = await mysqlConn.query(mySqlText, normalizedParams);
    
    // Normalize response to mimic rows property
    const normalizedRows = Array.isArray(rows) ? rows : [];
    const insertId = rows && rows.insertId ? rows.insertId : null;
    
    return {
      rows: normalizedRows,
      rowCount: normalizedRows.length,
      insertId
    };
  }
};

const getIsSqlite = () => isSqlite;

module.exports = {
  initDb,
  query,
  getIsSqlite
};
