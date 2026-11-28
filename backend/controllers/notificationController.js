import Notification from '../models/Notification.js';
import { isMongoConnected } from '../config/mongo.js';
import { query } from '../config/db.js';

export const getNotifications = async (req, res) => {
  const { userId } = req.params;

  if (!userId) {
    return res.status(400).json({ error: 'User ID is required' });
  }

  try {
    if (isMongoConnected()) {
      const notifications = await Notification.find({ userId: parseInt(userId, 10) })
        .sort({ createdAt: -1 })
        .limit(20);
      return res.status(200).json({ data: notifications });
    }

    const result = await query(
      `SELECT id as _id, id, user_id as "userId", type, message, read, created_at as "createdAt"
       FROM notifications_fallback
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 20`,
      [parseInt(userId, 10)]
    );

    const rows = result.rows.map((r) => ({
      ...r,
      read: Boolean(r.read),
    }));

    res.status(200).json({ data: rows });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    res.status(500).json({ error: 'Internal server error while fetching notifications' });
  }
};

export const markAsRead = async (req, res) => {
  const { notificationId } = req.params;

  try {
    if (isMongoConnected()) {
      const notification = await Notification.findByIdAndUpdate(
        notificationId,
        { read: true },
        { new: true }
      );

      if (!notification) {
        return res.status(404).json({ error: 'Notification not found' });
      }
      return res.status(200).json({ message: 'Notification marked as read', data: notification });
    }

    const result = await query(
      `UPDATE notifications_fallback SET read = true WHERE id = $1
       RETURNING id as _id, id, user_id as "userId", type, message, read, created_at as "createdAt"`,
      [parseInt(notificationId, 10)]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    const row = { ...result.rows[0], read: Boolean(result.rows[0].read) };
    res.status(200).json({ message: 'Notification marked as read', data: row });
  } catch (error) {
    console.error('Error marking notification as read:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const markAllAsRead = async (req, res) => {
  const { userId } = req.params;
  try {
    if (isMongoConnected()) {
      await Notification.updateMany({ userId: parseInt(userId, 10), read: false }, { read: true });
    } else {
      await query('UPDATE notifications_fallback SET read = true WHERE user_id = $1', [
        parseInt(userId, 10),
      ]);
    }
    res.status(200).json({ message: 'All notifications marked as read' });
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

export const createNotification = async (userId, type, message) => {
  try {
    if (isMongoConnected()) {
      const notification = new Notification({ userId, type, message });
      await notification.save();
      return notification;
    }

    const result = await query(
      `INSERT INTO notifications_fallback (user_id, type, message, read)
       VALUES ($1, $2, $3, false)
       RETURNING id as _id, id, user_id as "userId", type, message, read, created_at as "createdAt"`,
      [userId, type || 'system', message]
    );
    return result.rows[0];
  } catch (error) {
    console.error('Error creating notification:', error);
  }
};
