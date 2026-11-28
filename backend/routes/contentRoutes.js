import express from 'express';
import { getContentByTopic, getUserProgress, updateUserProgress } from '../controllers/contentController.js';
import { optionalAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/topic/:topicId', getContentByTopic);
router.get('/progress/:userId', getUserProgress);
router.post('/progress', optionalAuth, updateUserProgress);

export default router;
