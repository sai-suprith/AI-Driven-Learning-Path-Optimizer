import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import {
  BellIcon,
  BookIcon,
  BrainIcon,
  ChartIcon,
  LogOutIcon,
  SettingsIcon,
  SparklesIcon,
  TargetIcon,
  TrophyIcon,
} from './Icons';

const NAV_ITEMS = [
  { to: '/', label: 'Analytics Hub', icon: ChartIcon, end: true },
  { to: '/optimizer', label: 'AI RAG Optimizer', icon: SparklesIcon },
  { to: '/learn', label: 'Curriculum Lab', icon: BookIcon },
  { to: '/quizzes', label: 'Adaptive Quizzes', icon: TargetIcon },
  { to: '/interview', label: 'Mock Interview', icon: TrophyIcon },
  { to: '/settings', label: 'Profile & Stack', icon: SettingsIcon },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [ragStatus, setRagStatus] = useState(null);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const loadHeaderMeta = async () => {
      try {
        const [notifRes, statusRes] = await Promise.all([
          api.get(`/notifications/${user.id}`),
          api.get('/rag/status'),
        ]);
        if (!active) return;
        setNotifications(notifRes.data.data || []);
        setRagStatus(statusRes.data);
      } catch {
        // non-blocking
      }
    };
    loadHeaderMeta();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleMarkRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n._id === id || n.id === id ? { ...n, read: true } : n)));
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-[#070b14] text-slate-100 telemetry-grid">
      {/* Sidebar */}
      <aside className="hidden lg:flex lg:w-68 flex-col border-r border-slate-800/80 bg-[#090f1d]/90 backdrop-blur-xl sticky top-0 h-screen">
        <div className="p-5 border-b border-slate-800/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500 to-violet-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <BrainIcon className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-semibold tracking-tight text-white">LearnPath AI</div>
            <div className="text-[11px] text-cyan-400 font-medium tracking-wide uppercase">RAG + Telemetry</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-cyan-500/20 to-violet-500/15 text-cyan-300 border border-cyan-500/30 shadow-sm'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* RAG Telemetry Pill */}
        <div className="p-4 m-3 rounded-xl glass-card space-y-2 text-xs">
          <div className="flex items-center justify-between text-slate-300 font-medium">
            <span>RAG Engine Status</span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Active
            </span>
          </div>
          <div className="text-slate-400 flex justify-between">
            <span>Knowledge Chunks</span>
            <span className="text-slate-200 font-mono">{ragStatus?.indexedChunks ?? '—'}</span>
          </div>
          <div className="text-slate-400 flex justify-between">
            <span>Storage</span>
            <span className="text-cyan-300 font-mono uppercase">{ragStatus?.dbMode ?? 'auto'}</span>
          </div>
        </div>

        <div className="p-4 border-t border-slate-800/80 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-medium text-white truncate">{user?.name}</div>
            <div className="text-xs text-slate-400 truncate">{user?.email}</div>
          </div>
          <button
            onClick={handleLogout}
            title="Sign out"
            className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
          >
            <LogOutIcon className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-slate-800/80 bg-[#070b14]/85 backdrop-blur-xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-violet-600 flex items-center justify-center">
              <BrainIcon className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-white">LearnPath AI</span>
          </div>

          {/* Mobile Quick Nav */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
            <span className="px-2.5 py-1 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
              Hybrid Vector + BM25 RAG
            </span>
            <span className="px-2.5 py-1 rounded-full bg-violet-500/10 text-violet-300 border border-violet-500/20">
              Gemini LLM + YouTube Discovery
            </span>
          </div>

          <div className="flex items-center gap-3 ml-auto relative">
            <button
              onClick={() => setDrawerOpen((v) => !v)}
              className="relative p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-cyan-500/40 text-slate-300 hover:text-white transition"
            >
              <BellIcon className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-cyan-500 text-[#070b14] text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              onClick={() => navigate('/optimizer')}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-xs font-semibold shadow-md shadow-cyan-500/20 hover:opacity-95 transition"
            >
              <SparklesIcon className="w-3.5 h-3.5" />
              Optimize Path
            </button>

            {drawerOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 rounded-2xl glass-panel shadow-2xl p-4 z-50">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-white">Telemetry Alerts</span>
                  <button
                    onClick={() => setDrawerOpen(false)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Close
                  </button>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="text-xs text-slate-400 py-4 text-center">No notifications yet.</div>
                  ) : (
                    notifications.map((n) => {
                      const nid = n._id || n.id;
                      return (
                        <div
                          key={nid}
                          onClick={() => !n.read && handleMarkRead(nid)}
                          className={`p-3 rounded-xl border text-xs cursor-pointer transition ${
                            n.read
                              ? 'bg-slate-900/40 border-slate-800/80 text-slate-400'
                              : 'bg-cyan-500/10 border-cyan-500/30 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="uppercase tracking-wider text-[10px] font-semibold text-cyan-400">
                              {n.type}
                            </span>
                            {!n.read && <span className="w-2 h-2 rounded-full bg-cyan-400" />}
                          </div>
                          <p className="leading-relaxed">{n.message}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Mobile Bottom/Top Strip Nav */}
        <div className="lg:hidden flex overflow-x-auto gap-1.5 px-4 py-2 border-b border-slate-800/80 bg-[#090f1d]">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  isActive ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30' : 'text-slate-400'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
