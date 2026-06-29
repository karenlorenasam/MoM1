const db = require('../config/db');

// GET /api/notifications
const getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await db.query(
      'SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );

    // SQLite store boolean as 0/1, let's map it back to boolean for consistent JSON APIs
    const notifications = result.rows.map(n => ({
      ...n,
      read: n.read === 1 || n.read === true
    }));

    res.json(notifications);
  } catch (error) {
    console.error('Error in getNotifications:', error);
    res.status(500).json({ message: 'Error retrieving alerts.', error: error.message });
  }
};

// PUT /api/notifications/:id/read
const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const result = await db.query(
      `UPDATE notifications
       SET read = $1
       WHERE id = $2 AND user_id = $3 RETURNING *`,
      [true, id, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Notification not found or access denied.' });
    }

    res.json({ message: 'Notification marked as read.' });
  } catch (error) {
    console.error('Error in markAsRead:', error);
    res.status(500).json({ message: 'Error updating notification status.', error: error.message });
  }
};

// PUT /api/notifications/read-all
const markAllAsRead = async (req, res) => {
  try {
    const userId = req.user.id;

    await db.query(
      'UPDATE notifications SET read = $1 WHERE user_id = $2',
      [true, userId]
    );

    res.json({ message: 'All notifications marked as read.' });
  } catch (error) {
    console.error('Error in markAllAsRead:', error);
    res.status(500).json({ message: 'Error marking notifications as read.', error: error.message });
  }
};

// Helper inside server to create notifications
const createNotificationHelper = async (userId, title, message) => {
  try {
    await db.query(
      'INSERT INTO notifications (user_id, title, message, read) VALUES ($1, $2, $3, $4)',
      [userId, title, message, false]
    );
  } catch (err) {
    console.error('Failed to auto-create notification:', err.message);
  }
};

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead,
  createNotificationHelper
};
