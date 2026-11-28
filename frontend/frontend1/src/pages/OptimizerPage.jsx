import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { BrainIcon, SendIcon, SparklesIcon, YoutubeIcon } from '../components/Icons';

const DOMAINS = ['auto', 'Python', 'Java', 'JavaScript', 'Machine Learning', 'SQL'];

export default function OptimizerPage() {
  const { user } = useAuth();
  const location = useLocation();
  const prefill = location.state || {};

  const [focusDomain, setFocusDomain] = useState(prefill.domain || 'auto');
  const [goal, setGoal] = useState('Master technical interviews & production engineering');
  const [learningPath, setLearningPath] = useState(null);
  const [generatingPath, setGeneratingPath] = useState(false);

  // Study guide generator state
  const [guideTopic, setGuideTopic] = useState(prefill.topicName || 'ML Foundations');
  const [guideDomain, setGuideDomain] = useState(prefill.domain || 'Machine Learning');
  const [guideLevel, setGuideLevel] = useState('intermediate');
  const [studyGuide, setStudyGuide] = useState(null);
  const [generatingGuide, setGeneratingGuide] = useState(false);
  const [activeVideo, setActiveVideo] = useState(null);

  // Interactive RAG Tutor Chat
  const [tutorQuestion, setTutorQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [askingTutor, setAskingTutor] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    api
      .get(`/rag/learning-path/${user.id}`)
      .then((res) => {
        if (res.data.data) setLearningPath(res.data.data);
      })
      .catch(() => {});
  }, [user?.id]);

  const handleGeneratePath = async () => {
    setGeneratingPath(true);
    try {
      const res = await api.post('/rag/learning-path', {
        userId: user.id,
        focusDomain,
        goal,
      });
      setLearningPath(res.data.data);
    } catch (err) {
      console.error('Failed to generate RAG learning path:', err);
    } finally {
      setGeneratingPath(false);
    }
  };

  const handleGenerateStudyGuide = async (overrideTopic, overrideDomain, overrideDiff) => {
    const tName = overrideTopic || guideTopic;
    const dName = overrideDomain || guideDomain;
    const lvl = overrideDiff === 'easy' ? 'beginner' : overrideDiff === 'hard' ? 'advanced' : guideLevel;
    setGuideTopic(tName);
    setGuideDomain(dName);
    setGeneratingGuide(true);
    try {
      const res = await api.post('/rag/study-guide', {
        userId: user.id,
        domain: dName,
        topicName: tName,
        level: lvl,
      });
      setStudyGuide(res.data.data);
    } catch (err) {
      console.error('Failed to generate study guide:', err);
    } finally {
      setGeneratingGuide(false);
    }
  };

  const handleAskTutor = async (e) => {
    e.preventDefault();
    if (!tutorQuestion.trim()) return;
    const q = tutorQuestion.trim();
    setTutorQuestion('');
    setChatHistory((prev) => [...prev, { role: 'user', text: q }]);
    setAskingTutor(true);
    try {
      const res = await api.post('/rag/ask', {
        userId: user.id,
        question: q,
        domain: focusDomain !== 'auto' ? focusDomain : null,
      });
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.data.data.answer,
          citations: res.data.data.citations,
          model: res.data.data.model,
        },
      ]);
    } catch {
      setChatHistory((prev) => [
        ...prev,
        { role: 'assistant', text: 'Failed to reach RAG Tutor endpoint. Please try again.' },
      ]);
    } finally {
      setAskingTutor(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Configuration Header */}
      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-400 uppercase tracking-wider mb-1">
              <SparklesIcon className="w-4 h-4" />
              Cutting-Edge Hybrid RAG + LLM Studio
            </div>
            <h1 className="text-2xl font-bold text-white">AI Learning Path Optimizer</h1>
            <p className="text-sm text-slate-400">
              Combines your real-time quiz & interview telemetry with Hybrid Vector + BM25 retrieval, Gemini LLM
              synthesis, and YouTube tutorials.
            </p>
          </div>
          {learningPath && (
            <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl glass-card shrink-0">
              <div>
                <div className="text-[11px] text-slate-400">AI Readiness</div>
                <div className="text-xl font-bold text-emerald-400">{learningPath.readinessScore ?? 0}%</div>
              </div>
              <div className="h-8 w-px bg-slate-800" />
              <div>
                <div className="text-[11px] text-slate-400">Est. Study</div>
                <div className="text-xl font-bold text-cyan-300">{learningPath.estimatedTotalHours ?? 0}h</div>
              </div>
            </div>
          )}
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Target Domain</label>
            <select
              value={focusDomain}
              onChange={(e) => setFocusDomain(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
            >
              {DOMAINS.map((d) => (
                <option key={d} value={d}>
                  {d === 'auto' ? 'Auto-Select Weakest Domain (Recommended)' : d}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Career / Engineering Goal</label>
              <input
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <button
              onClick={handleGeneratePath}
              disabled={generatingPath}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-sm font-semibold shadow-lg shadow-cyan-500/20 hover:opacity-95 transition disabled:opacity-50 whitespace-nowrap"
            >
              {generatingPath ? 'Running RAG Pipeline...' : 'Optimize My Path'}
            </button>
          </div>
        </div>

        {/* Pipeline Telemetry Strip */}
        {learningPath?.ragTelemetry && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80 text-[11px]">
            <span className="px-2.5 py-1 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono">
              Retrieval: {learningPath.ragTelemetry.retrievalMode}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-violet-500/10 text-violet-300 border border-violet-500/20 font-mono">
              Generator: {learningPath.model}
            </span>
            <span className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-300 font-mono">
              {learningPath.ragTelemetry.retrievedCount} / {learningPath.ragTelemetry.totalIndexedChunks} chunks retrieved
            </span>
          </div>
        )}
      </div>

      {/* Embedded Video Modal */}
      {activeVideo && (
        <div className="glass-panel rounded-2xl p-4 space-y-3 border border-cyan-500/40">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-white">{activeVideo.title}</div>
            <button
              onClick={() => setActiveVideo(null)}
              className="text-xs px-3 py-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
            >
              Close Player
            </button>
          </div>
          <div className="aspect-video rounded-xl overflow-hidden bg-black">
            <iframe
              src={activeVideo.embedUrl}
              title={activeVideo.title}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}

      {/* Generated Learning Path Phases */}
      {learningPath && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl p-5">
            <h2 className="text-base font-semibold text-white mb-1">Strategic Roadmap Rationale</h2>
            <p className="text-sm text-slate-300">{learningPath.summary}</p>
            <p className="text-xs text-cyan-300 mt-2">{learningPath.strategyRationale}</p>
          </div>

          <div className="grid gap-4">
            {(learningPath.phases || []).map((phase) => (
              <div key={phase.phaseNumber} className="glass-panel rounded-2xl p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-bold flex items-center justify-center shrink-0">
                      {phase.phaseNumber}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-white">{phase.phaseTitle}</h3>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold ${
                            phase.priority === 'critical'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : phase.priority === 'high'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                          }`}
                        >
                          {phase.priority} priority
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] uppercase">
                          {phase.domain} • {phase.difficulty}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{phase.whyRecommended}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right text-xs">
                      <div className="text-slate-400">Mastery Target</div>
                      <div className="font-semibold text-white">
                        {phase.currentMastery}% → <span className="text-emerald-400">{phase.targetMastery}%</span>
                      </div>
                    </div>
                    <button
                      onClick={() => handleGenerateStudyGuide(phase.topicName, phase.domain, phase.difficulty)}
                      className="px-3 py-2 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/30 text-violet-200 text-xs font-medium transition"
                    >
                      Generate Deep Text Guide
                    </button>
                  </div>
                </div>

                {phase.studyGuideSummary && (
                  <pre className="whitespace-pre-wrap text-xs text-slate-300 bg-slate-950/60 border border-slate-800/80 rounded-xl p-3.5 leading-relaxed font-sans">
                    {phase.studyGuideSummary}
                  </pre>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {(phase.keyConcepts || []).map((kc) => (
                    <span key={kc} className="px-2.5 py-1 rounded-lg bg-slate-800/80 text-slate-200 text-[11px]">
                      {kc}
                    </span>
                  ))}
                </div>

                {/* YouTube Recommendations for this Phase */}
                {(phase.videos || []).length > 0 && (
                  <div className="grid sm:grid-cols-2 gap-3 pt-2">
                    {phase.videos.map((vid) => (
                      <div
                        key={vid.videoId}
                        className="p-3 rounded-xl glass-card flex items-center gap-3 hover:border-cyan-500/40 transition"
                      >
                        <img
                          src={vid.thumbnail}
                          alt={vid.title}
                          className="w-24 h-14 rounded-lg object-cover shrink-0 bg-slate-900"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-white line-clamp-2">{vid.title}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{vid.channel}</div>
                          <div className="flex gap-2 mt-1.5">
                            <button
                              onClick={() => setActiveVideo(vid)}
                              className="text-[11px] text-cyan-400 hover:underline font-medium"
                            >
                              ▶ Watch Embedded
                            </button>
                            <a
                              href={vid.watchUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-slate-400 hover:text-white"
                            >
                              YouTube ↗
                            </a>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(phase.citations || []).length > 0 && (
                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-2">
                    <span>RAG Citations:</span>
                    {phase.citations.map((c, idx) => (
                      <span key={idx} className="text-cyan-400/80 font-mono">
                        [{c}]
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Two-Column Workbench: AI Study Guide Text Generator + Interactive RAG Tutor */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Study Guide Text Generation */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-white">AI Study Guide Generator (Text RAG)</h2>
              <p className="text-xs text-slate-400">On-demand conceptual deep dive + YouTube tutorials</p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-2.5">
            <select
              value={guideDomain}
              onChange={(e) => setGuideDomain(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            >
              {DOMAINS.filter((d) => d !== 'auto').map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={guideTopic}
              onChange={(e) => setGuideTopic(e.target.value)}
              placeholder="Topic or concept (e.g. Asyncio, Joins)"
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
            <select
              value={guideLevel}
              onChange={(e) => setGuideLevel(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
          </div>

          <button
            onClick={() => handleGenerateStudyGuide()}
            disabled={generatingGuide}
            className="w-full py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-xs font-semibold transition"
          >
            {generatingGuide ? 'Synthesizing Grounded Guide...' : 'Generate Text Study Guide & Video Picks'}
          </button>

          {studyGuide && (
            <div className="space-y-3">
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>Model: {studyGuide.model}</span>
                <span>Retrieval: {studyGuide.retrievalMode}</span>
              </div>
              <pre className="whitespace-pre-wrap text-xs text-slate-200 bg-slate-950/70 border border-slate-800 rounded-xl p-4 max-h-96 overflow-y-auto leading-relaxed font-sans">
                {studyGuide.markdown}
              </pre>
              {(studyGuide.videos || []).length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-rose-400">
                    <YoutubeIcon className="w-4 h-4" />
                    Matched Video Resources
                  </div>
                  <div className="space-y-2">
                    {studyGuide.videos.map((v) => (
                      <div key={v.videoId} className="p-2.5 rounded-xl glass-card flex items-center justify-between gap-2 text-xs">
                        <div className="truncate">
                          <span className="text-white font-medium">{v.title}</span>
                          <span className="text-slate-400 ml-2">({v.channel})</span>
                        </div>
                        <button
                          onClick={() => setActiveVideo(v)}
                          className="text-cyan-400 hover:underline shrink-0 font-medium"
                        >
                          Watch
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Interactive RAG AI Tutor */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col h-[520px]">
          <div className="flex items-center gap-2 mb-3">
            <BrainIcon className="w-5 h-5 text-violet-400" />
            <div>
              <h2 className="text-base font-semibold text-white">Interactive RAG AI Tutor</h2>
              <p className="text-xs text-slate-400">Ask anything — grounded in indexed curriculum + your mastery</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 pr-1 mb-3">
            {chatHistory.length === 0 && (
              <div className="text-xs text-slate-400 p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2">
                <p className="font-medium text-slate-300">Try asking:</p>
                <button
                  onClick={() => setTutorQuestion('Explain Python decorators and generators with examples')}
                  className="block text-left text-cyan-400 hover:underline"
                >
                  • Explain Python decorators and generators with examples
                </button>
                <button
                  onClick={() => setTutorQuestion('How do SQL Window Functions differ from GROUP BY?')}
                  className="block text-left text-cyan-400 hover:underline"
                >
                  • How do SQL Window Functions differ from GROUP BY?
                </button>
                <button
                  onClick={() => setTutorQuestion('Explain Bias-Variance tradeoff and Random Forest in ML')}
                  className="block text-left text-cyan-400 hover:underline"
                >
                  • Explain Bias-Variance tradeoff and Random Forest in ML
                </button>
              </div>
            )}

            {chatHistory.map((msg, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-xl text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-cyan-500/15 border border-cyan-500/30 text-white ml-8'
                    : 'bg-slate-900/80 border border-slate-800 text-slate-200 mr-4'
                }`}
              >
                <pre className="whitespace-pre-wrap font-sans">{msg.text}</pre>
                {msg.citations?.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap gap-1.5">
                    {msg.citations.map((c) => (
                      <span key={c.index} className="px-2 py-0.5 rounded bg-slate-800 text-[10px] text-cyan-300 font-mono">
                        [{c.index}] {c.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {askingTutor && <div className="text-xs text-cyan-400 animate-pulse">Retrieving chunks & thinking...</div>}
          </div>

          <form onSubmit={handleAskTutor} className="flex gap-2">
            <input
              type="text"
              value={tutorQuestion}
              onChange={(e) => setTutorQuestion(e.target.value)}
              placeholder="Ask a technical question..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={askingTutor}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <SendIcon className="w-3.5 h-3.5" />
              Ask
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
