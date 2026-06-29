const express = require('express');
const router = express.Router();
const momController = require('../controllers/momController');
const { protect } = require('../middleware/authMiddleware');

// All routes require authentication
router.use(protect);

// POST /api/mom/generate - Generate MoM passing parameters in body
router.post('/generate', momController.generateMomFromBody);

// GET and PUT /api/mom/:meetingId
router.route('/:meetingId')
  .get(momController.getMomByMeetingId)
  .put(momController.updateMom);

// POST /api/mom/:meetingId/generate
router.post('/:meetingId/generate', momController.generateMom);

// POST /api/mom/:meetingId/apply-speaker-mapping
router.post('/:meetingId/apply-speaker-mapping', momController.applySpeakerMapping);

// GET and POST /api/mom/:meetingId/transcript
router.route('/:meetingId/transcript')
  .get(momController.getTranscripts)
  .post(momController.addTranscriptLine);

// PUT /api/mom/:meetingId/transcript/:lineId
router.put('/:meetingId/transcript/:lineId', momController.updateTranscriptLine);

// GET and POST /api/mom/:meetingId/comments
router.route('/:meetingId/comments')
  .get(momController.getComments)
  .post(momController.addComment);

// PUT /api/mom/:meetingId/action-items/:itemId
router.put('/:meetingId/action-items/:itemId', momController.updateActionItemStatus);

module.exports = router;
