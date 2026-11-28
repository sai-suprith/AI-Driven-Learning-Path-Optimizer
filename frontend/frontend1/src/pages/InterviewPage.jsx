import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { SparklesIcon, TrophyIcon } from '../components/Icons';

export default function InterviewPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [domains, setDomains] = useState([]);
  const [selectedDomainId, setSelectedDomainId] = useState('');
  const [session, setSession] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [rating, setRating] = useState(5);
  const [comments, setComments] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/domains').then((res) => {
      const list = res.data.data || [];
      setDomains(list);
      if (list.length > 0) setSelectedDomainId(String(list[0].id));
    });
    if (user?.id) {
      api
        .get(`/interviews/history/${user.id}`)
        .then((res) => setHistory(res.data.data || []))
        .catch(() => {});
    }
  }, [user?.id]);

  const handleStart = async () => {
    if (!selectedDomainId) return;
    setLoading(true);
    setResult(null);
    setAnswers({});
    setCurrentIndex(0);
    setFeedbackSent(false);
    try {
      const res = await api.post('/interviews/start', {
        domainId: Number(selectedDomainId),
        userId: user.id,
      });
      setSession(res.data);
    } catch (err) {
      console.error('Could not start interview:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!session) return;
    setLoading(true);
    try {
      const formatted = session.questions.map((q) => ({
        questionId: q.id,
        answer: answers[q.id] || '',
        timeTaken: 40,
      }));
      const res = await api.post('/interviews/submit', {
        interviewId: session.interviewId,
        userId: user.id,
        answers: formatted,
      });
      setResult(res.data);
      const histRes = await api.get(`/interviews/history/${user.id}`);
      setHistory(histRes.data.data || []);
    } catch (err) {
      console.error('Interview submit error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleFeedback = async (e) => {
    e.preventDefault();
    if (!session?.interviewId) return;
    try {
      await api.post('/interviews/feedback', {
        interviewId: session.interviewId,
        userId: user.id,
        rating,
        comments,
      });
      setFeedbackSent(true);
    } catch (err) {
      console.error('Feedback error:', err);
    }
  };

  const questions = session?.questions || [];
  const activeQ = questions[currentIndex];
  const activeOpts = activeQ
    ? Array.isArray(activeQ.options)
      ? activeQ.options
      : Object.values(activeQ.options || {})
    : [];

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <TrophyIcon className="w-6 h-6 text-violet-400" />
            AI Mock Technical Interview
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            20-question balanced assessment (Easy, Medium, Hard) that feeds directly into your RAG Learning Path.
          </p>
        </div>

        {!session && (
          <div className="flex flex-wrap gap-3 items-center">
            <select
              value={selectedDomainId}
              onChange={(e) => setSelectedDomainId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
            >
              {domains.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <button
              onClick={handleStart}
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-sm font-semibold"
            >
              {loading ? 'Preparing...' : 'Start Assessment'}
            </button>
          </div>
        )}
      </div>

      {/* Active Interview Session */}
      {session && !result && activeQ && (
        <div className="glass-panel rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-300 font-medium">
              Question {currentIndex + 1} / {questions.length} • {activeQ.topic_name}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 uppercase text-[10px] font-bold">
              {activeQ.difficulty}
            </span>
          </div>

          {/* Question Pill Navigator */}
          <div className="flex flex-wrap gap-1.5">
            {questions.map((q, idx) => (
              <button
                key={q.id}
                onClick={() => setCurrentIndex(idx)}
                className={`w-7 h-7 rounded-lg text-[11px] font-semibold transition ${
                  idx === currentIndex
                    ? 'bg-cyan-500 text-[#070b14]'
                    : answers[q.id]
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-slate-900 text-slate-400 border border-slate-800'
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>

          <h2 className="text-lg font-semibold text-white">{activeQ.question}</h2>

          {activeQ.code && (
            <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-cyan-200 overflow-x-auto">
              {activeQ.code}
            </pre>
          )}

          <div className="grid gap-2.5">
            {activeOpts.map((opt, idx) => (
              <button
                key={idx}
                onClick={() => setAnswers((prev) => ({ ...prev, [activeQ.id]: opt }))}
                className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition ${
                  answers[activeQ.id] === opt
                    ? 'bg-cyan-500/15 border-cyan-500/50 text-white'
                    : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-200 disabled:opacity-40"
            >
              ← Previous
            </button>
            <div className="flex gap-2">
              {currentIndex + 1 < questions.length ? (
                <button
                  onClick={() => setCurrentIndex((i) => i + 1)}
                  className="px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-200 text-xs font-semibold"
                >
                  Next Question →
                </button>
              ) : (
                <button
                  onClick={handleSubmit}
                  disabled={loading}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 text-xs font-bold"
                >
                  {loading ? 'Scoring...' : 'Submit Mock Interview'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Results View */}
      {result && (
        <div className="space-y-4">
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs text-cyan-400 font-semibold uppercase">Diagnostic Report</div>
                <h2 className="text-2xl font-bold text-white">
                  Score: {result.score} / {result.maxScore} ({result.percentage}%)
                </h2>
                <p className="text-sm text-slate-300 mt-1">{result.analysis?.message}</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => navigate('/optimizer')}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <SparklesIcon className="w-4 h-4" />
                  Fix Weaknesses with RAG
                </button>
                <button
                  onClick={() => {
                    setSession(null);
                    setResult(null);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold"
                >
                  New Interview
                </button>
              </div>
            </div>

            {(result.analysis?.weakTopics || []).length > 0 && (
              <div className="flex flex-wrap gap-2">
                <span className="text-xs text-slate-400">Flagged Weak Topics:</span>
                {result.analysis.weakTopics.map((wt) => (
                  <span key={wt} className="px-2.5 py-0.5 rounded-md bg-amber-500/15 text-amber-300 text-xs border border-amber-500/30">
                    {wt}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Feedback Card */}
          <form onSubmit={handleFeedback} className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">Rate Assessment Quality</h3>
            {feedbackSent ? (
              <div className="text-xs text-emerald-400">Thanks! Your feedback was recorded.</div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} Stars
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Optional comments on question clarity..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-white font-medium">
                  Save Feedback
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* Past History */}
      {history.length > 0 && (
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-white">Recent Mock Interview History</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {history.map((h) => {
              const pct = h.max_score ? Math.round(((h.total_score || 0) / h.max_score) * 100) : 0;
              return (
                <div key={h.id} className="p-3.5 rounded-xl glass-card text-xs space-y-1">
                  <div className="flex justify-between font-semibold text-white">
                    <span>{h.domain_name}</span>
                    <span className="text-cyan-300">
                      {h.total_score ?? 0}/{h.max_score} ({pct}%)
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">{String(h.created_at).slice(0, 10)}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
