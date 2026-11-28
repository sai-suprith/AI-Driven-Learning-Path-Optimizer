import { query, getDbMode } from '../config/db.js';
import { getUserAnalyticsSnapshot } from '../services/analyticsService.js';
import { retrieveChunks, getRagTelemetry, syncToPinecone } from '../services/ragService.js';
import { recommendYouTubeVideos } from '../services/youtubeService.js';
import {
  generatePersonalizedLearningPath,
  generateStudyGuide,
  answerRagTutorQuestion,
} from '../services/llmService.js';

export const getRagStatus = async (req, res) => {
  try {
    const telemetry = getRagTelemetry();
    res.status(200).json({
      status: 'operational',
      dbMode: getDbMode(),
      ...telemetry,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const generateLearningPath = async (req, res) => {
  const { userId: bodyUserId, focusDomain = 'auto', goal = 'Master technical interviews & production engineering' } = req.body;
  const userId = bodyUserId || req.user?.id || 1;

  try {
    const analytics = await getUserAnalyticsSnapshot(userId);
    const effectiveDomain =
      focusDomain && focusDomain !== 'auto'
        ? focusDomain
        : analytics.weakTopics[0]?.domain_name || null;

    const ragResult = await retrieveChunks({
      queryText: `${goal} ${effectiveDomain || ''} ${(analytics.weakTopics || []).map((w) => w.name).join(' ')}`,
      domain: effectiveDomain,
      weakTopics: analytics.weakTopics,
      topK: 10,
    });

    // Gather YouTube video recommendations for weak topics & target domain
    const domainVideosMap = {};
    const domainsToFetch = new Set([
      effectiveDomain || 'Python',
      ...(analytics.weakTopics || []).slice(0, 3).map((w) => w.domain_name),
    ]);

    for (const d of domainsToFetch) {
      if (!d) continue;
      const yt = await recommendYouTubeVideos({
        domain: d,
        difficulty: analytics.level === 'Beginner' ? 'easy' : analytics.level === 'Advanced' ? 'hard' : 'medium',
        limit: 3,
      });
      domainVideosMap[d] = yt.videos;
    }

    for (const wt of (analytics.weakTopics || []).slice(0, 3)) {
      const yt = await recommendYouTubeVideos({
        domain: wt.domain_name,
        topicName: wt.name,
        difficulty: wt.difficulty || 'medium',
        limit: 2,
      });
      domainVideosMap[wt.name] = yt.videos;
    }

    const learningPath = await generatePersonalizedLearningPath({
      analytics,
      retrievedChunks: ragResult.chunks,
      domainVideosMap,
      focusDomain: effectiveDomain || 'auto',
      goal,
    });

    const payload = {
      ...learningPath,
      ragTelemetry: {
        retrievalMode: ragResult.retrievalMode,
        totalIndexedChunks: ragResult.totalIndexedChunks,
        retrievedCount: ragResult.chunks.length,
        retrievedSources: ragResult.chunks.slice(0, 6).map((c) => ({
          id: c.id,
          sourceLabel: c.sourceLabel,
          score: c.score,
          difficulty: c.difficulty,
        })),
      },
      generatedAt: new Date().toISOString(),
    };

    await query(
      `INSERT INTO learning_paths (user_id, domain_name, goal, path_json)
       VALUES ($1, $2, $3, $4)`,
      [userId, effectiveDomain || 'All Domains', goal, JSON.stringify(payload)]
    );

    res.status(200).json({
      message: 'Personalized RAG learning path generated',
      data: payload,
    });
  } catch (error) {
    console.error('Error generating RAG learning path:', error);
    res.status(500).json({ error: 'Failed to generate RAG learning path.' });
  }
};

export const getLatestLearningPath = async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await query(
      `SELECT id, domain_name, goal, path_json, created_at
       FROM learning_paths
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [userId]
    );
    if (result.rows.length === 0) {
      return res.status(200).json({ data: null });
    }
    const row = result.rows[0];
    let pathJson = row.path_json;
    if (typeof pathJson === 'string') {
      try {
        pathJson = JSON.parse(pathJson);
      } catch {
        // ignore
      }
    }
    res.status(200).json({ data: pathJson });
  } catch (error) {
    console.error('Error fetching saved learning path:', error);
    res.status(500).json({ error: 'Failed to load saved learning path.' });
  }
};

export const createStudyGuide = async (req, res) => {
  const { userId: bodyUserId, domain, topicName, conceptQuery, level = 'intermediate' } = req.body;
  const userId = bodyUserId || req.user?.id || 1;

  if (!topicName && !conceptQuery && !domain) {
    return res.status(400).json({ error: 'Provide topicName, conceptQuery, or domain.' });
  }

  try {
    const analytics = await getUserAnalyticsSnapshot(userId);
    const ragResult = await retrieveChunks({
      queryText: [domain, topicName, conceptQuery].filter(Boolean).join(' '),
      domain: domain || null,
      weakTopics: analytics.weakTopics,
      targetDifficulty: level === 'beginner' ? 'easy' : level === 'advanced' ? 'hard' : 'medium',
      topK: 6,
    });

    const guide = await generateStudyGuide({
      topicName,
      domain,
      conceptQuery,
      analytics,
      retrievedChunks: ragResult.chunks,
      level,
    });

    const yt = await recommendYouTubeVideos({
      domain: domain || ragResult.chunks[0]?.domain || 'Python',
      topicName: topicName || conceptQuery || '',
      difficulty: level === 'beginner' ? 'easy' : level === 'advanced' ? 'hard' : 'medium',
      limit: 3,
    });

    res.status(200).json({
      message: 'RAG study guide generated',
      data: {
        ...guide,
        retrievalMode: ragResult.retrievalMode,
        videos: yt.videos,
        videoSource: yt.source,
      },
    });
  } catch (error) {
    console.error('Error generating study guide:', error);
    res.status(500).json({ error: 'Failed to generate study guide.' });
  }
};

export const askRagTutor = async (req, res) => {
  const { userId: bodyUserId, question, domain } = req.body;
  const userId = bodyUserId || req.user?.id || 1;

  if (!question || !String(question).trim()) {
    return res.status(400).json({ error: 'Question is required.' });
  }

  try {
    const analytics = await getUserAnalyticsSnapshot(userId);
    const ragResult = await retrieveChunks({
      queryText: question,
      domain: domain || null,
      weakTopics: analytics.weakTopics,
      topK: 5,
    });

    const response = await answerRagTutorQuestion({
      question,
      analytics,
      retrievedChunks: ragResult.chunks,
      domain,
    });

    res.status(200).json({
      message: 'RAG tutor response ready',
      data: {
        ...response,
        retrievalMode: ragResult.retrievalMode,
      },
    });
  } catch (error) {
    console.error('Error in RAG tutor:', error);
    res.status(500).json({ error: 'Failed to answer question.' });
  }
};

export const getVideoRecommendations = async (req, res) => {
  const { domain = 'Python', topic = '', difficulty = 'medium', q = '', limit = 4 } = req.query;
  try {
    const yt = await recommendYouTubeVideos({
      domain,
      topicName: topic,
      difficulty,
      query: q,
      limit: Math.min(8, Number(limit) || 4),
    });
    res.status(200).json({ data: yt });
  } catch (error) {
    console.error('Error fetching YouTube recommendations:', error);
    res.status(500).json({ error: 'Failed to fetch video recommendations.' });
  }
};

export const triggerPineconeSync = async (req, res) => {
  try {
    const result = await syncToPinecone(40);
    res.status(200).json({ data: result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
