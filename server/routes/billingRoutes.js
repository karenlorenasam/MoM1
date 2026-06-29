const express = require('express');
const router = express.Router();
const billingController = require('../controllers/billingController');
const { protect } = require('../middleware/authMiddleware');

// POST /api/billing/upgrade - Upgrade user tier
router.post('/upgrade', protect, billingController.upgradeSubscription);

module.exports = router;
