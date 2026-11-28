import { query } from '../config/db.js';
import { createNotification } from './notificationController.js';

export const addQuizzes = async (req, res) => {
  const quizzes = req.body;

  if (!Array.isArray(quizzes) || quizzes.length === 0) {
    return res.status(400).json({ error: 'Expected an array of quizzes.' });
  }

  try {
    const insertedQuizzes = [];

    for (const quiz of quizzes) {
      const { topic_id, question, code, options, correct_answer, explanation, difficulty } = quiz;

      if (!topic_id || !question || !options || !correct_answer) {
        return res.status(400).json({ error: 'Missing required fields in one or more quizzes.' });
      }

      const result = await query(
        `INSERT INTO quizzes (topic_id, question, code, options, correct_answer, explanation, difficulty)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [topic_id, question, code || '', JSON.stringify(options), correct_answer, explanation || '', difficulty || 'medium']
      );

      insertedQuizzes.push(result.rows[0]);
    }

    res.status(201).json({
      message: 'Quizzes added successfully',
      data: insertedQuizzes,
    });
  } catch (error) {
    console.error('Error inserting quizzes:', error);
    if (error.code === '23505' || String(error.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'Quiz question already exists for this topic.' });
    }
    res.status(500).json({ error: 'Internal server error while inserting quizzes.' });
  }
};

export const getQuizzesByTopic = async (req, res) => {
  const { topicId } = req.params;
  const { difficulty } = req.query;

  if (!topicId) {
    return res.status(400).json({ error: 'Topic ID is required.' });
  }

  try {
    let result;
    if (difficulty && difficulty !== 'all') {
      result = await query(
        'SELECT * FROM quizzes WHERE topic_id = $1 AND LOWER(difficulty) = LOWER($2) ORDER BY id ASC',
        [topicId, difficulty]
      );
    } else {
      result = await query('SELECT * FROM quizzes WHERE topic_id = $1 ORDER BY id ASC', [topicId]);
    }

    res.status(200).json({
      message: 'Quizzes fetched successfully',
      data: result.rows,
    });
  } catch (error) {
    console.error('Error fetching quizzes:', error);
    res.status(500).json({ error: 'Internal server error while fetching quizzes.' });
  }
};

function answersMatch(selected, correct, options) {
  if (selected == null || correct == null) return false;
  const normSelected = String(selected).trim();
  const normCorrect = String(correct).trim();
  if (normSelected === normCorrect) return true;
  if (options && typeof options === 'object' && !Array.isArray(options) && normCorrect in options) {
    return String(options[normCorrect]).trim() === normSelected;
  }
  return false;
}

export const submitQuizResult = async (req, res) => {
  const { user_id, quiz_id, topic_id, selected_answer, time_taken } = req.body;
  const effectiveUserId = user_id || req.user?.id;

  if (!effectiveUserId || !quiz_id || !topic_id) {
    return res.status(400).json({ error: 'Missing required fields: user_id, quiz_id, and topic_id are required.' });
  }

  try {
    const quizQuery = await query('SELECT correct_answer, options, explanation FROM quizzes WHERE id = $1', [quiz_id]);
    if (quizQuery.rows.length === 0) {
      return res.status(404).json({ error: 'Quiz not found' });
    }

    const { correct_answer, options, explanation } = quizQuery.rows[0];
    const is_correct = answersMatch(selected_answer, correct_answer, options);
    const safeTime = Math.max(1, Number(time_taken) || 25);

    const result = await query(
      `INSERT INTO quiz_results (user_id, quiz_id, topic_id, selected_answer, is_correct, time_taken)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [effectiveUserId, quiz_id, topic_id, String(selected_answer ?? ''), is_correct, safeTime]
    );

    const statsResult = await query(
      `SELECT COUNT(*) as total,
              SUM(CASE WHEN is_correct THEN 1 ELSE 0 END) as correct,
              AVG(COALESCE(time_taken, 30)) as avg_time
       FROM quiz_results WHERE user_id = $1 AND topic_id = $2`,
      [effectiveUserId, topic_id]
    );

    const total = Number(statsResult.rows[0].total) || 1;
    const correct = Number(statsResult.rows[0].correct) || 0;
    const avgTime = Number(statsResult.rows[0].avg_time) || 30;

    const accuracy = Math.round((correct / total) * 10000) / 100;
    const speed = Math.max(15, Math.min(100, Math.round(115 - avgTime)));
    const consistency = Math.min(100, Math.round(accuracy * 0.8 + Math.min(20, total * 2)));
    const volumeFactor = Math.min(100, total * 10);
    const mastery_score = Math.round((accuracy * 0.7 + speed * 0.15 + volumeFactor * 0.15) * 100) / 100;

    await query(
      `INSERT INTO performance_metrics (user_id, topic_id, accuracy, speed, consistency, mastery_score)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id, topic_id)
       DO UPDATE SET
         accuracy = EXCLUDED.accuracy,
         speed = EXCLUDED.speed,
         consistency = EXCLUDED.consistency,
         mastery_score = EXCLUDED.mastery_score,
         updated_at = CURRENT_TIMESTAMP`,
      [effectiveUserId, topic_id, accuracy, speed, consistency, mastery_score]
    );

    if (total >= 5 && accuracy >= 80 && total % 5 === 0) {
      const topicRes = await query('SELECT name FROM topics WHERE id = $1', [topic_id]);
      const topicName = topicRes.rows[0]?.name || `Topic #${topic_id}`;
      await createNotification(
        effectiveUserId,
        'accuracy_improved',
        `Mastery milestone in ${topicName}: ${Math.round(accuracy)}% accuracy across ${total} attempts!`
      );
    }

    res.status(201).json({
      message: 'Quiz result submitted successfully',
      is_correct,
      correct_answer,
      explanation,
      metrics: { accuracy, speed, consistency, mastery_score },
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Error submitting quiz result:', error);
    res.status(500).json({ error: 'Internal server error while submitting quiz result.' });
  }
};

export const getUserResults = async (req, res) => {
  const { userId } = req.params;

  if (!userId) {
    return res.status(400).json({ error: 'User ID is required.' });
  }

  try {
    const result = await query(
      `SELECT qr.*, q.question, q.difficulty, t.name as topic_name
       FROM quiz_results qr
       LEFT JOIN quizzes q ON qr.quiz_id = q.id
       LEFT JOIN topics t ON qr.topic_id = t.id
       WHERE qr.user_id = $1
       ORDER BY qr.attempted_at DESC
       LIMIT 100`,
      [userId]
    );

    res.status(200).json({
      message: 'User results fetched successfully',
      data: result.rows,
    });
  } catch (error) {
    console.error('Error fetching user results:', error);
    res.status(500).json({ error: 'Internal server error while fetching user results.' });
  }
};
