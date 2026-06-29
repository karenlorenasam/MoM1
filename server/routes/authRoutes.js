const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

// POST /api/auth/register - Register new user
router.post('/register', authController.register);

// POST /api/auth/login - User login
router.post('/login', authController.login);

// GET /api/auth/me - Retrieve current profile details
router.get('/me', protect, authController.me);

// POST /api/auth/change-password - Update user password
router.post('/change-password', protect, authController.changePassword);

// POST /api/auth/forgot-password - Reset password instructions
router.post('/forgot-password', authController.forgotPassword);

module.exports = router;
