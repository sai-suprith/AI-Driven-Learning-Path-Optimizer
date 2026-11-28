import pg from 'pg';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

const { Pool } = pg;

let pool = null;
let sqliteDb = null;
let dbMode = 'uninitialized';

const DATA_DIR = path.join(process.cwd(), 'data');
const SQLITE_PATH = path.join(DATA_DIR, 'learning_optimizer.sqlite');

async function initSqlite() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const { DatabaseSync } = await import('node:sqlite');
  sqliteDb = new DatabaseSync(SQLITE_PATH);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
  dbMode = 'sqlite';
  console.log(`Connected to embedded SQLite database at ${SQLITE_PATH}`);
}

async function detectAndInitEngine() {
  if (dbMode !== 'uninitialized') return;

  const forceSqlite = process.env.USE_SQLITE === 'true';
  if (!forceSqlite) {
    try {
      const poolConfig = process.env.DATABASE_URL
        ? {
            connectionString: process.env.DATABASE_URL,
            ssl: process.env.PG_SSL === 'false' ? false : { rejectUnauthorized: false },
            connectionTimeoutMillis: 3000,
          }
        : {
            user: process.env.DB_USER || 'postgres',
            host: process.env.DB_HOST || 'localhost',
            database: process.env.DB_NAME || 'learning_optimizer',
            password: process.env.DB_PASSWORD || 'suma2812',
            port: Number(process.env.DB_PORT) || 5432,
            connectionTimeoutMillis: 1800,
          };
      const candidate = new Pool(poolConfig);
      await candidate.query('SELECT 1');
      pool = candidate;
      dbMode = 'postgres';
      console.log('Connected to PostgreSQL database');
      return;
    } catch (err) {
      console.warn(`PostgreSQL unavailable (${err.message}). Falling back to embedded SQLite persistence.`);
    }
  }

  await initSqlite();
}

function normalizeSqlForSqlite(sql, params = []) {
  const expandedParams = [];
  let outSql = sql;

  // Replace Postgres-specific date/cast expressions
  outSql = outSql.replace(/date_trunc\('day',\s*([^)]+)\)::date/gi, 'date($1)');
  outSql = outSql.replace(/CURRENT_DATE\s*-\s*INTERVAL\s*'(\d+)\s*months?'/gi, "date('now', '-$1 months')");
  outSql = outSql.replace(/CURRENT_DATE\s*-\s*INTERVAL\s*'(\d+)\s*days?'/gi, "date('now', '-$1 days')");
  outSql = outSql.replace(/::date/gi, '');
  outSql = outSql.replace(/::int(eger)?/gi, '');
  outSql = outSql.replace(/\bILIKE\b/gi, 'LIKE');
  outSql = outSql.replace(/\bEXCLUDED\./g, 'excluded.');

  // Replace boolean literals in SQL expressions
  outSql = outSql.replace(/\bis_correct\s*=\s*true\b/gi, 'is_correct = 1');
  outSql = outSql.replace(/\bis_correct\s*=\s*false\b/gi, 'is_correct = 0');

  // Expand `= ANY($N)` into `IN (?, ?, ...)` and remap `$N` sequentially
  outSql = outSql.replace(/=\s*ANY\(\$(\d+)\)|\$(\d+)/g, (match, anyIdx, stdIdx) => {
    if (anyIdx !== undefined) {
      const idx = Number(anyIdx) - 1;
      const arr = Array.isArray(params[idx]) ? params[idx] : [];
      if (arr.length === 0) {
        return 'IN (SELECT NULL WHERE 1=0)';
      }
      for (const item of arr) {
        expandedParams.push(normalizeParam(item));
      }
      return `IN (${arr.map(() => '?').join(', ')})`;
    }
    const idx = Number(stdIdx) - 1;
    expandedParams.push(normalizeParam(params[idx]));
    return '?';
  });

  return { sql: outSql, params: expandedParams };
}

function normalizeParam(val) {
  if (val === undefined) return null;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val instanceof Date) return val.toISOString();
  if (val !== null && typeof val === 'object') return JSON.stringify(val);
  return val;
}

function postProcessRow(row) {
  if (!row || typeof row !== 'object') return row;
  const processed = { ...row };
  if ('is_correct' in processed && typeof processed.is_correct === 'number') {
    processed.is_correct = processed.is_correct === 1;
  }
  if ('options' in processed && typeof processed.options === 'string') {
    try {
      processed.options = JSON.parse(processed.options);
    } catch {
      // keep raw string if non-JSON
    }
  }
  return processed;
}

export const getDbMode = () => dbMode;

export const query = async (text, params = []) => {
  await detectAndInitEngine();

  if (dbMode === 'postgres') {
    return pool.query(text, params);
  }

  const { sql, params: bound } = normalizeSqlForSqlite(text, params);
  const trimmed = sql.trim().toUpperCase();
  const stmt = sqliteDb.prepare(sql);

  const expectsRows =
    trimmed.startsWith('SELECT') ||
    trimmed.startsWith('WITH') ||
    trimmed.startsWith('PRAGMA') ||
    /\bRETURNING\b/i.test(sql);

  if (expectsRows) {
    const rows = stmt.all(...bound).map(postProcessRow);
    return { rows, rowCount: rows.length };
  }

  const info = stmt.run(...bound);
  return { rows: [], rowCount: info.changes ?? 0, lastInsertRowid: info.lastInsertRowid };
};

export const initDatabase = async () => {
  await detectAndInitEngine();

  if (dbMode === 'postgres') {
    await query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) DEFAULT 'student',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS domains (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS topics (
        id SERIAL PRIMARY KEY,
        domain_id INTEGER REFERENCES domains(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        difficulty VARCHAR(50),
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS content (
        id SERIAL PRIMARY KEY,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        material_type VARCHAR(50),
        content TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS quizzes (
        id SERIAL PRIMARY KEY,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        question TEXT NOT NULL,
        code TEXT NOT NULL DEFAULT '',
        options JSONB NOT NULL,
        correct_answer VARCHAR(255) NOT NULL,
        explanation TEXT,
        difficulty VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(topic_id, question, code)
      );

      ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS code TEXT DEFAULT '';

      CREATE TABLE IF NOT EXISTS quiz_results (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        quiz_id INTEGER REFERENCES quizzes(id) ON DELETE CASCADE,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        selected_answer VARCHAR(255),
        is_correct BOOLEAN,
        time_taken INTEGER,
        attempted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS performance_metrics (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        accuracy DECIMAL(5,2),
        speed DECIMAL(5,2),
        consistency DECIMAL(5,2),
        mastery_score DECIMAL(5,2),
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, topic_id)
      );

      CREATE TABLE IF NOT EXISTS recommendations (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        reason TEXT,
        priority INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, topic_id)
      );

      CREATE TABLE IF NOT EXISTS user_progress (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        status VARCHAR(50) DEFAULT 'not_started',
        completion_percentage DECIMAL(5,2) DEFAULT 0,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, topic_id)
      );

      CREATE TABLE IF NOT EXISTS interviews (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        domain_id INTEGER REFERENCES domains(id) ON DELETE CASCADE,
        total_score INTEGER,
        max_score INTEGER,
        analysis TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS interview_questions (
        id SERIAL PRIMARY KEY,
        interview_id INTEGER REFERENCES interviews(id) ON DELETE CASCADE,
        quiz_id INTEGER REFERENCES quizzes(id) ON DELETE CASCADE,
        user_answer VARCHAR(255),
        is_correct BOOLEAN,
        order_index INTEGER
      );

      CREATE TABLE IF NOT EXISTS feedback (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        interview_id INTEGER REFERENCES interviews(id) ON DELETE CASCADE,
        rating INTEGER CHECK (rating >= 1 AND rating <= 5),
        comments TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS learning_paths (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        domain_name VARCHAR(255),
        goal TEXT,
        path_json JSONB NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS notifications_fallback (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        type VARCHAR(50) DEFAULT 'system',
        message TEXT NOT NULL,
        read BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
  } else {
    sqliteDb.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'student',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS domains (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS topics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        domain_id INTEGER REFERENCES domains(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        difficulty TEXT,
        description TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS content (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        material_type TEXT,
        content TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS quizzes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        question TEXT NOT NULL,
        code TEXT NOT NULL DEFAULT '',
        options TEXT NOT NULL,
        correct_answer TEXT NOT NULL,
        explanation TEXT,
        difficulty TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(topic_id, question, code)
      );

      CREATE TABLE IF NOT EXISTS quiz_results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        quiz_id INTEGER REFERENCES quizzes(id) ON DELETE CASCADE,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        selected_answer TEXT,
        is_correct INTEGER,
        time_taken INTEGER,
        attempted_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS performance_metrics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        accuracy REAL,
        speed REAL,
        consistency REAL,
        mastery_score REAL,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, topic_id)
      );

      CREATE TABLE IF NOT EXISTS recommendations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        reason TEXT,
        priority INTEGER,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, topic_id)
      );

      CREATE TABLE IF NOT EXISTS user_progress (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        topic_id INTEGER REFERENCES topics(id) ON DELETE CASCADE,
        status TEXT DEFAULT 'not_started',
        completion_percentage REAL DEFAULT 0,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, topic_id)
      );

      CREATE TABLE IF NOT EXISTS interviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        domain_id INTEGER REFERENCES domains(id) ON DELETE CASCADE,
        total_score INTEGER,
        max_score INTEGER,
        analysis TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS interview_questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        interview_id INTEGER REFERENCES interviews(id) ON DELETE CASCADE,
        quiz_id INTEGER REFERENCES quizzes(id) ON DELETE CASCADE,
        user_answer TEXT,
        is_correct INTEGER,
        order_index INTEGER
      );

      CREATE TABLE IF NOT EXISTS feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        interview_id INTEGER REFERENCES interviews(id) ON DELETE CASCADE,
        rating INTEGER CHECK (rating >= 1 AND rating <= 5),
        comments TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS learning_paths (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        domain_name TEXT,
        goal TEXT,
        path_json TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS notifications_fallback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        type TEXT DEFAULT 'system',
        message TEXT NOT NULL,
        read INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);
  }

  console.log(`Database initialized successfully (mode: ${dbMode})`);
};

export default {
  query,
  end: async () => {
    if (pool) await pool.end();
    if (sqliteDb) sqliteDb.close();
  },
};
