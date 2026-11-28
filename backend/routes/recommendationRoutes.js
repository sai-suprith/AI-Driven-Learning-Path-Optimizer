import express from 'express';
import { getPerformanceMetrics, getRecommendations } from '../controllers/recommendationController.js';

const router = express.Router();

router.get('/metrics/:userId', getPerformanceMetrics);
router.get('/performance-metrics/:userId', getPerformanceMetrics);
router.get('/user/:userId', getRecommendations);

export default router;
