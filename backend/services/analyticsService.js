import { query } from '../config/db.js';

export async function getUserAnalyticsSnapshot(userId) {
  const statsResult = await query(
    `SELECT
       COUNT(*) as total_quizzes,
       SUM(CASE WHEN is_correct THEN 1 ELSE 0 END) as correct_answers,
       AVG(CASE WHEN is_correct THEN 100.0 ELSE 0.0 END) as accuracy,
       AVG(COALESCE(time_taken, 30)) as avg_time
     FROM quiz_results
     WHERE user_id = $1`,
    [userId]
  );

  const masteryResult = await query(
    `SELECT AVG(mastery_score) as avg_mastery,
            AVG(speed) as avg_speed,
            AVG(consistency) as avg_consistency
     FROM performance_metrics
     WHERE user_id = $1`,
    [userId]
  );

  const difficultyResult = await query(
    `SELECT
       LOWER(COALESCE(q.difficulty, 'medium')) as difficulty,
       COUNT(*) as total,
       SUM(CASE WHEN qr.is_correct THEN 1 ELSE 0 END) as correct
     FROM quiz_results qr
     JOIN quizzes q ON qr.quiz_id = q.id
     WHERE qr.user_id = $1
     GROUP BY LOWER(COALESCE(q.difficulty, 'medium'))`,
    [userId]
  );

  const difficultyStats = {
    easy: { total: 0, solved: 0 },
    medium: { total: 0, solved: 0 },
    hard: { total: 0, solved: 0 },
  };

  for (const r of difficultyResult.rows) {
    const diff = (r.difficulty || '').toLowerCase();
    if (difficultyStats[diff]) {
      difficultyStats[diff].total = Number(r.total) || 0;
      difficultyStats[diff].solved = Number(r.correct) || 0;
    }
  }

  const activityResult = await query(
    `SELECT
       date_trunc('day', attempted_at)::date as date,
       COUNT(*) as count,
       SUM(CASE WHEN is_correct THEN 1 ELSE 0 END) as correct_count
     FROM quiz_results
     WHERE user_id = $1 AND attempted_at > CURRENT_DATE - INTERVAL '12 months'
     GROUP BY date_trunc('day', attempted_at)::date
     ORDER BY date ASC`,
    [userId]
  );

  const topicMetricsResult = await query(
    `SELECT pm.topic_id, t.name, t.difficulty, d.id as domain_id, d.name as domain_name,
            pm.accuracy, pm.speed, pm.consistency, pm.mastery_score, pm.updated_at
     FROM performance_metrics pm
     JOIN topics t ON pm.topic_id = t.id
     JOIN domains d ON t.domain_id = d.id
     WHERE pm.user_id = $1
     ORDER BY pm.mastery_score ASC`,
    [userId]
  );

  const weakTopics = topicMetricsResult.rows.filter(
    (t) => Number(t.accuracy) < 70 || Number(t.mastery_score) < 65
  );

  const domainMetricsResult = await query(
    `SELECT d.id, d.name, d.description,
            COUNT(DISTINCT q.id) as total_questions,
            COUNT(DISTINCT CASE WHEN qr.user_id = $1 AND qr.is_correct = true THEN qr.quiz_id END) as solved_questions,
            AVG(CASE WHEN qr.user_id = $1 THEN (CASE WHEN qr.is_correct THEN 100.0 ELSE 0.0 END) END) as domain_accuracy
     FROM domains d
     LEFT JOIN topics t ON t.domain_id = d.id
     LEFT JOIN quizzes q ON q.topic_id = t.id
     LEFT JOIN quiz_results qr ON qr.quiz_id = q.id AND qr.user_id = $1
     WHERE d.name IN ('Python', 'Java', 'JavaScript', 'Machine Learning', 'SQL')
     GROUP BY d.id, d.name, d.description
     ORDER BY d.name ASC`,
    [userId]
  );

  const latestInterviewRes = await query(
    `SELECT i.id, i.total_score, i.max_score, i.analysis, i.created_at, d.name as domain_name
     FROM interviews i
     JOIN domains d ON i.domain_id = d.id
     WHERE i.user_id = $1
     ORDER BY i.created_at DESC
     LIMIT 1`,
    [userId]
  );

  let latestInterview = latestInterviewRes.rows[0] || null;
  if (latestInterview && typeof latestInterview.analysis === 'string') {
    try {
      latestInterview = { ...latestInterview, analysis: JSON.parse(latestInterview.analysis) };
    } catch {
      // keep raw
    }
  }

  const stats = statsResult.rows[0] || {};
  const masteryRow = masteryResult.rows[0] || {};
  const accuracy = Math.round(Number(stats.accuracy) || 0);
  const mastery = Math.round(Number(masteryRow.avg_mastery) || 0);

  let level = 'Beginner';
  if (accuracy >= 80 && mastery >= 65) level = 'Advanced';
  else if (accuracy >= 55 || mastery >= 40) level = 'Intermediate';

  return {
    totalQuizzes: Number(stats.total_quizzes) || 0,
    totalCorrect: Number(stats.correct_answers) || 0,
    accuracy,
    mastery,
    avgSpeed: Math.round(Number(masteryRow.avg_speed) || 0),
    avgConsistency: Math.round(Number(masteryRow.avg_consistency) || 0),
    avgTimeSeconds: Math.round(Number(stats.avg_time) || 0),
    level,
    difficultyStats,
    activity: activityResult.rows,
    topicMetrics: topicMetricsResult.rows,
    weakTopics: weakTopics.slice(0, 6),
    domainMetrics: domainMetricsResult.rows.map((d) => ({
      id: d.id,
      name: d.name,
      description: d.description,
      total: Number(d.total_questions) || 1,
      solved: Number(d.solved_questions) || 0,
      percentage: Math.round(((Number(d.solved_questions) || 0) / (Number(d.total_questions) || 1)) * 100),
      accuracy: Math.round(Number(d.domain_accuracy) || 0),
    })),
    latestInterview,
  };
}
