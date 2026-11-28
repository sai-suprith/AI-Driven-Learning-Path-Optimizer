import express from 'express';
import { getNotifications, markAsRead, markAllAsRead } from '../controllers/notificationController.js';

const router = express.Router();

router.get('/:userId', getNotifications);
router.patch('/:notificationId/read', markAsRead);
router.patch('/user/:userId/read-all', markAllAsRead);

export default router;
