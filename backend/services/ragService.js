import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { query } from '../config/db.js';

dotenv.config();

const INDEX_FILE = path.join(process.cwd(), 'data', 'rag_index.json');
let memoryChunks = [];
let idfMap = new Map();
let avgDocLen = 1;
let indexInitialized = false;

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'of', 'for', 'with',
  'as', 'by', 'it', 'this', 'that', 'are', 'be', 'or', 'from', 'can', 'use', 'used',
  'how', 'what', 'when', 'where', 'why', 'you', 'your', 'we', 'they', 'not', 'but',
]);

export function tokenize(text) {
  if (!text) return [];
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9_+#./-]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function buildCharTrigrams(text) {
  const clean = String(text || '').toLowerCase().replace(/\s+/g, ' ').slice(0, 500);
  const counts = new Map();
  for (let i = 0; i <= clean.length - 3; i++) {
    const tri = clean.slice(i, i + 3);
    counts.set(tri, (counts.get(tri) || 0) + 1);
  }
  return counts;
}

function trigramCosine(mapA, mapB) {
  if (!mapA.size || !mapB.size) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const v of mapA.values()) normA += v * v;
  for (const v of mapB.values()) normB += v * v;
  for (const [k, v] of mapA.entries()) {
    if (mapB.has(k)) dot += v * mapB.get(k);
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB) || 1);
}

function computeBm25(queryTokens, docTokens, docLen) {
  const k1 = 1.5;
  const b = 0.75;
  const tf = new Map();
  for (const tok of docTokens) tf.set(tok, (tf.get(tok) || 0) + 1);

  let score = 0;
  for (const qt of queryTokens) {
    const freq = tf.get(qt) || 0;
    if (freq === 0) continue;
    const idf = idfMap.get(qt) || 0.5;
    const num = freq * (k1 + 1);
    const den = freq + k1 * (1 - b + b * (docLen / (avgDocLen || 1)));
    score += idf * (num / den);
  }
  return score;
}

function parseContentToChunks(row) {
  const chunks = [];
  const baseMeta = {
    topicId: row.topic_id,
    topicName: row.topic_name,
    domain: row.domain_name,
    difficulty: (row.difficulty || 'medium').toLowerCase(),
    materialType: row.material_type,
  };

  if (row.material_type === 'explanation') {
    try {
      const parsed = JSON.parse(row.content);
      if (Array.isArray(parsed.sections)) {
        for (const section of parsed.sections) {
          for (const concept of section.concepts || []) {
            const fullText = `${row.domain_name} | ${row.topic_name} (${row.difficulty}) | ${section.title} - ${concept.name}\n${concept.explanation}`;
            chunks.push({
              id: `topic-${row.topic_id}-${section.title}-${concept.name}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 96),
              ...baseMeta,
              sectionTitle: section.title,
              conceptName: concept.name,
              text: fullText,
              excerpt: String(concept.explanation || '').slice(0, 420),
            });
          }
        }
        return chunks;
      }
    } catch {
      // plain text fallback below
    }
  }

  if (row.content && String(row.content).trim()) {
    chunks.push({
      id: `topic-${row.topic_id}-${row.material_type}-${row.id}`,
      ...baseMeta,
      sectionTitle: `${row.topic_name} (${row.material_type})`,
      conceptName: row.topic_name,
      text: `${row.domain_name} | ${row.topic_name} | ${row.material_type}\n${row.content}`,
      excerpt: String(row.content).slice(0, 420),
    });
  }
  return chunks;
}

function loadCoreJavaRepoDocs() {
  const docs = [];
  const javaDir = path.join(process.cwd(), '..', 'core-java-medium-phase');
  if (!fs.existsSync(javaDir)) return docs;

  try {
    const entries = fs.readdirSync(javaDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const readmePath = path.join(javaDir, entry.name, 'README.md');
      if (fs.existsSync(readmePath)) {
        const text = fs.readFileSync(readmePath, 'utf8').slice(0, 1800);
        docs.push({
          id: `repo-java-${entry.name}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
          topicId: 414,
          topicName: 'Core Java Implementation',
          domain: 'Java',
          difficulty: 'medium',
          materialType: 'repo_guide',
          sectionTitle: entry.name,
          conceptName: entry.name.replace(/^\d+-/, '').replace(/-/g, ' '),
          text: `Java | Core Java Implementation | ${entry.name}\n${text}`,
          excerpt: text.slice(0, 420),
        });
      }
    }
  } catch (err) {
    console.warn('Could not index core-java-medium-phase:', err.message);
  }
  return docs;
}

export async function buildRagIndex(forceRebuild = false) {
  if (indexInitialized && !forceRebuild && memoryChunks.length > 0) {
    return memoryChunks;
  }

  const contentRes = await query(`
    SELECT c.id, c.topic_id, c.material_type, c.content,
           t.name as topic_name, t.difficulty, d.name as domain_name
    FROM content c
    JOIN topics t ON c.topic_id = t.id
    JOIN domains d ON t.domain_id = d.id
    ORDER BY c.topic_id ASC, c.id ASC
  `);

  const allChunks = [];
  for (const row of contentRes.rows) {
    allChunks.push(...parseContentToChunks(row));
  }
  allChunks.push(...loadCoreJavaRepoDocs());

  // Compute IDF and pre-tokenize
  const df = new Map();
  let totalLen = 0;

  memoryChunks = allChunks.map((chunk) => {
    const tokens = tokenize(chunk.text);
    totalLen += tokens.length;
    const seen = new Set(tokens);
    for (const tok of seen) df.set(tok, (df.get(tok) || 0) + 1);
    return {
      ...chunk,
      tokens,
      docLen: tokens.length,
    };
  });

  avgDocLen = memoryChunks.length > 0 ? totalLen / memoryChunks.length : 1;
  idfMap = new Map();
  const N = memoryChunks.length || 1;
  for (const [term, freq] of df.entries()) {
    idfMap.set(term, Math.log(1 + (N - freq + 0.5) / (freq + 0.5)));
  }

  // Persist compact index metadata
  try {
    const dataDir = path.dirname(INDEX_FILE);
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(
      INDEX_FILE,
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        totalChunks: memoryChunks.length,
        domains: [...new Set(memoryChunks.map((c) => c.domain))],
      }, null, 2)
    );
  } catch {
    // non-fatal
  }

  indexInitialized = true;
  console.log(`RAG Hybrid Index ready: ${memoryChunks.length} knowledge chunks indexed`);
  return memoryChunks;
}

export async function embedTextWithGemini(text) {
  const apiKey = process.env.GEMINI_APIKEY || process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/text-embedding-004',
          content: { parts: [{ text: String(text).slice(0, 2000) }] },
        }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = await resp.json();
    return data?.embedding?.values || null;
  } catch {
    return null;
  }
}

async function queryPinecone(vector, topK = 6, filterDomain = null) {
  const apiKey = process.env.PINECONE_API_KEY || process.env.pinecone_apikey;
  const baseUrl = process.env.PINECONE_BASE_URL;
  if (!apiKey || !baseUrl || !Array.isArray(vector)) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const body = {
      vector,
      topK,
      includeMetadata: true,
    };
    if (filterDomain) {
      body.filter = { domain: { $eq: filterDomain } };
    }
    const resp = await fetch(`${baseUrl.replace(/\/$/, '')}/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Api-Key': apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = await resp.json();
    return data.matches || [];
  } catch {
    return null;
  }
}

export async function syncToPinecone(limit = 40) {
  await buildRagIndex();
  const apiKey = process.env.PINECONE_API_KEY || process.env.pinecone_apikey;
  const baseUrl = process.env.PINECONE_BASE_URL;
  if (!apiKey || !baseUrl) {
    return { synced: 0, mode: 'local-only', reason: 'Pinecone credentials missing' };
  }

  const subset = memoryChunks.slice(0, limit);
  const vectors = [];
  for (const chunk of subset) {
    const values = await embedTextWithGemini(chunk.text);
    if (!values) continue;
    vectors.push({
      id: chunk.id,
      values,
      metadata: {
        domain: chunk.domain,
        topicId: chunk.topicId,
        topicName: chunk.topicName,
        difficulty: chunk.difficulty,
        conceptName: chunk.conceptName,
        excerpt: chunk.excerpt,
      },
    });
  }

  if (vectors.length === 0) {
    return { synced: 0, mode: 'local-only', reason: 'Embedding service unreachable' };
  }

  try {
    const resp = await fetch(`${baseUrl.replace(/\/$/, '')}/vectors/upsert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Api-Key': apiKey },
      body: JSON.stringify({ vectors }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      return { synced: 0, mode: 'local-only', reason: errText };
    }
    return { synced: vectors.length, mode: 'pinecone-hybrid' };
  } catch (err) {
    return { synced: 0, mode: 'local-only', reason: err.message };
  }
}

export async function retrieveChunks({
  queryText = '',
  domain = null,
  weakTopics = [],
  targetDifficulty = null,
  topK = 8,
} = {}) {
  await buildRagIndex();

  const weakNames = weakTopics.map((w) => (typeof w === 'string' ? w : w.name)).filter(Boolean);
  const enrichedQuery = [queryText, domain, ...weakNames, targetDifficulty].filter(Boolean).join(' ');
  const qTokens = tokenize(enrichedQuery);
  const qTrigrams = buildCharTrigrams(enrichedQuery);

  // 1. Optional live Pinecone + Gemini Embedding vector retrieval
  let pineconeIds = new Map();
  let retrievalMode = 'hybrid-bm25-semantic-local';

  if (process.env.PINECONE_API_KEY && process.env.PINECONE_BASE_URL && process.env.GEMINI_APIKEY) {
    const embedding = await embedTextWithGemini(enrichedQuery);
    if (embedding) {
      const matches = await queryPinecone(embedding, topK, domain || null);
      if (matches && matches.length > 0) {
        retrievalMode = 'pinecone-gemini-hybrid-rrf';
        matches.forEach((m, idx) => {
          pineconeIds.set(m.id, { rank: idx + 1, score: m.score || 0, metadata: m.metadata });
        });
      }
    }
  }

  // 2. Local Hybrid BM25 + Character Trigram Semantic Scoring + Performance-Gap Rerank
  const candidates = memoryChunks.filter((c) => !domain || c.domain.toLowerCase() === domain.toLowerCase());
  const pool = candidates.length > 0 ? candidates : memoryChunks;

  const bm25Scored = pool
    .map((chunk) => ({
      chunk,
      bm25: computeBm25(qTokens, chunk.tokens, chunk.docLen),
    }))
    .sort((a, b) => b.bm25 - a.bm25);

  const semanticScored = pool
    .map((chunk) => ({
      chunk,
      sim: trigramCosine(qTrigrams, buildCharTrigrams(`${chunk.conceptName} ${chunk.sectionTitle} ${chunk.excerpt}`)),
    }))
    .sort((a, b) => b.sim - a.sim);

  const bm25Rank = new Map(bm25Scored.map((item, idx) => [item.chunk.id, idx + 1]));
  const semRank = new Map(semanticScored.map((item, idx) => [item.chunk.id, idx + 1]));

  const rrfRanked = pool
    .map((chunk) => {
      const rBm25 = bm25Rank.get(chunk.id) || 999;
      const rSem = semRank.get(chunk.id) || 999;
      let rrf = 1 / (60 + rBm25) + 1 / (60 + rSem);

      if (pineconeIds.has(chunk.id)) {
        rrf += 1.4 / (60 + pineconeIds.get(chunk.id).rank);
      }

      // Performance-aware boost: prioritize chunks matching weak topics & target difficulty
      const matchesWeakTopic = weakNames.some(
        (wn) =>
          chunk.topicName.toLowerCase().includes(wn.toLowerCase()) ||
          wn.toLowerCase().includes(chunk.topicName.toLowerCase())
      );
      if (matchesWeakTopic) rrf *= 1.35;
      if (targetDifficulty && chunk.difficulty === targetDifficulty.toLowerCase()) rrf *= 1.15;

      return {
        id: chunk.id,
        topicId: chunk.topicId,
        topicName: chunk.topicName,
        domain: chunk.domain,
        difficulty: chunk.difficulty,
        sectionTitle: chunk.sectionTitle,
        conceptName: chunk.conceptName,
        excerpt: chunk.excerpt,
        text: chunk.text,
        score: Number(rrf.toFixed(5)),
        sourceLabel: `${chunk.domain} • ${chunk.topicName} • ${chunk.conceptName}`,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return {
    retrievalMode,
    totalIndexedChunks: memoryChunks.length,
    chunks: rrfRanked,
  };
}

export function getRagTelemetry() {
  return {
    indexedChunks: memoryChunks.length,
    indexInitialized,
    geminiConfigured: Boolean(process.env.GEMINI_APIKEY || process.env.GEMINI_API_KEY),
    pineconeConfigured: Boolean((process.env.PINECONE_API_KEY || process.env.pinecone_apikey) && process.env.PINECONE_BASE_URL),
    youtubeApiConfigured: Boolean(process.env.YOUTUBE_API_KEY),
    pineconeIndex: process.env.PINECONE_INDEX || 'learning',
  };
}
