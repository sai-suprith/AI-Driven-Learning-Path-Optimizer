import { query } from '../config/db.js';
import { createNotification } from './notificationController.js';

export const startInterview = async (req, res) => {
  const { domainId, userId: bodyUserId, topicId } = req.body;
  const userId = bodyUserId || req.user?.id || 1;

  if (!domainId) {
    return res.status(400).json({ error: 'Domain ID is required.' });
  }

  try {
    const fetchQuestions = async (difficulty, limit, filterTopicId) => {
      let queryStr;
      let params;

      if (filterTopicId) {
        queryStr = `SELECT q.id, q.question, q.code, q.options, q.correct_answer, q.explanation, q.difficulty, t.name as topic_name
                    FROM quizzes q
                    JOIN topics t ON q.topic_id = t.id
                    WHERE t.domain_id = $1 AND LOWER(q.difficulty) = LOWER($2) AND t.id = $3
                    ORDER BY RANDOM()
                    LIMIT $4`;
        params = [domainId, difficulty, filterTopicId, limit];
      } else {
        queryStr = `SELECT q.id, q.question, q.code, q.options, q.correct_answer, q.explanation, q.difficulty, t.name as topic_name
                    FROM quizzes q
                    JOIN topics t ON q.topic_id = t.id
                    WHERE t.domain_id = $1 AND LOWER(q.difficulty) = LOWER($2)
                    ORDER BY RANDOM()
                    LIMIT $3`;
        params = [domainId, difficulty, limit];
      }

      const result = await query(queryStr, params);

      if (filterTopicId && result.rows.length < limit) {
        const remaining = limit - result.rows.length;
        const fallbackResult = await query(
          `SELECT q.id, q.question, q.code, q.options, q.correct_answer, q.explanation, q.difficulty, t.name as topic_name
           FROM quizzes q
           JOIN topics t ON q.topic_id = t.id
           WHERE t.domain_id = $1 AND LOWER(q.difficulty) = LOWER($2) AND t.id != $3
           ORDER BY RANDOM()
           LIMIT $4`,
          [domainId, difficulty, filterTopicId, remaining]
        );
        return [...result.rows, ...fallbackResult.rows];
      }

      return result.rows;
    };

    const easyQuestions = await fetchQuestions('easy', 5, topicId);
    const mediumQuestions = await fetchQuestions('medium', 7, topicId);
    const hardQuestions = await fetchQuestions('hard', 8, topicId);

    const allQuestions = [...easyQuestions, ...mediumQuestions, ...hardQuestions];

    if (allQuestions.length === 0) {
      return res.status(404).json({ error: 'No questions found for this domain.' });
    }

    const interviewResult = await query(
      `INSERT INTO interviews (user_id, domain_id, max_score)
       VALUES ($1, $2, $3) RETURNING id`,
      [userId, domainId, allQuestions.length]
    );
    const interviewId = interviewResult.rows[0].id;

    for (let i = 0; i < allQuestions.length; i++) {
      await query(
        `INSERT INTO interview_questions (interview_id, quiz_id, order_index)
         VALUES ($1, $2, $3)`,
        [interviewId, allQuestions[i].id, i]
      );
    }

    res.status(201).json({
      message: 'Interview started successfully',
      interviewId,
      questions: allQuestions,
    });
  } catch (error) {
    console.error('Error starting interview:', error);
    res.status(500).json({ error: 'Internal server error while starting interview.' });
  }
};

export const submitInterview = async (req, res) => {
  const { interviewId, userId: bodyUserId, answers } = req.body;
  const userId = bodyUserId || req.user?.id || 1;

  if (!interviewId || !answers || !Array.isArray(answers)) {
    return res.status(400).json({ error: 'Interview ID and answers are required.' });
  }

  try {
    let totalScore = 0;
    const results = [];
    const weakTopics = new Set();
    const weakDifficulties = new Set();

    for (const ans of answers) {
      const { questionId, answer, timeTaken } = ans;

      const quizResult = await query(
        `SELECT q.correct_answer, q.options, q.explanation, q.difficulty, q.topic_id, t.name as topic_name
         FROM quizzes q
         JOIN topics t ON q.topic_id = t.id
         WHERE q.id = $1`,
        [questionId]
      );

      if (quizResult.rows.length === 0) continue;

      const quizData = quizResult.rows[0];
      const isCorrect = String(quizData.correct_answer).trim() === String(answer ?? '').trim();
      const topicId = quizData.topic_id;

      if (isCorrect) {
        totalScore++;
      } else {
        weakTopics.add(quizData.topic_name);
        weakDifficulties.add(quizData.difficulty);
      }

      await query(
        `UPDATE interview_questions
         SET user_answer = $1, is_correct = $2
         WHERE interview_id = $3 AND quiz_id = $4`,
        [String(answer ?? ''), isCorrect, interviewId, questionId]
      );

      await query(
        `INSERT INTO quiz_results (user_id, quiz_id, topic_id, selected_answer, is_correct, time_taken)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [userId, questionId, topicId, String(answer ?? ''), isCorrect, Number(timeTaken) || 45]
      );

      const statsResult = await query(
        `SELECT COUNT(*) as total,
                SUM(CASE WHEN is_correct THEN 1 ELSE 0 END) as correct,
                AVG(COALESCE(time_taken, 45)) as avg_time
         FROM quiz_results WHERE user_id = $1 AND topic_id = $2`,
        [userId, topicId]
      );

      const total = Number(statsResult.rows[0].total) || 1;
      const correct = Number(statsResult.rows[0].correct) || 0;
      const avgTime = Number(statsResult.rows[0].avg_time) || 45;
      const accuracy = Math.round((correct / total) * 10000) / 100;
      const speed = Math.max(15, Math.min(100, Math.round(115 - avgTime)));
      const consistency = Math.min(100, Math.round(accuracy * 0.8 + Math.min(20, total * 2)));
      const mastery_score = Math.round((accuracy * 0.7 + speed * 0.15 + Math.min(100, total * 10) * 0.15) * 100) / 100;

      await query(
        `INSERT INTO performance_metrics (user_id, topic_id, accuracy, speed, consistency, mastery_score)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (user_id, topic_id)
         DO UPDATE SET accuracy = EXCLUDED.accuracy, speed = EXCLUDED.speed, consistency = EXCLUDED.consistency, mastery_score = EXCLUDED.mastery_score, updated_at = CURRENT_TIMESTAMP`,
        [userId, topicId, accuracy, speed, consistency, mastery_score]
      );

      results.push({
        questionId,
        isCorrect,
        correctAnswer: quizData.correct_answer,
        explanation: quizData.explanation,
        topic: quizData.topic_name,
        difficulty: quizData.difficulty,
      });
    }

    const interviewInfo = await query(
      `SELECT i.max_score, d.name as domain_name
       FROM interviews i
       LEFT JOIN domains d ON i.domain_id = d.id
       WHERE i.id = $1`,
      [interviewId]
    );
    const maxScore = interviewInfo.rows[0]?.max_score || answers.length || 1;
    const domainName = interviewInfo.rows[0]?.domain_name || 'Domain';
    const percentage = Math.round((totalScore / maxScore) * 100);

    const analysis = {
      message:
        percentage >= 70
          ? 'Strong architectural & conceptual command. Ready for advanced mastery.'
          : 'Diagnostic gaps detected. Use the AI RAG Optimizer to generate targeted study guides and video drills.',
      weakTopics: Array.from(weakTopics),
      weakDifficulties: Array.from(weakDifficulties),
      suggestions:
        percentage >= 70
          ? ['Review the missed edge cases below.', 'Advance to Hard-tier architecture topics or another domain.']
          : ['Prioritize the flagged weak topics in the RAG Learning Path Optimizer.', 'Complete short targeted quizzes to boost consistency.'],
      recommendedNextSteps:
        percentage >= 70
          ? ['Generate an Advanced Mastery Path in the AI Optimizer.', 'Attempt cross-domain interviews.']
          : ['Review the study guides & YouTube tutorials for weak areas.', 'Retake this domain interview after reaching 75% topic mastery.'],
      questionBreakdown: results,
    };

    await query(
      `UPDATE interviews SET total_score = $1, analysis = $2 WHERE id = $3`,
      [totalScore, JSON.stringify(analysis), interviewId]
    );

    await createNotification(
      userId,
      percentage >= 70 ? 'achievement' : 'system',
      `Completed ${domainName} Mock Interview: ${totalScore}/${maxScore} (${percentage}%). AI Learning Path updated.`
    );

    res.status(200).json({
      message: 'Interview submitted successfully',
      score: totalScore,
      maxScore,
      percentage,
      analysis,
    });
  } catch (error) {
    console.error('Error submitting interview:', error);
    res.status(500).json({ error: 'Internal server error while submitting interview.' });
  }
};

export const submitFeedback = async (req, res) => {
  const { interviewId, rating, comments, userId: bodyUserId } = req.body;
  const userId = bodyUserId || req.user?.id || 1;

  if (!interviewId || !rating) {
    return res.status(400).json({ error: 'Interview ID and rating are required.' });
  }

  try {
    await query(
      `INSERT INTO feedback (user_id, interview_id, rating, comments)
       VALUES ($1, $2, $3, $4)`,
      [userId, interviewId, rating, comments || '']
    );

    res.status(201).json({ message: 'Feedback submitted successfully' });
  } catch (error) {
    console.error('Error submitting feedback:', error);
    res.status(500).json({ error: 'Internal server error while submitting feedback.' });
  }
};

export const getInterviewHistory = async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await query(
      `SELECT i.*, d.name as domain_name
       FROM interviews i
       JOIN domains d ON i.domain_id = d.id
       WHERE i.user_id = $1
       ORDER BY i.created_at DESC
       LIMIT 20`,
      [userId]
    );
    const rows = result.rows.map((r) => {
      let parsedAnalysis = r.analysis;
      if (typeof r.analysis === 'string') {
        try {
          parsedAnalysis = JSON.parse(r.analysis);
        } catch {
          // keep string
        }
      }
      return { ...r, analysis: parsedAnalysis };
    });
    res.status(200).json({ data: rows });
  } catch (error) {
    console.error('Error fetching interview history:', error);
    res.status(500).json({ error: 'Internal server error while fetching interview history.' });
  }
};
