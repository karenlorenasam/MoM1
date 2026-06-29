const db = require('../config/db');
const { createNotificationHelper } = require('./notificationController');

// POST /api/billing/upgrade
const upgradeSubscription = async (req, res) => {
  try {
    const { tier } = req.body;
    const userId = req.user.id;

    const validTiers = ['Free', 'Pro', 'Enterprise'];
    if (!tier || !validTiers.includes(tier)) {
      return res.status(400).json({ message: 'Invalid subscription tier selected.' });
    }

    // Update user's subscription tier
    const result = await db.query(
      'UPDATE users SET subscription_tier = $1 WHERE id = $2 RETURNING id, name, email, role, subscription_tier',
      [tier, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const updatedUser = result.rows[0];

    // Create a congratulations notification
    let priceInfo = tier === 'Pro' ? '$29/mo' : 'Custom pricing';
    if (tier === 'Free') priceInfo = '$0';

    await createNotificationHelper(
      userId,
      `Plan Upgraded to ${tier}`,
      `Congratulations! You have successfully upgraded to the ${tier} tier (${priceInfo}). All associated limits and premium assets have been updated.`
    );

    res.json({
      message: `Subscription successfully updated to ${tier}.`,
      user: updatedUser
    });
  } catch (error) {
    console.error('Error in upgradeSubscription:', error);
    res.status(500).json({ message: 'Error processing subscription upgrade.', error: error.message });
  }
};

module.exports = {
  upgradeSubscription
};
