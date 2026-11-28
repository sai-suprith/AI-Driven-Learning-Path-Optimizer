import { query } from '../config/db.js';

export const getContentByTopic = async (req, res) => {
  const { topicId } = req.params;
  try {
    const result = await query(
      `SELECT c.*, t.name as topic_name, t.domain_id, t.difficulty
       FROM content c
       JOIN topics t ON c.topic_id = t.id
       WHERE c.topic_id = $1
       ORDER BY c.id ASC`,
      [topicId]
    );
    res.status(200).json({
      message: 'Content fetched successfully',
      data: result.rows,
    });
  } catch (error) {
    console.error('Error fetching content:', error);
    res.status(500).json({ error: 'Internal server error while fetching content.' });
  }
};

export const getUserProgress = async (req, res) => {
  const { userId } = req.params;
  try {
    const result = await query(
      `SELECT up.*, t.name as topic_name, t.domain_id, t.difficulty
       FROM user_progress up
       JOIN topics t ON up.topic_id = t.id
       WHERE up.user_id = $1`,
      [userId]
    );
    res.status(200).json({ data: result.rows });
  } catch (error) {
    console.error('Error fetching user progress:', error);
    res.status(500).json({ error: 'Internal server error while fetching progress.' });
  }
};

export const updateUserProgress = async (req, res) => {
  const { userId: bodyUserId, topicId, status, completionPercentage } = req.body;
  const userId = bodyUserId || req.user?.id;

  if (!userId || !topicId) {
    return res.status(400).json({ error: 'userId and topicId are required.' });
  }

  try {
    const finalStatus = status || (Number(completionPercentage) >= 100 ? 'completed' : 'in_progress');
    const finalPct = completionPercentage ?? (finalStatus === 'completed' ? 100 : 50);

    const result = await query(
      `INSERT INTO user_progress (user_id, topic_id, status, completion_percentage)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, topic_id)
       DO UPDATE SET status = EXCLUDED.status, completion_percentage = EXCLUDED.completion_percentage, updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [userId, topicId, finalStatus, finalPct]
    );

    res.status(200).json({ message: 'Progress updated', data: result.rows[0] });
  } catch (error) {
    console.error('Error updating user progress:', error);
    res.status(500).json({ error: 'Internal server error while updating progress.' });
  }
};
