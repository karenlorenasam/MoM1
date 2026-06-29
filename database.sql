-- PostgreSQL Database Schema for Zoom Meeting Minutes Generator (Zoom MoM)
-- Updated: Schema for Users, Meetings, Attendance, Transcripts, and Minutes of Meeting (MoM)

-- ──────────────────────────────────────────────────────────
-- USERS TABLE
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role VARCHAR(50) DEFAULT 'Committee Member' NOT NULL, -- 'Admin', 'Faculty', 'HOD', 'Committee Member'
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ──────────────────────────────────────────────────────────
-- MEETINGS TABLE
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS meetings (
  id SERIAL PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  agenda TEXT NOT NULL,
  date DATE NOT NULL,
  start_time VARCHAR(20) NOT NULL,
  duration INT DEFAULT 0, -- in minutes
  venue VARCHAR(255) DEFAULT 'Zoom',
  status VARCHAR(50) DEFAULT 'Scheduled' NOT NULL, -- 'Scheduled', 'Live', 'Completed'
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ──────────────────────────────────────────────────────────
-- MEETING PARTICIPANTS (Zoom Identity & Attendance Tracker)
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS participants (
  id SERIAL PRIMARY KEY,
  meeting_id INT REFERENCES meetings(id) ON DELETE CASCADE,
  zoom_id VARCHAR(100) NOT NULL,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(150),
  join_time TIMESTAMP,
  leave_time TIMESTAMP,
  duration INT DEFAULT 0, -- in minutes
  attendance_status VARCHAR(50) DEFAULT 'Absent' NOT NULL -- 'Present', 'Absent'
);

-- ──────────────────────────────────────────────────────────
-- TRANSCRIPTS TABLE
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS transcripts (
  id SERIAL PRIMARY KEY,
  meeting_id INT REFERENCES meetings(id) ON DELETE CASCADE,
  speaker_name VARCHAR(150) NOT NULL,
  speaker_zoom_id VARCHAR(100),
  text TEXT NOT NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  relative_time VARCHAR(20) -- timestamp relative to meeting start, e.g. "00:02:15"
);

-- ──────────────────────────────────────────────────────────
-- MINUTES OF MEETING (MoM) TABLE
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS minutes_of_meeting (
  id SERIAL PRIMARY KEY,
  meeting_id INT UNIQUE REFERENCES meetings(id) ON DELETE CASCADE,
  summary TEXT,
  agenda_discussion JSONB DEFAULT '[]'::jsonb, -- discussions structured per agenda
  decisions JSONB DEFAULT '[]'::jsonb, -- decisions taken during meeting
  action_items JSONB DEFAULT '[]'::jsonb, -- structured actions (task, responsible_person, deadline)
  status VARCHAR(50) DEFAULT 'Draft' NOT NULL, -- 'Draft', 'Pending HOD Approval', 'Pending Principal Approval', 'Approved', 'Archived'
  faculty_signature VARCHAR(150),
  hod_signature VARCHAR(150),
  principal_signature VARCHAR(150),
  recommendations TEXT,
  benediction TEXT,
  template_id INT,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ──────────────────────────────────────────────────────────
-- TEMPLATES TABLE
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS templates (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255),
  department VARCHAR(100),
  committee VARCHAR(100),
  sections JSONB DEFAULT '[]'::jsonb, -- Ordered list of sections, e.g. [{"id": "header", "label": "College Header", "visible": true}]
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ──────────────────────────────────────────────────────────
-- MOM COMMENTS TABLE (Review log)
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mom_comments (
  id SERIAL PRIMARY KEY,
  meeting_id INT REFERENCES meetings(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  user_name VARCHAR(100) NOT NULL,
  user_role VARCHAR(50) NOT NULL,
  comment TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ──────────────────────────────────────────────────────────
-- NOTIFICATIONS TABLE
-- ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  read BOOLEAN DEFAULT FALSE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
