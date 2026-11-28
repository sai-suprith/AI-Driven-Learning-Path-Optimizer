import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { CheckIcon, TargetIcon } from '../components/Icons';

export default function QuizzesPage() {
  const { user } = useAuth();
  const [domains, setDomains] = useState([]);
  const [selectedDomain, setSelectedDomain] = useState(null);
  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [difficulty, setDifficulty] = useState('all');

  const [quizzes, setQuizzes] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [questionStartTime, setQuestionStartTime] = useState(() => Date.now());
  const [sessionStats, setSessionStats] = useState({ answered: 0, correct: 0 });
  const [loadedKey, setLoadedKey] = useState('');
  const activeFilterKey = selectedTopic ? `${selectedTopic.id}-${difficulty}` : '';
  const loading = Boolean(activeFilterKey && loadedKey !== activeFilterKey);

  useEffect(() => {
    api.get('/domains').then((res) => {
      const list = res.data.data || [];
      setDomains(list);
      if (list.length > 0) setSelectedDomain(list[0]);
    });
  }, []);

  useEffect(() => {
    if (!selectedDomain) return;
    api.get(`/domains/${selectedDomain.id}/topics`).then((res) => {
      const list = res.data.data || [];
      setTopics(list);
      if (list.length > 0) setSelectedTopic(list[0]);
    });
  }, [selectedDomain]);

  useEffect(() => {
    if (!selectedTopic) return;
    let active = true;
    const key = `${selectedTopic.id}-${difficulty}`;
    api
      .get(`/quizzes/topic/${selectedTopic.id}?difficulty=${difficulty}`)
      .then((res) => {
        if (!active) return;
        setQuizzes(res.data.data || []);
        setFeedback(null);
        setSelectedOption('');
        setCurrentIdx(0);
        setQuestionStartTime(Date.now());
        setLoadedKey(key);
      })
      .catch(() => {
        if (!active) return;
        setQuizzes([]);
        setLoadedKey(key);
      });
    return () => {
      active = false;
    };
  }, [selectedTopic, difficulty]);

  const currentQuiz = quizzes[currentIdx];

  const handleSubmitAnswer = async () => {
    if (!currentQuiz || !selectedOption) return;
    const elapsedSec = Math.max(1, Math.round((Date.now() - questionStartTime) / 1000));
    try {
      const res = await api.post('/quizzes/submit', {
        user_id: user.id,
        quiz_id: currentQuiz.id,
        topic_id: selectedTopic.id,
        selected_answer: selectedOption,
        time_taken: elapsedSec,
      });
      setFeedback(res.data);
      setSessionStats((prev) => ({
        answered: prev.answered + 1,
        correct: prev.correct + (res.data.is_correct ? 1 : 0),
      }));
    } catch (err) {
      console.error('Submit quiz failed:', err);
    }
  };

  const handleNext = () => {
    setFeedback(null);
    setSelectedOption('');
    setQuestionStartTime(Date.now());
    setCurrentIdx((prev) => (prev + 1 < quizzes.length ? prev + 1 : 0));
  };

  const optionsList = currentQuiz
    ? Array.isArray(currentQuiz.options)
      ? currentQuiz.options
      : Object.values(currentQuiz.options || {})
    : [];

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <TargetIcon className="w-6 h-6 text-cyan-400" />
            Adaptive Skill Quizzes
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Every attempt updates your topic accuracy, response speed, and mastery telemetry in real time.
          </p>
        </div>

        <div className="flex items-center gap-4 px-4 py-2.5 rounded-xl glass-card text-xs">
          <div>
            <span className="text-slate-400">Session: </span>
            <span className="font-bold text-white">
              {sessionStats.correct}/{sessionStats.answered}
            </span>
          </div>
          {feedback?.metrics && (
            <div className="text-cyan-300 font-semibold">
              Topic Mastery: {Math.round(feedback.metrics.mastery_score)}%
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="glass-panel rounded-2xl p-4 grid sm:grid-cols-3 gap-3">
        <select
          value={selectedDomain?.id || ''}
          onChange={(e) => setSelectedDomain(domains.find((d) => d.id === Number(e.target.value)))}
          className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
        >
          {domains.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          value={selectedTopic?.id || ''}
          onChange={(e) => setSelectedTopic(topics.find((t) => t.id === Number(e.target.value)))}
          className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
        >
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
        >
          <option value="all">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
      </div>

      {/* Question Card */}
      <div className="glass-panel rounded-2xl p-6 space-y-5">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">Loading questions...</div>
        ) : !currentQuiz ? (
          <div className="py-12 text-center text-sm text-slate-400">
            No questions match this topic/difficulty filter. Try selecting "All Difficulties".
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">
                Question {currentIdx + 1} of {quizzes.length}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/30 uppercase font-semibold text-[10px]">
                {currentQuiz.difficulty}
              </span>
            </div>

            <h2 className="text-lg font-semibold text-white leading-snug">{currentQuiz.question}</h2>

            {currentQuiz.code && (
              <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-cyan-200 overflow-x-auto">
                {currentQuiz.code}
              </pre>
            )}

            <div className="grid gap-2.5">
              {optionsList.map((opt, i) => {
                const isSelected = selectedOption === opt;
                const isCorrectOpt = feedback && opt === feedback.correct_answer;
                const isWrongSelected = feedback && isSelected && !feedback.is_correct;
                return (
                  <button
                    key={i}
                    disabled={Boolean(feedback)}
                    onClick={() => setSelectedOption(opt)}
                    className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition flex items-center justify-between ${
                      isCorrectOpt
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
                        : isWrongSelected
                        ? 'bg-rose-500/15 border-rose-500/50 text-rose-200'
                        : isSelected
                        ? 'bg-cyan-500/15 border-cyan-500/50 text-white'
                        : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span>{opt}</span>
                    {isCorrectOpt && <CheckIcon className="w-4 h-4 text-emerald-400 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {feedback && (
              <div
                className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                  feedback.is_correct
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                }`}
              >
                <div className="font-semibold text-sm">
                  {feedback.is_correct ? 'Correct! Mastery telemetry updated.' : `Incorrect — Answer: ${feedback.correct_answer}`}
                </div>
                {feedback.explanation && <p className="text-slate-300 leading-relaxed">{feedback.explanation}</p>}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              {!feedback ? (
                <button
                  onClick={handleSubmitAnswer}
                  disabled={!selectedOption}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-sm font-semibold disabled:opacity-40"
                >
                  Submit Answer
                </button>
              ) : (
                <button
                  onClick={handleNext}
                  className="px-5 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-200 text-sm font-semibold"
                >
                  Next Question →
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
