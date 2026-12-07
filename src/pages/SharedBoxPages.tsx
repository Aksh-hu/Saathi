import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import {
  ArrowRight,
  Columns,
  ExternalLink,
  Layers,
  Link2,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, formatRelativeTime, getInitials, streamSse } from '../lib/api';
import {
  AIModelPreferences,
  PinnedNote,
  ProviderConnection,
  SharedBoxSummary,
  SharedMessage,
  SharedResource,
  WhiteboardElement,
} from '../types';
import { CollaborativeWhiteboard, RemoteCursor } from '../components/CollaborativeWhiteboard';
import { ProviderLogo } from '../components/SaathiLogo';

export const SharedBoxesListPage: React.FC = () => {
  const { courses, pushToast } = useApp();
  const navigate = useNavigate();

  const [boxes, setBoxes] = useState<SharedBoxSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [courseId, setCourseId] = useState(courses[0]?.id || 'course_narrative');

  const load = async () => {
    try {
      const res = await apiFetch<{ boxes: SharedBoxSummary[] }>('/api/shared-boxes');
      setBoxes(res.boxes || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const res = await apiFetch<{ id: string }>('/api/shared-boxes', {
        method: 'POST',
        body: JSON.stringify({ courseId, name, purpose }),
      });
      setCreateOpen(false);
      pushToast({ title: 'Shared Box ready', tone: 'success' });
      navigate(`/app/shared-boxes/${res.id}`);
    } catch (err: any) {
      pushToast({ title: 'Could not create Shared Box', description: err.message, tone: 'error' });
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">Shared Boxes</h1>
          <p className="mt-1 text-[14px] text-[#697386] dark:text-[#94A3B8]">
            Invite-only real-time AI workspaces paired with a multiplayer interactive whiteboard canvas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4] whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>New Shared Box</span>
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-40 rounded-2xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] animate-pulse" />
        </div>
      ) : boxes.length === 0 ? (
        <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-12 text-center">
          <Users className="w-8 h-8 text-[#665CE6] mx-auto" />
          <h2 className="mt-3 text-[16px] font-semibold">No Shared Boxes yet</h2>
          <p className="mt-1 text-[13.5px] text-[#697386]">
            Start a Shared Box from any Class Canvas discussion thread or create one right here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {boxes.map((box) => (
            <Link
              key={box.id}
              to={`/app/shared-boxes/${box.id}`}
              className="group bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] hover:border-[#665CE6]/50 p-5 flex flex-col justify-between transition-colors"
            >
              <div>
                <div className="text-[12px] text-[#665CE6] dark:text-[#A59DFF] font-medium">
                  {box.course_title}
                  {box.member_status === 'invited' ? ' · New Invitation' : ''}
                </div>
                <h2 className="mt-1 text-[17px] font-bold group-hover:text-[#665CE6] transition-colors">
                  {box.name}
                </h2>
                <p className="mt-1.5 text-[13.5px] text-[#697386] dark:text-[#94A3B8] line-clamp-2">
                  {box.purpose || 'Collaborative AI workspace and interactive research whiteboard.'}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#E9ECF1] dark:border-[#262F42] flex items-center justify-between text-[12.5px] text-[#697386] dark:text-[#94A3B8]">
                <span className="tabular-nums">
                  {box.participant_count} participants · {box.board_item_count || 0} board items · Updated{' '}
                  {formatRelativeTime(box.updated_at)}
                </span>
                <ArrowRight className="w-4 h-4 text-[#665CE6]" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold">New Shared Box</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-[#969EAB]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Course</label>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Workspace Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Acoustic Thresholds Prototype Lab"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Purpose</label>
              <textarea
                rows={3}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="What research angle or proposal are you developing together?"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-[13px] text-[#697386]">
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4]"
              >
                Create & Open
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export const SharedBoxDetailPage: React.FC = () => {
  const { boxId = '' } = useParams();
  const { user, theme, joinWsRoom, leaveWsRoom, sendWs, subscribeWs, pushToast } = useApp();

  const [box, setBox] = useState<SharedBoxSummary | null>(null);
  const [participants, setParticipants] = useState<any[]>([]);
  const [courseClassmates, setCourseClassmates] = useState<any[]>([]);
  const [messages, setMessages] = useState<SharedMessage[]>([]);
  const [resources, setResources] = useState<SharedResource[]>([]);
  const [pinnedNotes, setPinnedNotes] = useState<PinnedNote[]>([]);
  const [boardElements, setBoardElements] = useState<WhiteboardElement[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<Array<{ id: string; displayName: string; avatarColor: string }>>([]);
  const [remoteCursors, setRemoteCursors] = useState<Record<string, RemoteCursor>>({});
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'split' | 'board' | 'chat'>('split');
  const [sideTab, setSideTab] = useState<'chat' | 'resources' | 'pins'>('chat');
  const [composerMode, setComposerMode] = useState<'human' | 'ai'>('human');
  const [draftText, setDraftText] = useState('');
  const [boardContextForAi, setBoardContextForAi] = useState<string>('');
  const [streamingAi, setStreamingAi] = useState(false);
  const [streamingAiText, setStreamingAiText] = useState('');

  // Provider selection (strictly current user's own keys or built-in Gemini)
  const [providerOptions, setProviderOptions] = useState<Array<{ provider: string; model: string; label: string }>>([]);
  const [selectedProvider, setSelectedProvider] = useState('builtin_gemini');
  const [selectedModel, setSelectedModel] = useState('gemini-4-hydrogen');

  // Add resource & invite modals
  const [inviteOpen, setInviteOpen] = useState(false);
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resSummary, setResSummary] = useState('');

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const loadBox = useCallback(async () => {
    try {
      const data = await apiFetch<any>(`/api/shared-boxes/${boxId}`);
      setBox(data.box);
      setParticipants(data.participants || []);
      setCourseClassmates(data.courseClassmates || []);
      setMessages(data.messages || []);
      setResources(data.resources || []);
      setPinnedNotes(data.pinnedNotes || []);
      setBoardElements(data.whiteboardElements || []);
    } catch (err: any) {
      pushToast({ title: 'Access restricted', description: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [boxId, pushToast]);

  useEffect(() => {
    apiFetch<{ catalog: Record<string, any>; connections: ProviderConnection[]; preferences: AIModelPreferences }>('/api/providers')
      .then((res) => {
        const opts: Array<{ provider: string; model: string; label: string }> = [];
        for (const m of res.catalog.builtin_gemini?.defaultModels || []) {
          opts.push({ provider: 'builtin_gemini', model: m.id, label: `${m.label} (Built-in Free)` });
        }
        for (const conn of res.connections || []) {
          if (conn.status === 'connected') {
            opts.push({
              provider: conn.provider,
              model: conn.selected_model,
              label: `${conn.selected_model} (${conn.label} · Your Key)`,
            });
          }
        }
        setProviderOptions(opts);
        if (res.preferences) {
          setSelectedProvider(res.preferences.default_sharedbox_provider || 'builtin_gemini');
          setSelectedModel(res.preferences.default_sharedbox_model || 'gemini-4-hydrogen');
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    loadBox();
    joinWsRoom('box', boxId);

    const unsub = subscribeWs((event, payload) => {
      if (payload?.boxId && payload.boxId !== boxId) return;

      if (event === 'presence:update') {
        setOnlineUsers(payload.users || []);
      } else if (event === 'cursor:move') {
        setRemoteCursors((prev) => ({
          ...prev,
          [payload.userId]: {
            userId: payload.userId,
            displayName: payload.displayName,
            avatarColor: payload.avatarColor,
            x: payload.x,
            y: payload.y,
            lastSeen: Date.now(),
          },
        }));
      } else if (event === 'board:upsert' && payload.element) {
        setBoardElements((prev) => {
          const exists = prev.some((e) => e.id === payload.element.id);
          return exists
            ? prev.map((e) => (e.id === payload.element.id ? payload.element : e))
            : [...prev, payload.element];
        });
      } else if (event === 'board:delete' && payload.elementId) {
        setBoardElements((prev) => prev.filter((e) => e.id !== payload.elementId));
      } else if (event === 'shared:message' && payload.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === payload.message.id) ? prev : [...prev, payload.message]
        );
      } else if (event === 'shared:resource' && payload.resource) {
        setResources((prev) =>
          prev.some((r) => r.id === payload.resource.id) ? prev : [payload.resource, ...prev]
        );
      } else if (event === 'shared:pin' && payload.pin) {
        setPinnedNotes((prev) =>
          prev.some((p) => p.id === payload.pin.id) ? prev : [payload.pin, ...prev]
        );
      }
    });

    return () => {
      leaveWsRoom('box', boxId);
      unsub();
    };
  }, [boxId, loadBox, joinWsRoom, leaveWsRoom, subscribeWs]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingAiText]);

  const handleUpsertBoardElement = useCallback(
    (el: WhiteboardElement) => {
      setBoardElements((prev) => {
        const exists = prev.some((x) => x.id === el.id);
        return exists ? prev.map((x) => (x.id === el.id ? el : x)) : [...prev, el];
      });
      sendWs('board:upsert', { boxId, element: el });
    },
    [boxId, sendWs]
  );

  const handleDeleteBoardElement = useCallback(
    (elementId: string) => {
      setBoardElements((prev) => prev.filter((x) => x.id !== elementId));
      sendWs('board:delete', { boxId, elementId });
    },
    [boxId, sendWs]
  );

  const handleCursorMove = useCallback(
    (x: number, y: number) => {
      sendWs('cursor:move', { boxId, x, y });
    },
    [boxId, sendWs]
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draftText.trim();
    if (!text) return;

    if (composerMode === 'human') {
      setDraftText('');
      try {
        await apiFetch(`/api/shared-boxes/${boxId}/messages`, {
          method: 'POST',
          body: JSON.stringify({ content: text }),
        });
      } catch (err: any) {
        pushToast({ title: 'Message failed', description: err.message, tone: 'error' });
      }
    } else {
      if (streamingAi) return;
      setDraftText('');
      setStreamingAi(true);
      setStreamingAiText('');
      const ctx = boardContextForAi;
      setBoardContextForAi('');

      await streamSse(
        `/api/shared-boxes/${boxId}/ask-ai`,
        {
          prompt: text,
          provider: selectedProvider,
          model: selectedModel,
          boardContext: ctx,
        },
        {
          onDelta: (chunk) => setStreamingAiText((prev) => prev + chunk),
          onDone: () => {
            setStreamingAi(false);
            setStreamingAiText('');
          },
          onError: (msg) => {
            setStreamingAi(false);
            setStreamingAiText('');
            pushToast({ title: 'AI request failed', description: msg, tone: 'error' });
          },
        }
      );
    }
  };

  const pinMessageToBoard = (msg: SharedMessage) => {
    const offset = (boardElements.length % 5) * 30;
    handleUpsertBoardElement({
      id: `wb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: msg.kind === 'ai_response' ? 'ai_snippet' : 'card',
      x: 120 + offset,
      y: 120 + offset,
      width: 280,
      height: 155,
      title:
        msg.kind === 'ai_response'
          ? `Pinned AI (${msg.triggered_by_name || 'Saathi'})`
          : `Note from ${msg.sender_name || 'Classmate'}`,
      text: msg.content.replace(/[#*_`]/g, '').slice(0, 260),
      color: msg.kind === 'ai_response' ? '#FFF0F6' : '#EAF9F8',
      meta: {
        authorName: msg.kind === 'ai_response' ? `Saathi AI via ${msg.triggered_by_name || 'User'}` : msg.sender_name,
        tag: msg.kind === 'ai_response' ? 'Pinned AI' : 'Discussion',
      },
    });
    pushToast({ title: 'Pinned onto live whiteboard', tone: 'success' });
  };

  const pinMessageToNotes = async (msg: SharedMessage) => {
    await apiFetch(`/api/shared-boxes/${boxId}/pins`, {
      method: 'POST',
      body: JSON.stringify({
        title: msg.kind === 'ai_response' ? 'Pinned AI Synthesis' : `Note by ${msg.sender_name || 'Classmate'}`,
        content: msg.content.slice(0, 500),
        sourceMessageId: msg.id,
      }),
    });
    pushToast({ title: 'Added to Pinned Notes', tone: 'success' });
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resTitle.trim() || !resUrl.trim()) return;
    await apiFetch(`/api/shared-boxes/${boxId}/resources`, {
      method: 'POST',
      body: JSON.stringify({ title: resTitle, url: resUrl, summary: resSummary, resourceType: 'article' }),
    });
    setResTitle('');
    setResUrl('');
    setResSummary('');
    pushToast({ title: 'Research resource shared', tone: 'success' });
  };

  const handleInviteClassmate = async (uid: string) => {
    await apiFetch(`/api/shared-boxes/${boxId}/invite`, {
      method: 'POST',
      body: JSON.stringify({ userId: uid }),
    });
    pushToast({ title: 'Invitation sent', tone: 'success' });
    setInviteOpen(false);
    await loadBox();
  };

  if (loading) {
    return (
      <div className="p-8">
        <div className="h-[72vh] rounded-2xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] animate-pulse" />
      </div>
    );
  }

  if (!box) {
    return (
      <div className="p-12 text-center">
        <p className="text-[#697386]">Shared Box not found or invite required.</p>
        <Link to="/app/shared-boxes" className="text-[#665CE6] underline mt-2 inline-block">
          Back to Shared Boxes
        </Link>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-3.5rem)] flex flex-col overflow-hidden">
      {/* Shared Box Top Strip */}
      <div className="px-4 sm:px-5 py-2.5 bg-white dark:bg-[#161B26] border-b border-[#E9ECF1] dark:border-[#262F42] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-[15.5px] font-bold truncate">{box.name}</h1>
            <span className="text-[12px] text-[#697386] dark:text-[#94A3B8] hidden sm:inline">
              · {box.course_title}
            </span>
          </div>
          {box.purpose && (
            <p className="text-[12px] text-[#697386] dark:text-[#94A3B8] truncate max-w-xl">{box.purpose}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Real-time Live Presence Avatars */}
          <div className="flex items-center gap-1.5" title="Active collaborators connected right now">
            <div className="flex -space-x-1.5">
              {(onlineUsers.length > 0 ? onlineUsers : participants.slice(0, 3)).map((u: any) => (
                <div
                  key={u.id}
                  className="w-7 h-7 rounded-full border-2 border-white dark:border-[#161B26] flex items-center justify-center text-white text-[10px] font-semibold"
                  style={{ backgroundColor: u.avatarColor || u.avatar_color || '#665CE6' }}
                  title={`${u.displayName || u.display_name} (${onlineUsers.some((o) => o.id === u.id) ? 'Live now' : 'Participant'})`}
                >
                  {getInitials(u.displayName || u.display_name || 'S')}
                </div>
              ))}
            </div>
            <span className="text-[11.5px] font-mono text-[#16A34A] dark:text-[#4ADE80] tabular-nums">
              {onlineUsers.length} live
            </span>
          </div>

          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F0F4F9] dark:bg-[#1E2536] text-[12px] font-medium hover:text-[#665CE6] whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Invite</span>
          </button>

          {/* Layout Switcher */}
          <div className="flex items-center p-0.5 rounded-lg bg-[#F0F4F9] dark:bg-[#1E2536] text-[12px]">
            {[
              { id: 'split', label: 'Split', icon: Columns },
              { id: 'board', label: 'Whiteboard', icon: Layers },
              { id: 'chat', label: 'AI & Chat', icon: MessageSquare },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setViewMode(v.id as any)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium whitespace-nowrap ${
                  viewMode === v.id
                    ? 'bg-white dark:bg-[#161B26] text-[#202536] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#697386] dark:text-[#94A3B8]'
                }`}
              >
                <v.icon className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{v.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split Collaborative Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Interactive Collaborative Whiteboard Pane */}
        {(viewMode === 'split' || viewMode === 'board') && (
          <div
            className={`${
              viewMode === 'split' ? 'lg:w-[56%] h-[46vh] lg:h-full border-b lg:border-b-0 lg:border-r' : 'w-full h-full'
            } border-[#E9ECF1] dark:border-[#262F42] min-w-0`}
          >
            <CollaborativeWhiteboard
              elements={boardElements}
              remoteCursors={remoteCursors}
              darkMode={theme === 'dark'}
              currentUserName={user?.display_name || 'Student'}
              onUpsertElement={handleUpsertBoardElement}
              onDeleteElement={handleDeleteBoardElement}
              onCursorMove={handleCursorMove}
              onAskAiAboutElement={(el) => {
                setViewMode((m) => (m === 'board' ? 'split' : m));
                setSideTab('chat');
                setComposerMode('ai');
                setBoardContextForAi(`${el.title}: ${el.text}`);
                setDraftText(`Expand on "${el.title}" and suggest how it connects with our other research angles.`);
              }}
            />
          </div>
        )}

        {/* Collaborative AI Chat + Resources + Pinned Notes Pane */}
        {(viewMode === 'split' || viewMode === 'chat') && (
          <div className={`${viewMode === 'split' ? 'lg:w-[44%] flex-1' : 'w-full flex-1'} flex flex-col min-h-0 bg-white dark:bg-[#161B26]`}>
            {/* Sub-tabs */}
            <div className="px-4 py-2 border-b border-[#E9ECF1] dark:border-[#262F42] flex items-center gap-2 text-[12.5px]">
              {[
                { id: 'chat', label: `Live Chat & AI (${messages.length})` },
                { id: 'resources', label: `Resources (${resources.length})` },
                { id: 'pins', label: `Pinned Notes (${pinnedNotes.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSideTab(t.id as any)}
                  className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap ${
                    sideTab === t.id
                      ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF]'
                      : 'text-[#697386] dark:text-[#94A3B8] hover:text-[#202536]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* CHAT & SHARED AI TAB */}
            {sideTab === 'chat' && (
              <>
                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                  {messages.map((m) => {
                    if (m.kind === 'system') {
                      return (
                        <div
                          key={m.id}
                          className="text-center text-[12px] text-[#697386] dark:text-[#94A3B8] bg-[#F8F9FB] dark:bg-[#1E2536] px-3 py-2 rounded-xl"
                        >
                          {m.content}
                        </div>
                      );
                    }

                    const isAi = m.kind === 'ai_response';
                    const isAiPrompt = m.kind === 'ai_prompt';

                    return (
                      <div
                        key={m.id}
                        className={`rounded-2xl p-3.5 border ${
                          isAi
                            ? 'bg-[#F8F9FB] dark:bg-[#1E2536] border-[#665CE6]/25'
                            : isAiPrompt
                              ? 'bg-[#F1EEFF]/55 dark:bg-[#221D3D] border-[#665CE6]/20'
                              : 'bg-white dark:bg-[#161B26] border-[#E9ECF1] dark:border-[#262F42]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 text-[12px]">
                            {isAi ? (
                              <>
                                <ProviderLogo provider={m.provider || 'builtin_gemini'} size={15} />
                                <span className="font-semibold text-[#665CE6] dark:text-[#A59DFF]">Saathi AI</span>
                                <span className="text-[#969EAB]">
                                  · via {m.triggered_by_name || 'participant'} ({m.model})
                                </span>
                              </>
                            ) : (
                              <>
                                <span
                                  className="w-5 h-5 rounded-full text-white text-[9.5px] font-semibold flex items-center justify-center"
                                  style={{ backgroundColor: m.sender_color || '#665CE6' }}
                                >
                                  {getInitials(m.sender_name || 'S')}
                                </span>
                                <span className="font-semibold">{m.sender_name}</span>
                                {isAiPrompt && (
                                  <span className="text-[#665CE6] dark:text-[#A59DFF] font-medium">
                                    · Prompted AI
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          <span className="text-[11px] font-mono text-[#969EAB] tabular-nums">
                            {formatRelativeTime(m.created_at)}
                          </span>
                        </div>

                        <div className="saathi-prose text-[13.5px] leading-relaxed">
                          {isAi ? <ReactMarkdown>{m.content}</ReactMarkdown> : <p className="whitespace-pre-wrap">{m.content}</p>}
                        </div>

                        <div className="mt-2 pt-2 border-t border-[#E9ECF1]/70 dark:border-[#262F42] flex items-center gap-3 text-[11.5px] text-[#697386] dark:text-[#94A3B8]">
                          <button
                            type="button"
                            onClick={() => pinMessageToBoard(m)}
                            className="inline-flex items-center gap-1 hover:text-[#665CE6]"
                          >
                            <Layers className="w-3 h-3" />
                            <span>Pin to Whiteboard</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => pinMessageToNotes(m)}
                            className="inline-flex items-center gap-1 hover:text-[#665CE6]"
                          >
                            <Pin className="w-3 h-3" />
                            <span>Pin Note</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {streamingAi && (
                    <div className="rounded-2xl p-3.5 bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#665CE6]/30">
                      <div className="flex items-center gap-2 text-[12px] text-[#665CE6] mb-1.5">
                        <ProviderLogo provider={selectedProvider} size={15} />
                        <span className="font-semibold">Saathi AI is responding using your selected model…</span>
                      </div>
                      <div className="saathi-prose text-[13.5px]">
                        {streamingAiText ? <ReactMarkdown>{streamingAiText}</ReactMarkdown> : 'Streaming…'}
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Collaborative Composer */}
                <form
                  onSubmit={handleSend}
                  className="p-3 border-t border-[#E9ECF1] dark:border-[#262F42] bg-[#F8F9FB] dark:bg-[#0E1117] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-0.5 rounded-lg bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[12px]">
                      <button
                        type="button"
                        onClick={() => setComposerMode('human')}
                        className={`px-2.5 py-1 rounded-md font-medium ${
                          composerMode === 'human'
                            ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6]'
                            : 'text-[#697386]'
                        }`}
                      >
                        Message Classmates
                      </button>
                      <button
                        type="button"
                        onClick={() => setComposerMode('ai')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium ${
                          composerMode === 'ai'
                            ? 'bg-[#665CE6] text-white'
                            : 'text-[#697386]'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Ask Shared AI</span>
                      </button>
                    </div>

                    {composerMode === 'ai' && (
                      <select
                        value={`${selectedProvider}::${selectedModel}`}
                        onChange={(e) => {
                          const [p, m] = e.target.value.split('::');
                          setSelectedProvider(p);
                          setSelectedModel(m);
                        }}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[11.5px] max-w-[200px]"
                      >
                        {providerOptions.map((o) => (
                          <option key={`${o.provider}::${o.model}`} value={`${o.provider}::${o.model}`}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {boardContextForAi && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F1EEFF] dark:bg-[#221D3D] text-[11.5px] text-[#665CE6]">
                      <span className="truncate">Board context attached: {boardContextForAi}</span>
                      <button type="button" onClick={() => setBoardContextForAi('')}>
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {composerMode === 'ai' && (
                    <div className="text-[11px] text-[#969EAB]">
                      Uses <strong>your own</strong> active credentials ({selectedModel}). External provider usage applies only to your selected key.
                    </div>
                  )}

                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSend(e);
                        }
                      }}
                      placeholder={
                        composerMode === 'ai'
                          ? 'Ask Saathi AI to synthesize your shared ideas or critique a whiteboard cluster…'
                          : 'Message collaborators live…'
                      }
                      className="flex-1 resize-none px-3 py-2 rounded-xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px] focus:outline-none focus:border-[#665CE6]"
                    />
                    <button
                      type="submit"
                      disabled={streamingAi || !draftText.trim()}
                      className="p-2.5 rounded-xl bg-[#665CE6] text-white hover:bg-[#554BD4] disabled:opacity-45 shrink-0"
                      aria-label="Send"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </>
            )}

            {/* SHARED RESOURCES TAB */}
            {sideTab === 'resources' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <form
                  onSubmit={handleAddResource}
                  className="p-3.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] space-y-2"
                >
                  <div className="text-[12.5px] font-semibold">Share a Research Article or Link</div>
                  <input
                    type="text"
                    required
                    value={resTitle}
                    onChange={(e) => setResTitle(e.target.value)}
                    placeholder="Article or paper title"
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                  />
                  <input
                    type="url"
                    required
                    value={resUrl}
                    onChange={(e) => setResUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                  />
                  <input
                    type="text"
                    value={resSummary}
                    onChange={(e) => setResSummary(e.target.value)}
                    placeholder="Why is this useful? (optional)"
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-[#665CE6] text-white text-[12.5px] font-medium"
                  >
                    Add Shared Resource
                  </button>
                </form>

                <div className="space-y-2.5">
                  {resources.map((r) => (
                    <div
                      key={r.id}
                      className="p-3.5 rounded-xl border border-[#E9ECF1] dark:border-[#262F42] space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[13.5px] font-semibold text-[#665CE6] hover:underline flex items-center gap-1.5"
                        >
                          <Link2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{r.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </div>
                      {r.summary && <p className="text-[12.5px] text-[#697386] dark:text-[#94A3B8]">{r.summary}</p>}
                      <div className="flex items-center justify-between text-[11.5px] text-[#969EAB] pt-1">
                        <span>Shared by {r.added_by_name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            handleUpsertBoardElement({
                              id: `wb_${Date.now()}`,
                              kind: 'resource',
                              x: 160 + (boardElements.length % 5) * 28,
                              y: 160 + (boardElements.length % 5) * 28,
                              width: 260,
                              height: 130,
                              title: r.title,
                              text: r.summary || r.url,
                              color: '#EAF9F8',
                              meta: { authorName: r.added_by_name, tag: 'Resource' },
                            });
                            pushToast({ title: 'Resource placed on whiteboard', tone: 'success' });
                          }}
                          className="text-[#665CE6] hover:underline"
                        >
                          Drop on Whiteboard →
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PINNED NOTES TAB */}
            {sideTab === 'pins' && (
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {pinnedNotes.map((p) => (
                  <div
                    key={p.id}
                    className="p-3.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42]"
                  >
                    <div className="text-[13.5px] font-semibold">{p.title}</div>
                    <p className="mt-1 text-[13px] text-[#697386] dark:text-[#94A3B8] whitespace-pre-wrap">{p.content}</p>
                    <div className="mt-2 text-[11px] text-[#969EAB]">
                      Pinned by {p.author_name} · {formatRelativeTime(p.created_at)}
                    </div>
                  </div>
                ))}
                {pinnedNotes.length === 0 && (
                  <p className="text-center text-[13px] text-[#969EAB] py-8">
                    Pin any AI synthesis or classmate message to keep key takeaways anchored here.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Invite Classmate Modal */}
      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
          onClick={() => setInviteOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold">Invite Course Classmates</h2>
              <button type="button" onClick={() => setInviteOpen(false)} className="text-[#969EAB]">
                <X className="w-4 h-4" />
              </button>
            </div>
            {courseClassmates.length === 0 ? (
              <p className="text-[13px] text-[#697386]">All enrolled classmates in this course are already invited.</p>
            ) : (
              <div className="space-y-2">
                {courseClassmates.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536]"
                  >
                    <div>
                      <div className="text-[13.5px] font-semibold">{c.display_name}</div>
                      <div className="text-[12px] font-mono text-[#969EAB]">@{c.student_id}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleInviteClassmate(c.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#665CE6] text-white text-[12px] font-medium"
                    >
                      Invite
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
