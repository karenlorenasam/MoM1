const express = require('express');
const router = express.Router();
const meetingController = require('../controllers/meetingController');
const recordingController = require('../controllers/recordingController');
const { protect } = require('../middleware/authMiddleware');

// Lock all endpoints under meeting routes to authenticated users
router.use(protect);

// GET /api/meetings - List meetings (with filter parameters)
// POST /api/meetings - Schedule new meeting (Organizer/Admin only check inside controller)
router.get('/', meetingController.getMeetings);
router.post('/', meetingController.createMeeting);
router.post('/keynotes', meetingController.createFromKeynotes);

// GET /api/meetings/calendar - Retrieve calendar entries
router.get('/calendar', meetingController.getCalendarMeetings);

// GET /api/meetings/:id - Retrieve meeting room details
// PUT /api/meetings/:id - Update scheduled parameters
// DELETE /api/meetings/:id - Cancel/Delete meeting
router.get('/:id', meetingController.getMeetingById);
router.put('/:id', meetingController.updateMeeting);
router.delete('/:id', meetingController.deleteMeeting);

// POST /api/meetings/:id/participants - Synchronize participant list
router.post('/:id/participants', meetingController.syncParticipants);

// GET /api/meetings/:id/attendance - Aggregate roster attendance stats
router.get('/:id/attendance', meetingController.getAttendanceStats);

// POST /api/meetings/start-recording - Start recording (body-based)
router.post('/start-recording', meetingController.startRecordingBody);

// POST /api/meetings/:id/start-recording - Start recording (param-based)
router.post('/:id/start-recording', meetingController.startRecording);

// POST /api/meetings/:meetingId/recording - Upload and process audio file
router.post('/:meetingId/recording', recordingController.uploadRecording);

// GET /api/meetings/:id/notes - Get meeting notes
router.get('/:id/notes', meetingController.getMeetingNotes);

// POST /api/meetings/:id/notes - Save meeting notes
router.post('/:id/notes', meetingController.saveMeetingNotes);

// GET /api/meetings/:id/transcripts
router.get('/:id/transcripts', meetingController.getMeetingTranscripts);

module.exports = router;
