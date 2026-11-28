import { query } from '../config/db.js';
import { getUserAnalyticsSnapshot } from '../services/analyticsService.js';
import { recommendYouTubeVideos } from '../services/youtubeService.js';

export const getPerformanceMetrics = async (req, res) => {
  const { userId } = req.params;

  if (!userId) {
    return res.status(400).json({ error: 'User ID is required.' });
  }

  try {
    const analytics = await getUserAnalyticsSnapshot(userId);
    res.status(200).json({
      message: 'Performance metrics fetched successfully',
      data: analytics,
    });
  } catch (error) {
    console.error('Error fetching performance metrics:', error);
    res.status(500).json({ error: 'Internal server error while fetching performance metrics.' });
  }
};

export const getRecommendations = async (req, res) => {
  const { userId } = req.params;

  if (!userId) {
    return res.status(400).json({ error: 'User ID is required.' });
  }

  try {
    const analytics = await getUserAnalyticsSnapshot(userId);
    const topWeak = analytics.weakTopics[0];
    const targetDomain = topWeak?.domain_name || analytics.domainMetrics[0]?.name || 'Python';

    // Persist top recommendations into recommendations table
    for (let i = 0; i < analytics.weakTopics.length; i++) {
      const wt = analytics.weakTopics[i];
      const reason = `Accuracy ${Math.round(Number(wt.accuracy))}% and mastery ${Math.round(Number(wt.mastery_score) || 0)}% in ${wt.name}`;
      await query(
        `INSERT INTO recommendations (user_id, topic_id, reason, priority)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, topic_id)
         DO UPDATE SET reason = EXCLUDED.reason, priority = EXCLUDED.priority, created_at = CURRENT_TIMESTAMP`,
        [userId, wt.topic_id, reason, i + 1]
      );
    }

    const ytRecs = await recommendYouTubeVideos({
      domain: targetDomain,
      topicName: topWeak?.name || '',
      difficulty: topWeak?.difficulty || 'medium',
      limit: 3,
    });

    let insight = `Your overall quiz accuracy is ${analytics.accuracy}% with ${analytics.mastery}% mastery. Launch the AI RAG Optimizer for a tailored multi-phase study path.`;
    if (analytics.latestInterview) {
      const intv = analytics.latestInterview;
      const pct = Math.round(((intv.total_score || 0) / (intv.max_score || 1)) * 100);
      if (pct < 50) {
        insight = `Your latest ${intv.domain_name} mock interview (${pct}%) highlighted foundational gaps. Focus on ${topWeak?.name || intv.domain_name} via RAG study guides.`;
      } else if (pct >= 80) {
        insight = `Strong ${intv.domain_name} mock interview score (${pct}%)! Advance to Hard-tier architecture modules.`;
      } else {
        insight = `Solid ${intv.domain_name} mock interview (${pct}%). Targeted drills on ${topWeak?.name || 'weak concepts'} will push you past 85%.`;
      }
    }

    res.status(200).json({
      message: 'AI Recommendations generated',
      data: {
        level: analytics.level,
        message: 'Adaptive recommendations calibrated from your performance telemetry.',
        insight,
        weakTopics: analytics.weakTopics,
        suggestedDomains: analytics.domainMetrics,
        recommendedVideos: ytRecs.videos,
      },
    });
  } catch (error) {
    console.error('Error generating recommendations:', error);
    res.status(500).json({ error: 'Internal server error while generating recommendations.' });
  }
};
