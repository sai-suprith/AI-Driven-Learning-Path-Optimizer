import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { SparklesIcon, TargetIcon, TrophyIcon, YoutubeIcon } from '../components/Icons';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, ArcElement, Tooltip, Legend, Filler);

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState(null);
  const [recs, setRecs] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const fetchData = async () => {
      setLoading(true);
      try {
        const [mRes, rRes] = await Promise.all([
          api.get(`/recommendations/metrics/${user.id}`),
          api.get(`/recommendations/user/${user.id}`),
        ]);
        if (!active) return;
        setMetrics(mRes.data.data);
        setRecs(rRes.data.data);
      } catch (err) {
        console.error('Failed to load dashboard telemetry:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchData();
    return () => {
      active = false;
    };
  }, [user?.id]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 rounded-2xl bg-slate-900/70" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-900/70" />
          ))}
        </div>
      </div>
    );
  }

  const domainMetrics = metrics?.domainMetrics || [];
  const diffStats = metrics?.difficultyStats || { easy: { total: 0, solved: 0 }, medium: { total: 0, solved: 0 }, hard: { total: 0, solved: 0 } };
  const activity = metrics?.activity || [];

  const barData = {
    labels: domainMetrics.map((d) => d.name),
    datasets: [
      {
        label: 'Accuracy %',
        data: domainMetrics.map((d) => d.accuracy || 0),
        backgroundColor: 'rgba(6, 182, 212, 0.7)',
        borderColor: 'rgba(34, 211, 238, 1)',
        borderWidth: 1,
        borderRadius: 8,
      },
      {
        label: 'Domain Completion %',
        data: domainMetrics.map((d) => d.percentage || 0),
        backgroundColor: 'rgba(139, 92, 246, 0.65)',
        borderColor: 'rgba(167, 139, 250, 1)',
        borderWidth: 1,
        borderRadius: 8,
      },
    ],
  };

  const doughnutData = {
    labels: ['Easy Solved', 'Medium Solved', 'Hard Solved'],
    datasets: [
      {
        data: [
          diffStats.easy?.solved || 0,
          diffStats.medium?.solved || 0,
          diffStats.hard?.solved || 0,
        ],
        backgroundColor: ['#10b981', '#06b6d4', '#8b5cf6'],
        borderColor: '#0b1120',
        borderWidth: 3,
      },
    ],
  };

  const lineData = {
    labels: activity.length > 0 ? activity.map((a) => String(a.date).slice(0, 10)) : ['Today'],
    datasets: [
      {
        label: 'Questions Attempted',
        data: activity.length > 0 ? activity.map((a) => Number(a.count)) : [0],
        borderColor: '#22d3ee',
        backgroundColor: 'rgba(34, 211, 238, 0.14)',
        tension: 0.35,
        fill: true,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: '#94a3b8', font: { size: 11 } } },
    },
    scales: {
      x: { ticks: { color: '#64748b', font: { size: 11 } }, grid: { color: 'rgba(148,163,184,0.06)' } },
      y: { ticks: { color: '#64748b', font: { size: 11 } }, grid: { color: 'rgba(148,163,184,0.08)' }, beginAtZero: true },
    },
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="glass-panel rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-cyan-400">
            <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/30">
              {metrics?.level || 'Beginner'} Tier
            </span>
            <span>Performance Telemetry</span>
          </div>
          <h1 className="text-2xl font-bold text-white">Welcome back, {user?.name}</h1>
          <p className="text-sm text-slate-300 max-w-2xl">{recs?.insight}</p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => navigate('/optimizer')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-sm font-semibold shadow-lg shadow-cyan-500/20 hover:opacity-95 transition"
          >
            <SparklesIcon className="w-4 h-4" />
            Generate RAG Path
          </button>
          <button
            onClick={() => navigate('/quizzes')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium transition"
          >
            <TargetIcon className="w-4 h-4" />
            Practice Quiz
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Overall Mastery', value: `${metrics?.mastery ?? 0}%`, sub: 'Weighted accuracy + speed', accent: 'text-cyan-400' },
          { label: 'Quiz Accuracy', value: `${metrics?.accuracy ?? 0}%`, sub: `${metrics?.totalCorrect ?? 0} / ${metrics?.totalQuizzes ?? 0} solved`, accent: 'text-emerald-400' },
          { label: 'Avg Response Speed', value: `${metrics?.avgTimeSeconds ?? 0}s`, sub: `Speed index ${metrics?.avgSpeed ?? 0}/100`, accent: 'text-violet-400' },
          { label: 'Weak Topics Flagged', value: `${metrics?.weakTopics?.length ?? 0}`, sub: 'Targeted by RAG Optimizer', accent: 'text-amber-400' },
        ].map((kpi) => (
          <div key={kpi.label} className="glass-panel rounded-2xl p-5">
            <div className="text-xs text-slate-400 font-medium">{kpi.label}</div>
            <div className={`text-3xl font-bold mt-1.5 ${kpi.accent}`}>{kpi.value}</div>
            <div className="text-[11px] text-slate-500 mt-1">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">Domain Accuracy & Progress</h2>
              <p className="text-xs text-slate-400">Cross-domain proficiency across all 5 core tracks</p>
            </div>
          </div>
          <div className="h-64">
            <Bar data={barData} options={chartOptions} />
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 flex flex-col">
          <h2 className="text-base font-semibold text-white">Difficulty Mastery Mix</h2>
          <p className="text-xs text-slate-400 mb-4">Correct answers by complexity tier</p>
          <div className="h-52 flex-1 flex items-center justify-center">
            <Doughnut
              data={doughnutData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', font: { size: 11 } } } },
              }}
            />
          </div>
        </div>
      </div>

      {/* Activity & Weak Topics */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel rounded-2xl p-5">
          <h2 className="text-base font-semibold text-white mb-1">Learning Velocity Timeline</h2>
          <p className="text-xs text-slate-400 mb-4">Daily assessment volume over the last 12 months</p>
          <div className="h-56">
            <Line data={lineData} options={chartOptions} />
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Priority Remediation</h2>
            <span className="text-[11px] text-amber-400 font-medium">RAG Targets</span>
          </div>
          {(metrics?.weakTopics || []).length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              No weak topics flagged yet. Take a quiz or mock interview to calibrate your profile!
            </div>
          ) : (
            <div className="space-y-2.5">
              {metrics.weakTopics.map((wt) => (
                <div key={wt.topic_id} className="p-3 rounded-xl glass-card flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">{wt.name}</div>
                    <div className="text-[11px] text-slate-400">{wt.domain_name} • {wt.difficulty}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold text-amber-400">{Math.round(Number(wt.accuracy))}%</div>
                    <div className="text-[10px] text-slate-500">Accuracy</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            onClick={() => navigate('/interview')}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-xs font-medium text-slate-200 flex items-center justify-center gap-2 transition"
          >
            <TrophyIcon className="w-4 h-4 text-violet-400" />
            Launch Mock Technical Interview
          </button>
        </div>
      </div>

      {/* Recommended YouTube Previews */}
      {(recs?.recommendedVideos || []).length > 0 && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <YoutubeIcon className="w-5 h-5 text-rose-500" />
              <h2 className="text-base font-semibold text-white">Recommended Video Tutorials for Your Gaps</h2>
            </div>
            <button onClick={() => navigate('/optimizer')} className="text-xs text-cyan-400 hover:underline">
              Open Full RAG Studio →
            </button>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {recs.recommendedVideos.map((v) => (
              <a
                key={v.videoId}
                href={v.watchUrl}
                target="_blank"
                rel="noreferrer"
                className="group rounded-xl overflow-hidden glass-card hover:border-cyan-500/40 transition block"
              >
                <div className="relative aspect-video bg-slate-900 overflow-hidden">
                  <img src={v.thumbnail} alt={v.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-300" />
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                    {v.duration || v.difficulty}
                  </span>
                </div>
                <div className="p-3.5">
                  <div className="text-xs font-semibold text-white line-clamp-2 group-hover:text-cyan-300 transition">
                    {v.title}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">{v.channel}</div>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
