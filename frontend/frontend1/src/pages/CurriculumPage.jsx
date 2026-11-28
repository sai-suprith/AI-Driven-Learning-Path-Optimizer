import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { BookIcon, CheckIcon, SparklesIcon } from '../components/Icons';

export default function CurriculumPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [domains, setDomains] = useState([]);
  const [selectedDomain, setSelectedDomain] = useState(null);
  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [contentRows, setContentRows] = useState([]);
  const [progressMap, setProgressMap] = useState({});
  const [loadedTopicId, setLoadedTopicId] = useState(null);
  const loadingContent = Boolean(selectedTopic && loadedTopicId !== selectedTopic.id);

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const [domRes, progRes] = await Promise.all([
          api.get('/domains'),
          user?.id ? api.get(`/content/progress/${user.id}`) : Promise.resolve({ data: { data: [] } }),
        ]);
        const list = domRes.data.data || [];
        setDomains(list);
        if (list.length > 0) setSelectedDomain(list[0]);

        const map = {};
        for (const p of progRes.data.data || []) {
          map[p.topic_id] = p;
        }
        setProgressMap(map);
      } catch (err) {
        console.error('Error loading curriculum:', err);
      }
    };
    loadInitial();
  }, [user?.id]);

  useEffect(() => {
    if (!selectedDomain) return;
    api
      .get(`/domains/${selectedDomain.id}/topics`)
      .then((res) => {
        const list = res.data.data || [];
        setTopics(list);
        if (list.length > 0) setSelectedTopic(list[0]);
      })
      .catch(() => {});
  }, [selectedDomain]);

  useEffect(() => {
    if (!selectedTopic) return;
    let active = true;
    api
      .get(`/content/topic/${selectedTopic.id}`)
      .then((res) => {
        if (!active) return;
        setContentRows(res.data.data || []);
        setLoadedTopicId(selectedTopic.id);
      })
      .catch(() => {
        if (!active) return;
        setContentRows([]);
        setLoadedTopicId(selectedTopic.id);
      });
    return () => {
      active = false;
    };
  }, [selectedTopic]);

  const toggleTopicComplete = async (topic) => {
    const current = progressMap[topic.id]?.status === 'completed';
    const nextStatus = current ? 'in_progress' : 'completed';
    const pct = current ? 50 : 100;
    try {
      const res = await api.post('/content/progress', {
        userId: user.id,
        topicId: topic.id,
        status: nextStatus,
        completionPercentage: pct,
      });
      setProgressMap((prev) => ({ ...prev, [topic.id]: res.data.data }));
    } catch (err) {
      console.error('Error updating topic progress:', err);
    }
  };

  const renderContentRow = (row) => {
    if (row.material_type === 'explanation') {
      try {
        const parsed = JSON.parse(row.content);
        if (Array.isArray(parsed.sections)) {
          return (
            <div className="space-y-4">
              {parsed.sections.map((sec, sIdx) => (
                <div key={sIdx} className="glass-card rounded-xl p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
                    <span>{sec.icon || '📘'}</span>
                    <span>{sec.title}</span>
                  </h3>
                  <div className="space-y-3">
                    {(sec.concepts || []).map((c, cIdx) => (
                      <div key={cIdx} className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80">
                        <div className="text-xs font-semibold text-white mb-1.5">{c.name}</div>
                        <pre className="whitespace-pre-wrap text-xs text-slate-300 leading-relaxed font-sans">
                          {c.explanation}
                        </pre>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          );
        }
      } catch {
        // fallback below
      }
    }

    if (row.material_type === 'examples') {
      try {
        const parsed = JSON.parse(row.content);
        if (Array.isArray(parsed.examples)) {
          return (
            <div className="space-y-3">
              {parsed.examples.map((ex, i) => (
                <div key={i} className="p-4 rounded-xl glass-card space-y-2">
                  <div className="text-xs font-semibold text-emerald-300">{ex.title}</div>
                  <pre className="p-3 rounded-lg bg-slate-950 text-xs text-cyan-200 overflow-x-auto">{ex.code}</pre>
                  {ex.output && <div className="text-[11px] text-slate-400 font-mono">Output: {ex.output}</div>}
                </div>
              ))}
            </div>
          );
        }
      } catch {
        // fallback
      }
    }

    return (
      <div className="p-4 rounded-xl glass-card">
        <div className="text-[11px] uppercase tracking-wider text-violet-400 font-semibold mb-2">
          {row.material_type}
        </div>
        <pre className="whitespace-pre-wrap text-xs text-slate-300 font-sans leading-relaxed">{row.content}</pre>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BookIcon className="w-6 h-6 text-cyan-400" />
            Interactive Curriculum Lab
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Structured 3-phase engineering tracks synced with your RAG knowledge base.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {domains.map((d) => (
            <button
              key={d.id}
              onClick={() => setSelectedDomain(d)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                selectedDomain?.id === d.id
                  ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-cyan-500/40'
              }`}
            >
              {d.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-4 gap-6">
        {/* Phase / Topic Sidebar */}
        <div className="space-y-2.5">
          {topics.map((t) => {
            const isCompleted = progressMap[t.id]?.status === 'completed';
            return (
              <button
                key={t.id}
                onClick={() => setSelectedTopic(t)}
                className={`w-full text-left p-4 rounded-2xl border transition ${
                  selectedTopic?.id === t.id
                    ? 'glass-panel border-cyan-500/50'
                    : 'glass-card border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-800 text-cyan-300">
                    {t.difficulty || 'core'}
                  </span>
                  {isCompleted && <CheckIcon className="w-4 h-4 text-emerald-400" />}
                </div>
                <div className="text-sm font-semibold text-white mt-2">{t.name}</div>
                <div className="text-xs text-slate-400 mt-1 line-clamp-2">{t.description}</div>
              </button>
            );
          })}
        </div>

        {/* Content Viewer */}
        <div className="lg:col-span-3 glass-panel rounded-2xl p-6 space-y-5">
          {selectedTopic && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
              <div>
                <h2 className="text-xl font-bold text-white">{selectedTopic.name}</h2>
                <p className="text-xs text-slate-400 mt-0.5">{selectedTopic.description}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => toggleTopicComplete(selectedTopic)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                    progressMap[selectedTopic.id]?.status === 'completed'
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-emerald-500/40'
                  }`}
                >
                  {progressMap[selectedTopic.id]?.status === 'completed' ? '✓ Completed' : 'Mark Completed'}
                </button>
                <button
                  onClick={() =>
                    navigate('/optimizer', {
                      state: { domain: selectedDomain?.name, topicName: selectedTopic.name },
                    })
                  }
                  className="px-3.5 py-2 rounded-xl bg-violet-500/20 border border-violet-500/40 text-violet-200 text-xs font-semibold flex items-center gap-1.5"
                >
                  <SparklesIcon className="w-3.5 h-3.5" />
                  AI Study Guide & Videos
                </button>
              </div>
            </div>
          )}

          {loadingContent ? (
            <div className="text-sm text-slate-400 py-12 text-center">Loading curriculum modules...</div>
          ) : contentRows.length === 0 ? (
            <div className="text-sm text-slate-400 py-12 text-center">No static content found for this topic.</div>
          ) : (
            <div className="space-y-4">
              {contentRows.map((row) => (
                <div key={row.id}>{renderContentRow(row)}</div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
