import express from 'express';
import {
  getRagStatus,
  generateLearningPath,
  getLatestLearningPath,
  createStudyGuide,
  askRagTutor,
  getVideoRecommendations,
  triggerPineconeSync,
} from '../controllers/ragController.js';
import { optionalAuth } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/status', getRagStatus);
router.post('/learning-path', optionalAuth, generateLearningPath);
router.get('/learning-path/:userId', getLatestLearningPath);
router.post('/study-guide', optionalAuth, createStudyGuide);
router.post('/ask', optionalAuth, askRagTutor);
router.get('/videos', getVideoRecommendations);
router.post('/sync-pinecone', triggerPineconeSync);

export default router;
