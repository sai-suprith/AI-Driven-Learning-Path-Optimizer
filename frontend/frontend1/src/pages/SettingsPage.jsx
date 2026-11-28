import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { SettingsIcon } from '../components/Icons';

export default function SettingsPage() {
  const { user, updateLocalUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [profileMsg, setProfileMsg] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passMsg, setPassMsg] = useState('');

  const [ragStatus, setRagStatus] = useState(null);
  const [syncMsg, setSyncMsg] = useState('');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    api
      .get('/rag/status')
      .then((res) => setRagStatus(res.data))
      .catch(() => {});
  }, []);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileMsg('');
    try {
      const res = await api.patch('/auth/update-profile', { userId: user.id, name });
      updateLocalUser(res.data.user);
      setProfileMsg('Profile updated successfully.');
    } catch (err) {
      setProfileMsg(err.response?.data?.error || 'Update failed.');
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPassMsg('');
    try {
      await api.post('/auth/change-password', {
        userId: user.id,
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setPassMsg('Password changed successfully.');
    } catch (err) {
      setPassMsg(err.response?.data?.error || 'Password update failed.');
    }
  };

  const handlePineconeSync = async () => {
    setSyncing(true);
    setSyncMsg('');
    try {
      const res = await api.post('/rag/sync-pinecone');
      setSyncMsg(`Sync result: ${res.data.data.mode} (${res.data.data.synced} vectors upserted)`);
    } catch {
      setSyncMsg('Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="glass-panel rounded-2xl p-6">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <SettingsIcon className="w-6 h-6 text-cyan-400" />
          Profile & AI Infrastructure Telemetry
        </h1>
        <p className="text-sm text-slate-400 mt-1">Manage account credentials and inspect RAG / Vector DB integrations.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <form onSubmit={handleProfileSave} className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">Learner Profile</h2>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Display Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Email</label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-500"
            />
          </div>
          {profileMsg && <div className="text-xs text-cyan-300">{profileMsg}</div>}
          <button type="submit" className="px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-200 text-xs font-semibold">
            Save Profile
          </button>
        </form>

        <form onSubmit={handlePasswordChange} className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-white">Security & Password</h2>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
            />
          </div>
          {passMsg && <div className="text-xs text-cyan-300">{passMsg}</div>}
          <button type="submit" className="px-4 py-2 rounded-xl bg-violet-500/20 border border-violet-500/40 text-violet-200 text-xs font-semibold">
            Update Password
          </button>
        </form>
      </div>

      {/* RAG Stack Telemetry */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Industrial Cutting-Edge AI Stack Status</h2>
            <p className="text-xs text-slate-400">Live diagnostics for Database, Hybrid Vector Index, Gemini LLM, and YouTube API</p>
          </div>
          <button
            onClick={handlePineconeSync}
            disabled={syncing}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-white font-medium"
          >
            {syncing ? 'Syncing...' : 'Sync Vectors to Pinecone'}
          </button>
        </div>

        {syncMsg && <div className="text-xs text-cyan-300">{syncMsg}</div>}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            { label: 'Database Engine', value: ragStatus?.dbMode?.toUpperCase() || 'Loading...' },
            { label: 'Indexed RAG Chunks', value: ragStatus?.indexedChunks ?? '—' },
            { label: 'Gemini LLM Key', value: ragStatus?.geminiConfigured ? 'Configured' : 'Fallback Mode' },
            { label: 'Pinecone Vector Store', value: ragStatus?.pineconeConfigured ? `Configured (${ragStatus.pineconeIndex})` : 'Local Hybrid' },
            { label: 'YouTube Data API v3', value: ragStatus?.youtubeApiConfigured ? 'Live API Key' : 'Curated + Ranked Fallback' },
            { label: 'Retrieval Strategy', value: 'Hybrid Vector + BM25 + RRF' },
          ].map((item) => (
            <div key={item.label} className="p-3.5 rounded-xl glass-card">
              <div className="text-slate-400">{item.label}</div>
              <div className="text-sm font-semibold text-white mt-1 font-mono">{item.value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
