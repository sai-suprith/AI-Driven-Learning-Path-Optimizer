import dotenv from 'dotenv';

dotenv.config();

const GEMINI_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];

async function callGemini({ prompt, systemInstruction, jsonMode = false }) {
  const apiKey = process.env.GEMINI_APIKEY || process.env.GEMINI_API_KEY;
  if (!apiKey) return { ok: false, reason: 'GEMINI_APIKEY missing' };

  for (const model of GEMINI_MODELS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      const body = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 2800,
          ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      };
      if (systemInstruction) {
        body.systemInstruction = { parts: [{ text: systemInstruction }] };
      }

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);

      if (!resp.ok) {
        const errBody = await resp.text();
        console.warn(`Gemini ${model} returned ${resp.status}: ${errBody.slice(0, 180)}`);
        continue;
      }

      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        return { ok: true, model, text };
      }
    } catch (err) {
      console.warn(`Gemini ${model} error: ${err.message}`);
    }
  }

  return { ok: false, reason: 'All Gemini models unavailable or timed out' };
}

function buildFallbackLearningPath({ analytics, retrievedChunks, domainVideosMap, focusDomain, goal }) {
  const weakTopics = analytics.weakTopics || [];
  const topicMetrics = analytics.topicMetrics || [];
  const selectedDomain = focusDomain && focusDomain !== 'auto'
    ? focusDomain
    : (weakTopics[0]?.domain_name || topicMetrics[0]?.domain_name || 'Python');

  const domainChunks = retrievedChunks.filter(
    (c) => !selectedDomain || c.domain.toLowerCase() === selectedDomain.toLowerCase()
  );
  const chunksPool = domainChunks.length > 0 ? domainChunks : retrievedChunks;

  // Build ordered phases from weak topics + next difficulty progression
  const phases = [];
  const seenTopics = new Set();

  // Priority 1: Weak topics (< 70% accuracy)
  for (const wt of weakTopics.slice(0, 3)) {
    if (seenTopics.has(wt.name)) continue;
    seenTopics.add(wt.name);
    const matchedChunks = chunksPool.filter((c) => c.topicName === wt.name).slice(0, 3);
    const videos = domainVideosMap[wt.name] || domainVideosMap[selectedDomain] || [];
    phases.push({
      phaseNumber: phases.length + 1,
      phaseTitle: `Remediate ${wt.name}`,
      topicId: wt.topic_id,
      topicName: wt.name,
      domain: wt.domain_name || selectedDomain,
      difficulty: wt.difficulty || 'medium',
      priority: Number(wt.accuracy) < 50 ? 'critical' : 'high',
      currentMastery: Math.round(Number(wt.mastery_score) || Number(wt.accuracy) || 0),
      targetMastery: 85,
      estimatedHours: 3,
      whyRecommended: `Your current accuracy in ${wt.name} is ${Math.round(Number(wt.accuracy))}% (mastery ${Math.round(Number(wt.mastery_score) || 0)}%). Closing this gap unlocks stronger performance across ${wt.domain_name || selectedDomain}.`,
      keyConcepts: matchedChunks.map((c) => c.conceptName).slice(0, 4),
      studyGuideSummary:
        matchedChunks.map((c) => `• ${c.conceptName}: ${c.excerpt.slice(0, 180)}...`).join('\n') ||
        `Focus on core mental models, edge-case drills, and timed problem solving in ${wt.name}.`,
      practiceTask: `Complete 10 timed ${wt.difficulty || 'medium'} questions in ${wt.name} aiming for >=85% accuracy.`,
      citations: matchedChunks.map((c) => c.sourceLabel),
      videos: videos.slice(0, 2),
    });
  }

  // Fill remaining phases up to 4 using retrieved RAG chunks for target domain
  const groupedByTopic = new Map();
  for (const chunk of chunksPool) {
    if (seenTopics.has(chunk.topicName)) continue;
    if (!groupedByTopic.has(chunk.topicName)) groupedByTopic.set(chunk.topicName, []);
    groupedByTopic.get(chunk.topicName).push(chunk);
  }

  for (const [topicName, tChunks] of groupedByTopic.entries()) {
    if (phases.length >= 4) break;
    seenTopics.add(topicName);
    const first = tChunks[0];
    const metric = topicMetrics.find((m) => m.name === topicName);
    const curMastery = metric ? Math.round(Number(metric.mastery_score) || 0) : 0;
    const videos = domainVideosMap[topicName] || domainVideosMap[first.domain] || [];

    phases.push({
      phaseNumber: phases.length + 1,
      phaseTitle: `Master ${topicName}`,
      topicId: first.topicId,
      topicName,
      domain: first.domain,
      difficulty: first.difficulty,
      priority: curMastery < 60 ? 'high' : 'medium',
      currentMastery: curMastery,
      targetMastery: 90,
      estimatedHours: first.difficulty === 'hard' ? 5 : 3.5,
      whyRecommended:
        curMastery > 0
          ? `Build on your ${curMastery}% baseline mastery in ${topicName} toward interview-grade fluency.`
          : `Recommended next milestone in ${first.domain} aligned with your goal: "${goal || 'Full-Stack & AI Engineering Readiness'}".`,
      keyConcepts: tChunks.map((c) => c.conceptName).slice(0, 4),
      studyGuideSummary: tChunks.map((c) => `• ${c.conceptName}: ${c.excerpt.slice(0, 180)}...`).join('\n'),
      practiceTask: `Review the generated study notes for ${topicName} and pass a ${first.difficulty} adaptive quiz.`,
      citations: tChunks.slice(0, 3).map((c) => c.sourceLabel),
      videos: videos.slice(0, 2),
    });
  }

  return {
    generatorMode: 'rag-synthesizer-fallback',
    model: 'hybrid-rag-deterministic-engine',
    summary: `Adaptive ${phases.length}-phase learning path calibrated from ${analytics.totalQuizzes || 0} quiz attempts (${analytics.accuracy || 0}% overall accuracy) and ${retrievedChunks.length} retrieved curriculum vectors.`,
    readinessScore: Math.min(98, Math.max(22, Math.round((analytics.mastery || 0) * 0.65 + (analytics.accuracy || 0) * 0.35))),
    estimatedTotalHours: phases.reduce((acc, p) => acc + p.estimatedHours, 0),
    strategyRationale:
      weakTopics.length > 0
        ? `Prioritizes remediating weak topics (${weakTopics.slice(0, 3).map((w) => w.name).join(', ')}) before advancing to higher-complexity architectural modules.`
        : `Balances foundational reinforcement with progressive ${selectedDomain} mastery drills.`,
    phases,
  };
}

export async function generatePersonalizedLearningPath({
  analytics,
  retrievedChunks,
  domainVideosMap,
  focusDomain = 'auto',
  goal = 'Master technical interviews & production engineering',
}) {
  const contextText = retrievedChunks
    .slice(0, 8)
    .map((c, i) => `[Chunk ${i + 1} | ${c.sourceLabel} | topicId=${c.topicId} | difficulty=${c.difficulty}]\n${c.excerpt}`)
    .join('\n\n');

  const analyticsSnapshot = {
    overallAccuracy: analytics.accuracy,
    averageMastery: analytics.mastery,
    totalQuizzes: analytics.totalQuizzes,
    difficultyStats: analytics.difficultyStats,
    weakTopics: (analytics.weakTopics || []).map((w) => ({
      topicId: w.topic_id,
      name: w.name,
      domain: w.domain_name,
      accuracy: Math.round(Number(w.accuracy)),
      mastery: Math.round(Number(w.mastery_score) || 0),
    })),
    latestInterview: analytics.latestInterview || null,
  };

  const prompt = `You are an industrial-grade AI Learning Path Architect using Retrieval-Augmented Generation (RAG).
Generate a personalized, multi-phase learning path in strict JSON matching the schema below.

LEARNER PERFORMANCE ANALYTICS:
${JSON.stringify(analyticsSnapshot, null, 2)}

TARGET FOCUS DOMAIN: ${focusDomain}
LEARNER GOAL: ${goal}

RETRIEVED CURRICULUM CONTEXT (ground your recommendations and citations strictly in these chunks):
${contextText}

Return ONLY valid JSON with this exact shape:
{
  "summary": "2-sentence executive summary referencing learner metrics",
  "readinessScore": 0-100 integer,
  "estimatedTotalHours": number,
  "strategyRationale": "Why this ordering maximizes mastery speed",
  "phases": [
    {
      "phaseNumber": 1,
      "phaseTitle": "Actionable title",
      "topicId": number,
      "topicName": "Exact topic name from context",
      "domain": "Python|Java|JavaScript|Machine Learning|SQL",
      "difficulty": "easy|medium|hard",
      "priority": "critical|high|medium",
      "currentMastery": 0-100,
      "targetMastery": 85,
      "estimatedHours": number,
      "whyRecommended": "Specific analytics-driven reason",
      "keyConcepts": ["concept 1", "concept 2", "concept 3"],
      "studyGuideSummary": "Structured multi-line concise technical guide with concrete examples",
      "practiceTask": "Specific hands-on coding or quiz drill",
      "citations": ["Domain • Topic • Concept"]
    }
  ]
}`;

  const llmResult = await callGemini({
    prompt,
    systemInstruction: 'You output strictly valid JSON. Every recommendation must reference the learner performance analytics and retrieved curriculum chunks.',
    jsonMode: true,
  });

  if (llmResult.ok) {
    try {
      const parsed = JSON.parse(llmResult.text);
      if (Array.isArray(parsed.phases) && parsed.phases.length > 0) {
        parsed.phases = parsed.phases.map((p, idx) => ({
          ...p,
          phaseNumber: p.phaseNumber || idx + 1,
          videos: (domainVideosMap[p.topicName] || domainVideosMap[p.domain] || []).slice(0, 2),
        }));
        return {
          generatorMode: 'gemini-rag-llm',
          model: llmResult.model,
          ...parsed,
        };
      }
    } catch (err) {
      console.warn('Failed to parse Gemini JSON learning path, using RAG synthesizer:', err.message);
    }
  }

  return buildFallbackLearningPath({
    analytics,
    retrievedChunks,
    domainVideosMap,
    focusDomain,
    goal,
  });
}

export async function generateStudyGuide({ topicName, domain, conceptQuery, analytics, retrievedChunks, level = 'intermediate' }) {
  const contextText = retrievedChunks
    .slice(0, 6)
    .map((c, i) => `[${i + 1}] (${c.sourceLabel})\n${c.text.slice(0, 900)}`)
    .join('\n\n');

  const prompt = `Create an industrial cutting-edge technical study guide grounded in the retrieved RAG sources below.

Topic: ${topicName || conceptQuery}
Domain: ${domain || 'Software Engineering'}
Learner Level: ${level}
Learner Overall Accuracy: ${analytics?.accuracy ?? 0}%
Weak Topics: ${(analytics?.weakTopics || []).map((w) => w.name).join(', ') || 'None detected yet'}

Retrieved RAG Knowledge Chunks:
${contextText}

Structure your guide in clean Markdown with these exact sections:
1. **Core Mental Model** (clear intuition & why it matters in production)
2. **Production Code Pattern** (annotated code block)
3. **Common Pitfalls & Edge Cases** (bulleted)
4. **Quick Self-Check Drill** (2 short challenge prompts + hints)
5. **RAG Sources Cited** (reference the [1], [2]... chunks used)`;

  const llmResult = await callGemini({
    prompt,
    systemInstruction: 'You are an expert Staff Software & AI Engineer mentor. Be concise, practical, code-first, and cite RAG sources [1], [2], etc.',
    jsonMode: false,
  });

  if (llmResult.ok) {
    return {
      generatorMode: 'gemini-rag-llm',
      model: llmResult.model,
      markdown: llmResult.text,
      citations: retrievedChunks.slice(0, 6).map((c, i) => ({
        index: i + 1,
        label: c.sourceLabel,
        difficulty: c.difficulty,
        score: c.score,
      })),
    };
  }

  // Deterministic RAG Text Generation fallback
  const top = retrievedChunks.slice(0, 4);
  const synthesized = [
    `### Core Mental Model — ${topicName || conceptQuery || domain}`,
    top.map((c, i) => `- **${c.conceptName}** [${i + 1}]: ${c.excerpt}`).join('\n\n'),
    `### Production Focus & Common Pitfalls`,
    `- Focus on mastering edge cases in **${topicName || domain}** at the **${level}** tier.`,
    `- Validate time/space complexity and defensive error handling before moving to timed mock interviews.`,
    `### Quick Self-Check Drill`,
    `1. Explain **${top[0]?.conceptName || topicName}** to a peer without looking at notes and write a minimal working snippet.`,
    `2. Take a 5-question ${level} quiz on **${topicName || domain}** and target >=85% accuracy under 30s/question.`,
    `### RAG Sources Cited`,
    top.map((c, i) => `- [${i + 1}] ${c.sourceLabel} (relevance ${c.score})`).join('\n'),
  ].join('\n\n');

  return {
    generatorMode: 'rag-synthesizer-fallback',
    model: 'hybrid-rag-synthesizer',
    markdown: synthesized,
    citations: top.map((c, i) => ({
      index: i + 1,
      label: c.sourceLabel,
      difficulty: c.difficulty,
      score: c.score,
    })),
  };
}

export async function answerRagTutorQuestion({ question, analytics, retrievedChunks, domain }) {
  const contextText = retrievedChunks
    .slice(0, 5)
    .map((c, i) => `[${i + 1}] ${c.sourceLabel}:\n${c.text.slice(0, 800)}`)
    .join('\n\n');

  const prompt = `Learner Question: "${question}"
Preferred Domain: ${domain || 'Auto'}
Learner Accuracy: ${analytics?.accuracy ?? 0}% | Mastery: ${analytics?.mastery ?? 0}%
Weak Topics: ${(analytics?.weakTopics || []).map((w) => w.name).join(', ') || 'None'}

Retrieved Curriculum Context:
${contextText}

Answer clearly with practical code examples where helpful, cite sources inline as [1], [2], and end with one concrete next practice step.`;

  const llmResult = await callGemini({
    prompt,
    systemInstruction: 'You are an adaptive RAG AI Tutor. Ground your explanation in the retrieved curriculum context and tailor depth to the learner mastery metrics.',
    jsonMode: false,
  });

  if (llmResult.ok) {
    return {
      generatorMode: 'gemini-rag-llm',
      model: llmResult.model,
      answer: llmResult.text,
      citations: retrievedChunks.slice(0, 5).map((c, i) => ({
        index: i + 1,
        label: c.sourceLabel,
        excerpt: c.excerpt.slice(0, 160),
        score: c.score,
      })),
    };
  }

  const top = retrievedChunks.slice(0, 3);
  const answer = top.length > 0
    ? `Based on your curriculum knowledge base (${top.map((c, i) => `[${i + 1}] ${c.conceptName}`).join(', ')}):\n\n${top.map((c, i) => `**[${i + 1}] ${c.sourceLabel}**\n${c.excerpt}`).join('\n\n')}\n\n**Next Step:** Practice a short quiz in **${top[0].topicName}** to reinforce this concept.`
    : `No exact curriculum match found for "${question}". Try specifying a domain (Python, Java, JavaScript, Machine Learning, or SQL).`;

  return {
    generatorMode: 'rag-synthesizer-fallback',
    model: 'hybrid-rag-synthesizer',
    answer,
    citations: top.map((c, i) => ({
      index: i + 1,
      label: c.sourceLabel,
      excerpt: c.excerpt.slice(0, 160),
      score: c.score,
    })),
  };
}
