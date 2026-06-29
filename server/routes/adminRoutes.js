const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

// Lock all endpoints to authenticated Administrators
router.use(protect);
router.use(restrictTo('Admin', 'Meeting Organizer'));

// User Directory paths
router.get('/users', adminController.getUsers);
router.post('/users', adminController.createUser);
router.put('/users/:id', adminController.updateUser);
router.delete('/users/:id', adminController.deleteUser);

// Department roster paths
router.get('/departments', adminController.getDepartments);
router.post('/departments', adminController.createDepartment);
router.put('/departments/:id', adminController.updateDepartment);
router.delete('/departments/:id', adminController.deleteDepartment);

// Global Stats & Log streams
router.get('/stats', adminController.getSystemStats);
router.get('/logs', adminController.getAuditLogs);

// SMTP Settings routes
router.get('/smtp-settings', adminController.getSmtpSettings);
router.post('/smtp-settings', adminController.saveSmtpSettings);

module.exports = router;
