import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCheck,
  Download,
  ExternalLink,
  KeyRound,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, formatRelativeTime, getInitials } from '../lib/api';
import {
  AIModelPreferences,
  BadgeItem,
  CoursePost,
  NotificationItem,
  ProviderConnection,
} from '../types';
import { ProviderLogo, RecognitionBadgeGraphic } from '../components/SaathiLogo';

// ============================================================================
// NOTIFICATIONS & BADGES PAGE (Stage 9)
// ============================================================================
export const NotificationsPage: React.FC = () => {
  const { resetUnread, decrementUnread } = useApp();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [badges, setBadges] = useState<BadgeItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread' | 'mention' | 'match' | 'badge'>('all');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const res = await apiFetch<{ notifications: NotificationItem[]; badges: BadgeItem[] }>('/api/notifications');
      setNotifications(res.notifications || []);
      setBadges(res.badges || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleMarkAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    resetUnread();
  };

  const handleMarkOne = async (n: NotificationItem) => {
    if (!n.is_read) {
      await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      decrementUnread(1);
    }
  };

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.is_read;
    if (filter === 'mention') return n.type === 'mention' || n.type === 'reply';
    if (filter === 'match') return n.type === 'match';
    if (filter === 'badge') return n.type === 'badge';
    return true;
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">Notifications & Recognition</h1>
          <p className="mt-1 text-[14px] text-[#697386] dark:text-[#94A3B8]">
            Replies, @mentions, related-idea matches, Shared Box invitations, and verified recognition badges.
          </p>
        </div>
        <button
          type="button"
          onClick={handleMarkAllRead}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13px] font-medium hover:border-[#665CE6]/40 whitespace-nowrap"
        >
          <CheckCheck className="w-4 h-4 text-[#665CE6]" />
          <span>Mark all read</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'All' },
              { id: 'unread', label: 'Unread' },
              { id: 'mention', label: 'Replies & Mentions' },
              { id: 'match', label: 'Related Ideas' },
              { id: 'badge', label: 'Recognition' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id as any)}
                className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium ${
                  filter === t.id
                    ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6]'
                    : 'bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[#697386]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] divide-y divide-[#E9ECF1] dark:divide-[#262F42]">
            {loading ? (
              <div className="p-8 text-center text-[13.5px] text-[#969EAB]">Loading notifications…</div>
            ) : filtered.length === 0 ? (
              <div className="p-10 text-center text-[13.5px] text-[#697386]">
                <Bell className="w-6 h-6 text-[#969EAB] mx-auto mb-2" />
                No notifications in this view.
              </div>
            ) : (
              filtered.map((n) => (
                <Link
                  key={n.id}
                  to={n.link_url || '/app'}
                  onClick={() => handleMarkOne(n)}
                  className={`block p-4 hover:bg-[#F8F9FB] dark:hover:bg-[#1E2536] transition-colors ${
                    !n.is_read ? 'bg-[#F1EEFF]/30 dark:bg-[#221D3D]/35' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-[#202536] dark:text-[#F1F5F9]">
                        {n.title}
                      </div>
                      <p className="mt-1 text-[13px] text-[#697386] dark:text-[#94A3B8]">{n.body}</p>
                    </div>
                    <span className="text-[11.5px] font-mono text-[#969EAB] whitespace-nowrap shrink-0 tabular-nums">
                      {formatRelativeTime(n.created_at)}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Earned Recognition Badges */}
        <aside className="lg:col-span-4 bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 space-y-4">
          <div>
            <h2 className="text-[15.5px] font-bold">Your Recognition</h2>
            <p className="mt-1 text-[12.5px] text-[#697386] dark:text-[#94A3B8]">
              Saathi celebrates genuine inquiry and peer generosity — never popularity rankings.
            </p>
          </div>

          {(['curious', 'helpful'] as const).map((type) => {
            const earned = badges.find((b) => b.badge_type === type);
            return (
              <div
                key={type}
                className={`p-4 rounded-xl border ${
                  earned
                    ? 'bg-[#F8F9FB] dark:bg-[#1E2536] border-[#665CE6]/30'
                    : 'border-dashed border-[#E9ECF1] dark:border-[#262F42] opacity-75'
                }`}
              >
                <div className="flex items-center gap-3">
                  <RecognitionBadgeGraphic type={type} size={38} />
                  <div>
                    <div className="text-[14px] font-bold capitalize">{type} Badge</div>
                    <div className="text-[11.5px] text-[#665CE6] dark:text-[#A59DFF]">
                      {earned ? `Earned · ${formatRelativeTime(earned.awarded_at)}` : 'In progress'}
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-[12.5px] text-[#697386] dark:text-[#94A3B8] leading-relaxed">
                  {earned
                    ? earned.reason
                    : type === 'curious'
                      ? 'Explore privately in My Space/My Box and publish a tagged research contribution on Class Canvas.'
                      : 'Share research articles in a classmate’s thread, receive Helpful peer recognition, or contribute resources to a Shared Box.'}
                </p>
              </div>
            );
          })}
        </aside>
      </div>
    </div>
  );
};

// ============================================================================
// STUDENT PROFILE PAGE
// ============================================================================
export const ProfilePage: React.FC = () => {
  const { courses } = useApp();
  const [summary, setSummary] = useState<{ user: any; badges: BadgeItem[]; posts: CoursePost[] } | null>(null);

  useEffect(() => {
    apiFetch<any>('/api/profile/summary')
      .then(setSummary)
      .catch(() => {});
  }, []);

  if (!summary) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-8">
        <div className="h-44 rounded-2xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center text-white text-xl font-bold shrink-0"
            style={{ backgroundColor: summary.user.avatar_color }}
          >
            {getInitials(summary.user.display_name)}
          </div>
          <div>
            <h1 className="text-[22px] font-bold">{summary.user.display_name}</h1>
            <div className="text-[13px] font-mono text-[#697386] dark:text-[#94A3B8]">
              @{summary.user.student_id} · {summary.user.role === 'staff' ? 'Course Staff' : 'Student'}
            </div>
            {summary.user.bio && (
              <p className="mt-1.5 text-[13.5px] text-[#697386] dark:text-[#94A3B8] max-w-xl">{summary.user.bio}</p>
            )}
          </div>
        </div>
        <Link
          to="/app/settings"
          className="px-4 py-2 rounded-xl bg-[#F0F4F9] dark:bg-[#1E2536] text-[13px] font-medium whitespace-nowrap self-start"
        >
          Edit Profile & Settings
        </Link>
      </div>

      {/* Interests & Recognition */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 space-y-3">
          <h2 className="text-[15.5px] font-bold">Research Interests & Courses</h2>
          <div className="text-[13px] text-[#665CE6] dark:text-[#A59DFF]">
            {summary.user.interests?.length
              ? summary.user.interests.map((t: string) => `#${t}`).join(' · ')
              : 'No research interests selected yet.'}
          </div>
          <div className="pt-2 border-t border-[#E9ECF1] dark:border-[#262F42] space-y-1.5">
            {courses.map((c) => (
              <Link
                key={c.id}
                to={`/app/courses/${c.id}`}
                className="block text-[13.5px] hover:text-[#665CE6]"
              >
                <span className="font-mono text-[12px] text-[#969EAB] mr-2">{c.code}</span>
                {c.title}
              </Link>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 space-y-3">
          <h2 className="text-[15.5px] font-bold">Recognition Badges</h2>
          {summary.badges.length > 0 ? (
            <div className="space-y-3">
              {summary.badges.map((b) => (
                <div key={b.id} className="flex items-start gap-3">
                  <RecognitionBadgeGraphic type={b.badge_type} size={36} />
                  <div>
                    <div className="text-[14px] font-semibold">
                      {b.title} · {b.course_title}
                    </div>
                    <p className="text-[12.5px] text-[#697386] dark:text-[#94A3B8]">{b.reason}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-[#697386]">
              Publish a tagged idea or help classmates with articles to earn Curious and Helpful recognition.
            </p>
          )}
        </div>
      </div>

      {/* Visible Class Canvas Contributions */}
      <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5">
        <h2 className="text-[15.5px] font-bold mb-3">Published Course Contributions</h2>
        {summary.posts.length > 0 ? (
          <div className="divide-y divide-[#E9ECF1] dark:divide-[#262F42]">
            {summary.posts.map((p) => (
              <Link
                key={p.id}
                to={`/app/courses/${p.course_id}/posts/${p.id}`}
                className="block py-3 first:pt-0 last:pb-0 hover:text-[#665CE6]"
              >
                <div className="text-[14.5px] font-semibold">{p.title}</div>
                <div className="text-[12px] text-[#697386] mt-0.5">
                  {p.course_title} · {formatRelativeTime(p.created_at)} · {p.helpful_count} helpful
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-[13.5px] text-[#697386]">No public course contributions yet.</p>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// SETTINGS & "YOUR AI. YOUR CHOICE." PROVIDERS PAGE
// ============================================================================
export const SettingsPage: React.FC = () => {
  const { user, theme, toggleTheme, refreshMe, logout, pushToast } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTab = (searchParams.get('tab') as any) || 'providers';
  const [tab, setTab] = useState<'providers' | 'account' | 'privacy' | 'appearance'>(initialTab);

  // Providers state
  const [catalog, setCatalog] = useState<Record<string, any>>({});
  const [builtInAvailable, setBuiltInAvailable] = useState(true);
  const [connections, setConnections] = useState<ProviderConnection[]>([]);
  const [prefs, setPrefs] = useState<AIModelPreferences | null>(null);

  // Connect Provider Modal
  const [modalProvider, setModalProvider] = useState<string | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [baseUrlInput, setBaseUrlInput] = useState('');
  const [storageMode, setStorageMode] = useState<'vault' | 'session'>('vault');
  const [selectedModelInput, setSelectedModelInput] = useState('');
  const [testedModels, setTestedModels] = useState<Array<{ id: string; label: string; description?: string }>>([]);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [savingProvider, setSavingProvider] = useState(false);

  // Account Form
  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [interestsText, setInterestsText] = useState((user?.interests || []).join(', '));
  const [trainingOptIn, setTrainingOptIn] = useState(Boolean(user?.training_opt_in));
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadProviders = async () => {
    try {
      const res = await apiFetch<any>('/api/providers');
      setCatalog(res.catalog || {});
      setBuiltInAvailable(Boolean(res.builtInAvailable));
      setConnections(res.connections || []);
      setPrefs(res.preferences || null);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadProviders();
  }, []);

  const openProviderModal = (providerKey: string) => {
    const existing = connections.find((c) => c.provider === providerKey);
    const cat = catalog[providerKey];
    setModalProvider(providerKey);
    setApiKeyInput('');
    setBaseUrlInput(existing?.base_url || (providerKey === 'compatible' ? 'https://api.groq.com/openai/v1' : ''));
    setStorageMode(existing?.storage_mode || 'vault');
    setSelectedModelInput(existing?.selected_model || cat?.defaultModels?.[0]?.id || '');
    setTestedModels(existing?.available_models || cat?.defaultModels || []);
    setTestResult(null);
  };

  const handleTestKey = async () => {
    if (!modalProvider) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await apiFetch<{ ok: boolean; models: any[]; message: string }>('/api/providers/test', {
        method: 'POST',
        body: JSON.stringify({
          provider: modalProvider,
          apiKey: apiKeyInput,
          baseUrl: baseUrlInput,
          model: selectedModelInput,
        }),
      });
      setTestResult({ ok: res.ok, message: res.message });
      if (res.ok && res.models?.length > 0) {
        setTestedModels(res.models);
        if (!res.models.some((m) => m.id === selectedModelInput)) {
          setSelectedModelInput(res.models[0].id);
        }
      }
    } catch (err: any) {
      setTestResult({ ok: false, message: err.message });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalProvider) return;
    setSavingProvider(true);
    try {
      await apiFetch('/api/providers/connect', {
        method: 'POST',
        body: JSON.stringify({
          provider: modalProvider,
          apiKey: apiKeyInput,
          baseUrl: baseUrlInput,
          selectedModel: selectedModelInput,
          storageMode,
          availableModels: testedModels,
        }),
      });
      setModalProvider(null);
      setApiKeyInput('');
      await loadProviders();
      pushToast({ title: 'AI provider connected securely', tone: 'success' });
    } catch (err: any) {
      pushToast({ title: 'Connection failed', description: err.message, tone: 'error' });
    } finally {
      setSavingProvider(false);
    }
  };

  const handleDisconnectProvider = async (providerKey: string) => {
    await apiFetch(`/api/providers/${providerKey}`, { method: 'DELETE' });
    await loadProviders();
    pushToast({ title: 'Provider disconnected & key erased', tone: 'info' });
  };

  const handleUpdatePrefs = async (patch: Partial<AIModelPreferences>) => {
    const res = await apiFetch<{ preferences: AIModelPreferences }>('/api/providers/preferences', {
      method: 'PATCH',
      body: JSON.stringify({
        favouriteProvider: patch.favourite_provider ?? prefs?.favourite_provider,
        favouriteModel: patch.favourite_model ?? prefs?.favourite_model,
        defaultMyspaceProvider: patch.default_myspace_provider ?? prefs?.default_myspace_provider,
        defaultMyspaceModel: patch.default_myspace_model ?? prefs?.default_myspace_model,
        defaultSharedboxProvider: patch.default_sharedbox_provider ?? prefs?.default_sharedbox_provider,
        defaultSharedboxModel: patch.default_sharedbox_model ?? prefs?.default_sharedbox_model,
      }),
    });
    setPrefs(res.preferences);
    pushToast({ title: 'AI model preferences saved', tone: 'success' });
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        displayName,
        bio,
        interests: interestsText
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        trainingOptIn,
      }),
    });
    await refreshMe();
    pushToast({ title: 'Profile settings updated', tone: 'success' });
  };

  const handleExportData = async () => {
    const data = await apiFetch<any>('/api/account/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `saathi-export-${user?.student_id || 'account'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'Data export downloaded', tone: 'success' });
  };

  const handleDeleteAccount = async () => {
    try {
      await apiFetch('/api/account', { method: 'DELETE' });
      await logout();
      navigate('/');
    } catch (err: any) {
      pushToast({ title: 'Cannot delete account', description: err.message, tone: 'error' });
    }
  };

  const allAvailableOptions: Array<{ provider: string; model: string; label: string }> = [
    ...(catalog.builtin_gemini?.defaultModels || []).map((m: any) => ({
      provider: 'builtin_gemini',
      model: m.id,
      label: `${m.label} · Saathi Built-in (Free)`,
    })),
    ...connections
      .filter((c) => c.status === 'connected')
      .map((c) => ({
        provider: c.provider,
        model: c.selected_model,
        label: `${c.selected_model} · ${c.label} (Your Key)`,
      })),
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight">Settings</h1>
        <p className="mt-1 text-[14px] text-[#697386] dark:text-[#94A3B8]">
          Configure AI providers & personal API keys, privacy boundaries, profile details, and workspace theme.
        </p>
      </div>

      {/* Settings Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E9ECF1] dark:border-[#262F42] pb-3">
        {[
          { id: 'providers', label: 'AI Providers & Models' },
          { id: 'account', label: 'Account & Profile' },
          { id: 'privacy', label: 'Privacy & Data' },
          { id: 'appearance', label: 'Appearance' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id as any);
              setSearchParams({ tab: t.id });
            }}
            className={`px-3.5 py-2 rounded-xl text-[13.5px] font-medium transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF]'
                : 'text-[#697386] hover:bg-white dark:hover:bg-[#161B26]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: AI PROVIDERS & MODELS ("Your AI. Your choice.") */}
      {tab === 'providers' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[12px] font-semibold text-[#665CE6] dark:text-[#A59DFF]">
                Your AI. Your choice.
              </div>
              <h2 className="text-[18px] font-bold">Built-in free Gemini + Personal API Key Freedom</h2>
              <p className="text-[13.5px] text-[#697386] dark:text-[#94A3B8] max-w-2xl leading-relaxed">
                Saathi is free to use and includes a built-in free-tier Gemini connection for quick prototype collaboration. For personal privacy, higher quotas, or OpenAI/Claude models, connect your own API key below — keys are encrypted server-side or kept session-only and are never visible to classmates. External AI providers may apply their own billing and limits.
              </p>
            </div>
            <div className="text-[12.5px] font-medium shrink-0 text-right">
              <span className={builtInAvailable ? 'text-[#16A34A] dark:text-[#4ADE80]' : 'text-[#D97706]'}>
                {builtInAvailable ? 'Built-in Gemini active' : 'Add a personal key'}
              </span>
            </div>
          </div>

          {/* Provider Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Built-in Gemini Card */}
            <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#665CE6]/35 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <ProviderLogo provider="builtin_gemini" size={24} />
                    <div>
                      <div className="text-[15px] font-bold">Saathi Built-in Gemini</div>
                      <div className="text-[12px] text-[#16A34A] dark:text-[#4ADE80]">
                        {builtInAvailable ? 'Ready · Free Tier' : 'Server key not set'}
                      </div>
                    </div>
                  </div>
                </div>
                <p className="mt-2.5 text-[13px] text-[#697386] dark:text-[#94A3B8]">
                  Works right away for all students in My Space and Shared Box without configuring an external key.
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#E9ECF1] dark:border-[#262F42] text-[12px] font-mono text-[#697386]">
                Models: gemini-4-hydrogen · gemini-3.1-flash-lite
              </div>
            </div>

            {/* Personal Provider Cards */}
            {(['gemini', 'openai', 'anthropic', 'compatible'] as const).map((key) => {
              const cat = catalog[key];
              const conn = connections.find((c) => c.provider === key);
              return (
                <div
                  key={key}
                  className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <ProviderLogo provider={key} size={24} />
                        <div>
                          <div className="text-[15px] font-bold">{cat?.name || key}</div>
                          <div className="text-[12px] text-[#697386] dark:text-[#94A3B8]">
                            {conn
                              ? conn.status === 'connected'
                                ? `Connected (${conn.storage_mode === 'session' ? 'Session-only' : 'Encrypted Vault'})`
                                : 'Session key expired — reconnect'
                              : 'Not connected'}
                          </div>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2.5 text-[13px] text-[#697386] dark:text-[#94A3B8]">
                      {cat?.description}
                    </p>
                    {conn && (
                      <div className="mt-2 text-[12px] font-mono text-[#665CE6] dark:text-[#A59DFF]">
                        Selected model: {conn.selected_model}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#E9ECF1] dark:border-[#262F42] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openProviderModal(key)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF] text-[12.5px] font-medium hover:opacity-90"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{conn ? 'Manage Key & Model' : 'Connect Personal Key'}</span>
                    </button>
                    {conn && (
                      <button
                        type="button"
                        onClick={() => handleDisconnectProvider(key)}
                        className="text-[12.5px] text-[#DC2626] hover:underline"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Model Defaults & Favourites */}
          {prefs && (
            <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 space-y-4">
              <h3 className="text-[15.5px] font-bold">Default & Favourite Models</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    label: 'Favourite Model',
                    provKey: 'favourite_provider',
                    modKey: 'favourite_model',
                    val: `${prefs.favourite_provider}::${prefs.favourite_model}`,
                  },
                  {
                    label: 'Default My Space Model',
                    provKey: 'default_myspace_provider',
                    modKey: 'default_myspace_model',
                    val: `${prefs.default_myspace_provider}::${prefs.default_myspace_model}`,
                  },
                  {
                    label: 'Default Shared Box Model',
                    provKey: 'default_sharedbox_provider',
                    modKey: 'default_sharedbox_model',
                    val: `${prefs.default_sharedbox_provider}::${prefs.default_sharedbox_model}`,
                  },
                ].map((field) => (
                  <div key={field.label}>
                    <label className="block text-[12px] font-medium text-[#697386] mb-1.5">{field.label}</label>
                    <select
                      value={field.val}
                      onChange={(e) => {
                        const [p, m] = e.target.value.split('::');
                        handleUpdatePrefs({ [field.provKey]: p, [field.modKey]: m } as any);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                    >
                      {allAvailableOptions.map((o) => (
                        <option key={`${o.provider}::${o.model}`} value={`${o.provider}::${o.model}`}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: ACCOUNT & PROFILE */}
      {tab === 'account' && (
        <form
          onSubmit={handleSaveAccount}
          className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 space-y-4 max-w-2xl"
        >
          <div>
            <label className="block text-[12.5px] font-medium text-[#697386] mb-1">Student ID (handle)</label>
            <input
              type="text"
              disabled
              value={`@${user?.student_id || ''}`}
              className="w-full px-3.5 py-2 rounded-xl bg-[#F0F4F9] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px] font-mono opacity-75"
            />
          </div>
          <div>
            <label className="block text-[12.5px] font-medium text-[#697386] mb-1">Display Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
            />
          </div>
          <div>
            <label className="block text-[12.5px] font-medium text-[#697386] mb-1">Research Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
            />
          </div>
          <div>
            <label className="block text-[12.5px] font-medium text-[#697386] mb-1">Interests (comma separated)</label>
            <input
              type="text"
              value={interestsText}
              onChange={(e) => setInterestsText(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4]"
          >
            Save Profile Changes
          </button>
        </form>
      )}

      {/* TAB: PRIVACY & DATA */}
      {tab === 'privacy' && (
        <div className="space-y-5 max-w-2xl">
          <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#665CE6] text-[13.5px] font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Privacy Guarantees</span>
            </div>
            <ul className="space-y-2 text-[13.5px] text-[#697386] dark:text-[#94A3B8]">
              <li>· Your My Space chats and My Box items are strictly private and inaccessible to course staff.</li>
              <li>· Smart classmate suggestions analyze published Class Canvas posts only.</li>
              <li>· Personal API keys are never exposed to the browser, localStorage, or Shared Box collaborators.</li>
            </ul>

            <label className="flex items-start gap-3 pt-3 border-t border-[#E9ECF1] dark:border-[#262F42] cursor-pointer">
              <input
                type="checkbox"
                checked={trainingOptIn}
                onChange={async (e) => {
                  const val = e.target.checked;
                  setTrainingOptIn(val);
                  await apiFetch('/api/profile', {
                    method: 'PATCH',
                    body: JSON.stringify({ trainingOptIn: val }),
                  });
                  pushToast({ title: 'Feedback preference updated', tone: 'info' });
                }}
                className="mt-1 rounded text-[#665CE6]"
              />
              <span className="text-[13px] text-[#697386] dark:text-[#94A3B8]">
                <strong className="text-[#202536] dark:text-[#F1F5F9] block">
                  Optional AI Quality Feedback Opt-In (Off by default)
                </strong>
                Allow anonymized thumbs-up/down quality ratings to help improve Saathi prompts. Private conversations are never used to train models without explicit consent.
              </span>
            </label>
          </div>

          <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[15px] font-semibold">Export Your Data</div>
              <p className="text-[13px] text-[#697386] dark:text-[#94A3B8]">
                Download your profile, private chats, My Box library, posts, and badges as JSON (keys excluded).
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportData}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F0F4F9] dark:bg-[#1E2536] text-[13px] font-medium"
            >
              <Download className="w-4 h-4" />
              <span>Export JSON</span>
            </button>
          </div>

          <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#FCA5A5]/40 p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[15px] font-semibold text-[#DC2626]">Delete Account & Data</div>
              <p className="text-[13px] text-[#697386] dark:text-[#94A3B8]">
                Permanently remove your custom Student ID, private chats, My Box items, and stored keys.
              </p>
            </div>
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg text-[13px] text-[#697386]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAccount}
                  className="px-4 py-1.5 rounded-lg bg-[#DC2626] text-white text-[13px] font-medium"
                >
                  Confirm Permanent Delete
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFF0F6] dark:bg-[#331928] text-[#DC2626] text-[13px] font-medium"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Account</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* TAB: APPEARANCE */}
      {tab === 'appearance' && (
        <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 max-w-xl space-y-4">
          <h2 className="text-[16px] font-bold">Workspace Theme</h2>
          <p className="text-[13.5px] text-[#697386] dark:text-[#94A3B8]">
            Switch between Saathi’s neutral light studio palette and deep obsidian dark mode.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => theme === 'dark' && toggleTheme()}
              className={`p-4 rounded-xl border text-left transition-colors ${
                theme === 'light'
                  ? 'border-[#665CE6] bg-[#F1EEFF]/50'
                  : 'border-[#E9ECF1] dark:border-[#262F42]'
              }`}
            >
              <Sun className="w-5 h-5 text-[#665CE6]" />
              <div className="mt-2 font-semibold text-[14px]">Light Studio</div>
              <div className="text-[12px] text-[#697386]">#F8F9FB airy canvas</div>
            </button>
            <button
              type="button"
              onClick={() => theme === 'light' && toggleTheme()}
              className={`p-4 rounded-xl border text-left transition-colors ${
                theme === 'dark'
                  ? 'border-[#665CE6] bg-[#221D3D]'
                  : 'border-[#E9ECF1] dark:border-[#262F42]'
              }`}
            >
              <Moon className="w-5 h-5 text-[#A59DFF]" />
              <div className="mt-2 font-semibold text-[14px]">Dark Obsidian</div>
              <div className="text-[12px] text-[#697386]">#0E1117 low-glare studio</div>
            </button>
          </div>
        </div>
      )}

      {/* Add / Manage Personal AI Provider Modal */}
      {modalProvider && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
          onClick={() => setModalProvider(null)}
        >
          <form
            onSubmit={handleSaveProvider}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ProviderLogo provider={modalProvider} size={22} />
                <h2 className="text-[18px] font-bold">Connect {catalog[modalProvider]?.name}</h2>
              </div>
              <button type="button" onClick={() => setModalProvider(null)} className="text-[#969EAB]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] text-[12.5px] text-[#697386] dark:text-[#94A3B8] space-y-1">
              <p>{catalog[modalProvider]?.keyInstructions}</p>
              {catalog[modalProvider]?.keyUrl && (
                <a
                  href={catalog[modalProvider].keyUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#665CE6] font-medium hover:underline"
                >
                  <span>Open provider key portal</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {modalProvider === 'compatible' && (
              <div>
                <label className="block text-[12px] font-medium text-[#697386] mb-1">Provider Base URL</label>
                <input
                  type="url"
                  required
                  value={baseUrlInput}
                  onChange={(e) => setBaseUrlInput(e.target.value)}
                  placeholder="https://api.groq.com/openai/v1"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px] font-mono"
                />
              </div>
            )}

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">
                Personal API Key (sent directly to server over HTTPS, never stored in browser)
              </label>
              <input
                type="password"
                required
                autoComplete="off"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder="Paste your API key…"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px] font-mono"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1.5">Key Storage Security Mode</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setStorageMode('vault')}
                  className={`p-2.5 rounded-xl border text-left text-[12.5px] ${
                    storageMode === 'vault'
                      ? 'border-[#665CE6] bg-[#F1EEFF]/60 dark:bg-[#221D3D]'
                      : 'border-[#E9ECF1] dark:border-[#262F42]'
                  }`}
                >
                  <div className="font-semibold">Encrypted Vault</div>
                  <div className="text-[11px] text-[#697386]">AES-256-GCM server-side</div>
                </button>
                <button
                  type="button"
                  onClick={() => setStorageMode('session')}
                  className={`p-2.5 rounded-xl border text-left text-[12.5px] ${
                    storageMode === 'session'
                      ? 'border-[#665CE6] bg-[#F1EEFF]/60 dark:bg-[#221D3D]'
                      : 'border-[#E9ECF1] dark:border-[#262F42]'
                  }`}
                >
                  <div className="font-semibold">Session-Only Memory</div>
                  <div className="text-[11px] text-[#697386]">Cleared automatically on logout</div>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={testing || !apiKeyInput.trim()}
                onClick={handleTestKey}
                className="px-3.5 py-2 rounded-xl bg-[#F0F4F9] dark:bg-[#1E2536] text-[13px] font-medium hover:text-[#665CE6] disabled:opacity-50"
              >
                {testing ? 'Testing connection…' : 'Test Connection & Fetch Models'}
              </button>
              {testResult && (
                <span
                  className={`text-[12.5px] flex items-center gap-1 ${
                    testResult.ok ? 'text-[#16A34A]' : 'text-[#DC2626]'
                  }`}
                >
                  {testResult.ok && <Check className="w-3.5 h-3.5" />}
                  {testResult.message}
                </span>
              )}
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Default Model for this Provider</label>
              <select
                value={selectedModelInput}
                onChange={(e) => setSelectedModelInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
              >
                {testedModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalProvider(null)}
                className="px-4 py-2 rounded-xl text-[13px] text-[#697386]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProvider || !apiKeyInput.trim()}
                className="px-5 py-2 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4] disabled:opacity-50"
              >
                {savingProvider ? 'Saving securely…' : 'Save Provider Connection'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
