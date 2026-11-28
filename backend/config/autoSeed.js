import fs from 'fs';
import path from 'path';
import { query, getDbMode } from './db.js';
import { hashPassword } from '../middleware/authMiddleware.js';
import { createNotification } from '../controllers/notificationController.js';

const DOMAINS = [
  { id: 1, name: 'Python', description: 'Python programming from fundamentals to async architecture and metaprogramming.' },
  { id: 2, name: 'Java', description: 'Core Java, OOP, JVM internals, Collections, Streams, and enterprise concurrency.' },
  { id: 3, name: 'SQL', description: 'Relational databases, joins, CTEs, window functions, indexing, and query tuning.' },
  { id: 5, name: 'JavaScript', description: 'Modern ES6+ JavaScript, DOM, async event loop, and scalable frontend architecture.' },
  { id: 7, name: 'Machine Learning', description: 'Supervised/unsupervised ML, feature engineering, deep learning, NLP, and MLOps.' },
];

const TOPICS = [
  { id: 410, domain_id: 1, name: 'Python Foundations', difficulty: 'easy', description: 'Syntax, dynamic typing, data types, collections, and control flow.' },
  { id: 411, domain_id: 1, name: 'Core Python Implementation', difficulty: 'medium', description: 'Comprehensions, lambdas, modules, file I/O, and error handling.' },
  { id: 412, domain_id: 1, name: 'Advanced Python Architecture', difficulty: 'hard', description: 'OOP design, decorators, generators, concurrency, and testing.' },

  { id: 413, domain_id: 2, name: 'Java Foundations', difficulty: 'easy', description: 'JVM/JRE/JDK, primitives, strings, operators, and core syntax.' },
  { id: 414, domain_id: 2, name: 'Core Java Implementation', difficulty: 'medium', description: 'OOP, Collections, Generics, Exceptions, Lambda & Stream API.' },
  { id: 415, domain_id: 2, name: 'Advanced Java Architecture', difficulty: 'hard', description: 'Multithreading, ExecutorService, Design Patterns, and JVM tuning.' },

  { id: 416, domain_id: 5, name: 'JavaScript Foundations', difficulty: 'easy', description: 'Variables, scope, hoisting, closures, and arrays/objects.' },
  { id: 417, domain_id: 5, name: 'Core JavaScript (ES6+)', difficulty: 'medium', description: 'Classes, Promises, async/await, DOM, events, and Fetch API.' },
  { id: 418, domain_id: 5, name: 'Advanced JS Architecture', difficulty: 'hard', description: 'Event loop microtasks, Web Workers, functional patterns, and security.' },

  { id: 419, domain_id: 7, name: 'ML Foundations', difficulty: 'easy', description: 'ML workflow, NumPy/Pandas, linear algebra, probability, and preprocessing.' },
  { id: 420, domain_id: 7, name: 'Core ML Algorithms', difficulty: 'medium', description: 'Regression, classification, ensembles, cross-validation, and tuning.' },
  { id: 421, domain_id: 7, name: 'Advanced ML Mastery', difficulty: 'hard', description: 'Neural networks, NLP/Transformers, recommender systems, and MLOps.' },

  { id: 422, domain_id: 3, name: 'SQL Foundations', difficulty: 'easy', description: 'Relational tables, CRUD, constraints, filtering, and basic aggregates.' },
  { id: 423, domain_id: 3, name: 'Advanced SQL Queries', difficulty: 'medium', description: 'Joins, subqueries, CTEs, window functions, and index optimization.' },
  { id: 424, domain_id: 3, name: 'SQL Mastery & Architecture', difficulty: 'hard', description: 'ACID transactions, views, JSONB/FTS, partitioning, and scaling.' },
];

const DOMAIN_DIFFICULTY_TO_TOPIC = {
  Python: { easy: 410, medium: 411, hard: 412 },
  Java: { easy: 413, medium: 414, hard: 415 },
  JavaScript: { easy: 416, medium: 417, hard: 418 },
  'Machine Learning': { easy: 419, medium: 420, hard: 421 },
  SQL: { easy: 422, medium: 423, hard: 424 },
};

function normalizeQuizItem(q) {
  let optionsList = [];
  let resolvedCorrect = q.correctAnswer ?? q.correct_answer ?? '';

  if (Array.isArray(q.options)) {
    optionsList = q.options.map((opt) => String(opt));
  } else if (q.options && typeof q.options === 'object') {
    const entries = Object.entries(q.options);
    optionsList = entries.map(([, val]) => String(val));
    if (resolvedCorrect in q.options) {
      resolvedCorrect = String(q.options[resolvedCorrect]);
    }
  }

  return {
    question: q.question,
    code: q.code || '',
    options: optionsList,
    correct_answer: String(resolvedCorrect),
    explanation: q.explanation || '',
  };
}

export async function autoSeedDatabase() {
  try {
    // 1. Seed Domains
    const domainCountRes = await query('SELECT COUNT(*) as cnt FROM domains');
    if (Number(domainCountRes.rows[0].cnt) === 0) {
      for (const d of DOMAINS) {
        await query(
          `INSERT INTO domains (id, name, description) VALUES ($1, $2, $3) ON CONFLICT (name) DO NOTHING`,
          [d.id, d.name, d.description]
        );
      }
      console.log('Seeded 5 core domains');
    }

    // 2. Seed Canonical Topics (410..424)
    const topicCheck = await query('SELECT COUNT(*) as cnt FROM topics WHERE id BETWEEN 410 AND 424');
    if (Number(topicCheck.rows[0].cnt) < TOPICS.length) {
      for (const t of TOPICS) {
        const exists = await query('SELECT id FROM topics WHERE id = $1', [t.id]);
        if (exists.rows.length === 0) {
          await query(
            `INSERT INTO topics (id, domain_id, name, difficulty, description) VALUES ($1, $2, $3, $4, $5)`,
            [t.id, t.domain_id, t.name, t.difficulty, t.description]
          );
        }
      }
      console.log('Seeded 15 canonical topics');
    }

    // 3. Seed Curriculum Content
    const contentCountRes = await query('SELECT COUNT(*) as cnt FROM content');
    if (Number(contentCountRes.rows[0].cnt) === 0) {
      const seedFile = path.join(process.cwd(), 'data', 'curriculumSeed.json');
      if (fs.existsSync(seedFile)) {
        const seedData = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
        for (const [topicIdStr, sectionObj] of Object.entries(seedData.topicsContent || {})) {
          await query(
            `INSERT INTO content (topic_id, material_type, content) VALUES ($1, $2, $3)`,
            [Number(topicIdStr), 'explanation', JSON.stringify(sectionObj)]
          );
        }
        if (seedData.javaExamples) {
          await query(
            `INSERT INTO content (topic_id, material_type, content) VALUES ($1, $2, $3)`,
            [413, 'examples', JSON.stringify(seedData.javaExamples)]
          );
        }
        for (const item of seedData.professionalContent || []) {
          if (item.examples) {
            await query(
              `INSERT INTO content (topic_id, material_type, content) VALUES ($1, $2, $3)`,
              [item.topic_id, 'examples', item.examples]
            );
          }
          if (item.exercises) {
            await query(
              `INSERT INTO content (topic_id, material_type, content) VALUES ($1, $2, $3)`,
              [item.topic_id, 'exercises', item.exercises]
            );
          }
        }
        console.log('Seeded rich curriculum content for all 15 topics');
      }
    }

    // 4. Seed Quizzes from quiz_ques/*.json
    const quizCountRes = await query('SELECT COUNT(*) as cnt FROM quizzes');
    if (Number(quizCountRes.rows[0].cnt) === 0) {
      const quizDir = path.join(process.cwd(), 'quiz_ques');
      if (fs.existsSync(quizDir)) {
        const files = fs.readdirSync(quizDir).filter((f) => f.endsWith('.json'));
        let inserted = 0;
        for (const file of files) {
          const data = JSON.parse(fs.readFileSync(path.join(quizDir, file), 'utf8'));
          const topicMap = DOMAIN_DIFFICULTY_TO_TOPIC[data.domain];
          if (!topicMap) continue;

          for (const [difficulty, questions] of Object.entries(data.phases || {})) {
            const diff = difficulty.toLowerCase();
            const topicId = topicMap[diff] || topicMap.easy;
            if (!Array.isArray(questions)) continue;

            for (const rawQ of questions) {
              const norm = normalizeQuizItem(rawQ);
              if (!norm.question || norm.options.length === 0 || !norm.correct_answer) continue;
              await query(
                `INSERT INTO quizzes (topic_id, question, code, options, correct_answer, explanation, difficulty)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)
                 ON CONFLICT (topic_id, question, code) DO NOTHING`,
                [
                  topicId,
                  norm.question,
                  norm.code,
                  JSON.stringify(norm.options),
                  norm.correct_answer,
                  norm.explanation,
                  diff,
                ]
              );
              inserted++;
            }
          }
        }
        console.log(`Seeded ${inserted} adaptive quiz questions across 5 domains`);
      }
    }

    // 5. Seed Demo User + starter analytics if DB has zero users
    const userCountRes = await query('SELECT COUNT(*) as cnt FROM users');
    if (Number(userCountRes.rows[0].cnt) === 0) {
      const demoPassword = hashPassword('Demo@1234');
      const userRes = await query(
        `INSERT INTO users (id, name, email, password, role)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, email`,
        [1, 'Alex Mercer', 'demo@learnai.dev', demoPassword, 'student']
      );
      const demoUserId = userRes.rows[0]?.id || 1;

      // Seed realistic diagnostic telemetry so dashboard charts & RAG optimizer show meaningful analytics immediately
      const sampleTopicStats = [
        { topicId: 410, total: 8, correct: 7, avgTime: 18 },  // Python Easy: strong
        { topicId: 411, total: 6, correct: 4, avgTime: 32 },  // Python Medium: moderate
        { topicId: 422, total: 6, correct: 5, avgTime: 22 },  // SQL Easy: strong
        { topicId: 419, total: 6, correct: 2, avgTime: 48 },  // ML Foundations: weak
        { topicId: 420, total: 5, correct: 2, avgTime: 55 },  // Core ML: weak
        { topicId: 414, total: 6, correct: 3, avgTime: 42 },  // Core Java: needs work
        { topicId: 417, total: 5, correct: 4, avgTime: 26 },  // Core JS: solid
      ];

      for (const stat of sampleTopicStats) {
        const qRes = await query('SELECT id, options, correct_answer FROM quizzes WHERE topic_id = $1 LIMIT $2', [
          stat.topicId,
          stat.total,
        ]);
        const rows = qRes.rows;
        for (let i = 0; i < rows.length; i++) {
          const q = rows[i];
          const isCorrect = i < stat.correct;
          const opts = Array.isArray(q.options) ? q.options : [];
          const wrongOpt = opts.find((o) => o !== q.correct_answer) || 'Incorrect';
          const selected = isCorrect ? q.correct_answer : wrongOpt;
          const daysAgo = (i % 10) + 1;
          const attemptDate = new Date(Date.now() - daysAgo * 86400000).toISOString();
          await query(
            `INSERT INTO quiz_results (user_id, quiz_id, topic_id, selected_answer, is_correct, time_taken, attempted_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [demoUserId, q.id, stat.topicId, selected, isCorrect, stat.avgTime + i * 3, attemptDate]
          );
        }

        const accuracy = rows.length > 0 ? Math.round((Math.min(stat.correct, rows.length) / rows.length) * 100) : 0;
        const speed = Math.max(25, Math.min(100, Math.round(100 - stat.avgTime)));
        const consistency = Math.round(accuracy * 0.85 + 10);
        const mastery = Math.round(accuracy * 0.7 + speed * 0.15 + Math.min(100, rows.length * 10) * 0.15);

        await query(
          `INSERT INTO performance_metrics (user_id, topic_id, accuracy, speed, consistency, mastery_score)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (user_id, topic_id)
           DO UPDATE SET accuracy = EXCLUDED.accuracy, speed = EXCLUDED.speed, consistency = EXCLUDED.consistency, mastery_score = EXCLUDED.mastery_score`,
          [demoUserId, stat.topicId, accuracy, speed, consistency, mastery]
        );
      }

      await query(
        `INSERT INTO user_progress (user_id, topic_id, status, completion_percentage)
         VALUES ($1, 410, 'completed', 100), ($1, 422, 'completed', 100), ($1, 419, 'in_progress', 40)
         ON CONFLICT (user_id, topic_id) DO NOTHING`,
        [demoUserId]
      );

      await createNotification(
        demoUserId,
        'accuracy_improved',
        'Diagnostic telemetry loaded: Strongest in Python Foundations (88%), priority focus on ML Foundations & Core ML Algorithms.'
      );
      await createNotification(
        demoUserId,
        'system',
        'AI RAG Learning Path Optimizer is ready. Generate your personalized roadmap with Gemini + Pinecone hybrid retrieval.'
      );

      console.log('Seeded demo student (demo@learnai.dev / Demo@1234) with starter performance telemetry');
    }

    // Ensure PostgreSQL serial sequences stay ahead of explicitly seeded IDs
    if (getDbMode() === 'postgres') {
      await query(`SELECT setval(pg_get_serial_sequence('domains', 'id'), COALESCE((SELECT MAX(id) FROM domains), 1))`);
      await query(`SELECT setval(pg_get_serial_sequence('topics', 'id'), COALESCE((SELECT MAX(id) FROM topics), 1))`);
      await query(`SELECT setval(pg_get_serial_sequence('users', 'id'), COALESCE((SELECT MAX(id) FROM users), 1))`);
    }
  } catch (error) {
    console.error('Auto-seeding error:', error);
  }
}
