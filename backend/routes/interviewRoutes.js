import express from 'express';
import { startInterview, submitInterview, submitFeedback, getInterviewHistory } from '../controllers/interviewController.js';
import { optionalAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/start', optionalAuth, startInterview);
router.post('/submit', optionalAuth, submitInterview);
router.post('/feedback', optionalAuth, submitFeedback);
router.get('/history/:userId', getInterviewHistory);

export default router;
