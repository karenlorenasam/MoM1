const express = require('express');
const router = express.Router();
const exportController = require('../controllers/exportController');
const { protect } = require('../middleware/authMiddleware');

// All exports endpoints require authentication
router.use(protect);

// GET /api/export/:meetingId/pdf
router.get('/:meetingId/pdf', exportController.exportToPDF);

// GET /api/export/:meetingId/docx
router.get('/:meetingId/docx', exportController.exportToDOCX);

// POST /api/export/:meetingId/email
router.post('/:meetingId/email', exportController.emailPDF);

// GET /api/export/department/:deptId/excel
router.get('/department/:deptId/excel', exportController.exportDepartmentExcel);

module.exports = router;
