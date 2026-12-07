import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import {
  Archive,
  BookmarkPlus,
  Check,
  Copy,
  Edit3,
  Flag,
  Lock,
  PanelRight,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, formatRelativeTime, streamSse } from '../lib/api';
import { ProviderLogo, SaathiCubeLogo } from '../components/SaathiLogo';
import {
  AIModelPreferences,
  ChatMessage,
  MyBoxItem,
  PrivateConversation,
  ProviderConnection,
} from '../types';

interface ProviderOption {
  provider: string;
  providerLabel: string;
  model: string;
  modelLabel: string;
}

export const MySpacePage: React.FC = () => {
  const { courses, pushToast } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [conversations, setConversations] = useState<PrivateConversation[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeConv, setActiveConv] = useState<PrivateConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [savedItems, setSavedItems] = useState<MyBoxItem[]>([]);
  const [showRightPanel, setShowRightPanel] = useState(true);

  const [providerOptions, setProviderOptions] = useState<ProviderOption[]>([]);
  const [selectedProvider, setSelectedProvider] = useState('builtin_gemini');
  const [selectedModel, setSelectedModel] = useState('gemini-4-hydrogen');

  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [streamError, setStreamError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, 'up' | 'down'>>({});
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const data = await apiFetch<{ conversations: PrivateConversation[] }>(
        `/api/my-space/conversations?archived=${showArchived ? '1' : '0'}`
      );
      setConversations(data.conversations || []);
      return data.conversations || [];
    } catch {
      return [];
    }
  }, [showArchived]);

  const loadConversationDetail = useCallback(async (id: string) => {
    try {
      const data = await apiFetch<{
        conversation: PrivateConversation;
        messages: ChatMessage[];
        savedItems: MyBoxItem[];
      }>(`/api/my-space/conversations/${id}`);
      setActiveConv(data.conversation);
      setMessages(data.messages || []);
      setSavedItems(data.savedItems || []);
      setSelectedProvider(data.conversation.provider || 'builtin_gemini');
      setSelectedModel(data.conversation.model || 'gemini-4-hydrogen');
      setStreamError('');
    } catch {
      setActiveConv(null);
      setMessages([]);
    }
  }, []);

  // Load provider catalog & user connected keys
  useEffect(() => {
    apiFetch<{
      catalog: Record<string, any>;
      connections: ProviderConnection[];
      preferences: AIModelPreferences;
    }>('/api/providers')
      .then((res) => {
        const opts: ProviderOption[] = [];
        for (const m of res.catalog.builtin_gemini?.defaultModels || []) {
          opts.push({
            provider: 'builtin_gemini',
            providerLabel: 'Saathi Built-in Gemini (Free)',
            model: m.id,
            modelLabel: m.label,
          });
        }
        for (const conn of res.connections || []) {
          if (conn.status === 'connected') {
            const models = conn.available_models?.length
              ? conn.available_models
              : [{ id: conn.selected_model, label: conn.selected_model }];
            for (const m of models.slice(0, 6)) {
              opts.push({
                provider: conn.provider,
                providerLabel: `${conn.label} (Your Key)`,
                model: m.id,
                modelLabel: m.label,
              });
            }
          }
        }
        setProviderOptions(opts);
        if (res.preferences) {
          setSelectedProvider(res.preferences.default_myspace_provider || 'builtin_gemini');
          setSelectedModel(res.preferences.default_myspace_model || 'gemini-4-hydrogen');
        }
      })
      .catch(() => {});
  }, []);

  const handleNewChat = useCallback(
    async (prefillPrompt?: string) => {
      try {
        const res = await apiFetch<{ conversation: PrivateConversation }>('/api/my-space/conversations', {
          method: 'POST',
          body: JSON.stringify({
            title: 'New research exploration',
            courseId: courses[0]?.id || 'course_narrative',
            provider: selectedProvider,
            model: selectedModel,
          }),
        });
        await loadConversations();
        await loadConversationDetail(res.conversation.id);
        setSearchParams({ chat: res.conversation.id });
        if (prefillPrompt) setInput(prefillPrompt);
      } catch (err: any) {
        pushToast({ title: 'Could not create conversation', description: err.message, tone: 'error' });
      }
    },
    [courses, selectedProvider, selectedModel, loadConversations, loadConversationDetail, setSearchParams, pushToast]
  );

  useEffect(() => {
    const init = async () => {
      const list = await loadConversations();
      const paramChat = searchParams.get('chat');
      const paramNew = searchParams.get('new');
      const paramPrompt = searchParams.get('prompt');

      if (paramNew === '1' || paramPrompt) {
        await handleNewChat(paramPrompt || undefined);
        return;
      }
      if (paramChat && list.some((c) => c.id === paramChat)) {
        await loadConversationDetail(paramChat);
      } else if (list.length > 0 && !activeConv) {
        await loadConversationDetail(list[0].id);
      }
    };
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showArchived]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText]);

  const sendMessage = async (opts?: { regenerate?: boolean; overrideText?: string }) => {
    if (streaming) return;
    let convId = activeConv?.id;
    const text = (opts?.overrideText ?? input).trim();
    if (!opts?.regenerate && !text) return;

    setStreamError('');

    if (!convId) {
      const res = await apiFetch<{ conversation: PrivateConversation }>('/api/my-space/conversations', {
        method: 'POST',
        body: JSON.stringify({
          title: text.slice(0, 56) || 'New research exploration',
          courseId: courses[0]?.id || 'course_narrative',
          provider: selectedProvider,
          model: selectedModel,
        }),
      });
      convId = res.conversation.id;
      setActiveConv(res.conversation);
    }

    if (!opts?.regenerate) {
      const optimisticUser: ChatMessage = {
        id: `temp_${Date.now()}`,
        conversation_id: convId,
        role: 'user',
        content: text,
        provider: selectedProvider,
        model: selectedModel,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUser]);
      setInput('');
    } else {
      setMessages((prev) =>
        prev.length > 0 && prev[prev.length - 1].role === 'assistant' ? prev.slice(0, -1) : prev
      );
    }

    setStreaming(true);
    setStreamingText('');

    await streamSse(
      `/api/my-space/conversations/${convId}/stream`,
      {
        content: text,
        provider: selectedProvider,
        model: selectedModel,
        regenerate: Boolean(opts?.regenerate),
      },
      {
        onDelta: (chunk) => {
          setStreamingText((prev) => prev + chunk);
        },
        onDone: async (payload) => {
          setStreaming(false);
          setStreamingText('');
          if (payload?.assistantMessage) {
            setMessages((prev) => [...prev, payload.assistantMessage]);
          }
          await loadConversations();
          if (convId) await loadConversationDetail(convId);
        },
        onError: (msg) => {
          setStreaming(false);
          setStreamingText('');
          setStreamError(msg);
        },
      }
    );
  };

  const handleSaveToMyBox = async (msg: ChatMessage) => {
    try {
      const type = msg.role === 'user' ? 'prompt' : 'response';
      const title =
        msg.role === 'user'
          ? `Prompt: ${msg.content.slice(0, 62)}${msg.content.length > 62 ? '…' : ''}`
          : `AI Insight: ${(activeConv?.title || 'Research Note').slice(0, 60)}`;
      const res = await apiFetch<{ item: MyBoxItem }>('/api/my-box', {
        method: 'POST',
        body: JSON.stringify({
          type,
          title,
          content: msg.content,
          courseId: activeConv?.course_id || courses[0]?.id || 'course_narrative',
          sourceConversationId: activeConv?.id,
          tags: ['research-context'],
        }),
      });
      setSavedItems((prev) => [res.item, ...prev]);
      pushToast({
        title: 'Saved to My Box',
        description: 'Added privately to your personal library. Share to Class Canvas whenever ready.',
        tone: 'success',
      });
    } catch (err: any) {
      pushToast({ title: 'Could not save', description: err.message, tone: 'error' });
    }
  };

  const handleFeedback = async (msg: ChatMessage, rating: 'up' | 'down') => {
    setFeedbackGiven((prev) => ({ ...prev, [msg.id]: rating }));
    try {
      await apiFetch('/api/ai-feedback', {
        method: 'POST',
        body: JSON.stringify({
          messageId: msg.id,
          source: 'my_space',
          rating,
          provider: msg.provider || selectedProvider,
          model: msg.model || selectedModel,
          consentForImprovement: false,
        }),
      });
      pushToast({
        title: 'Feedback recorded',
        description: 'Private chats are never used for model training without your explicit consent.',
        tone: 'info',
      });
    } catch {
      // ignore
    }
  };

  const handleFlagMessage = async (msg: ChatMessage) => {
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          courseId: activeConv?.course_id,
          targetType: 'ai_message',
          targetId: msg.id,
          reason: 'Flagged AI response quality or safety issue',
          details: 'Reported from My Space',
        }),
      });
      pushToast({ title: 'Response flagged for review', tone: 'info' });
    } catch (err: any) {
      pushToast({ title: 'Report failed', description: err.message, tone: 'error' });
    }
  };

  const handleTogglePin = async (conv: PrivateConversation) => {
    await apiFetch(`/api/my-space/conversations/${conv.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_pinned: !conv.is_pinned }),
    });
    await loadConversations();
    if (activeConv?.id === conv.id) await loadConversationDetail(conv.id);
  };

  const handleToggleArchive = async (conv: PrivateConversation) => {
    await apiFetch(`/api/my-space/conversations/${conv.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_archived: !conv.is_archived }),
    });
    await loadConversations();
    if (activeConv?.id === conv.id) {
      setActiveConv(null);
      setMessages([]);
    }
  };

  const handleDeleteConv = async (conv: PrivateConversation) => {
    await apiFetch(`/api/my-space/conversations/${conv.id}`, { method: 'DELETE' });
    const list = await loadConversations();
    if (activeConv?.id === conv.id) {
      if (list.length > 0) await loadConversationDetail(list[0].id);
      else {
        setActiveConv(null);
        setMessages([]);
      }
    }
    pushToast({ title: 'Conversation deleted', tone: 'info' });
  };

  const handleRenameSubmit = async (id: string) => {
    if (!renameText.trim()) {
      setRenamingId(null);
      return;
    }
    await apiFetch(`/api/my-space/conversations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: renameText.trim() }),
    });
    setRenamingId(null);
    await loadConversations();
    if (activeConv?.id === id) await loadConversationDetail(id);
  };

  const filteredConversations = conversations.filter((c) =>
    c.title.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  const starterPrompts = [
    'Help me narrow my Narrative Environments proposal topic around spatial memory and sensory thresholds.',
    'Generate 3 provocative research questions comparing participatory installations and quiet museum spaces.',
    'Suggest key theoretical concepts and precedents I should read before sharing my brief on Class Canvas.',
  ];

  return (
    <div className="h-[calc(100vh-3.5rem)] flex overflow-hidden">
      {/* Left: Private Chat History */}
      <aside className="hidden md:flex flex-col w-72 bg-white dark:bg-[#161B26] border-r border-[#E9ECF1] dark:border-[#262F42] shrink-0">
        <div className="p-3.5 space-y-2.5 border-b border-[#E9ECF1] dark:border-[#262F42]">
          <button
            type="button"
            onClick={() => handleNewChat()}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Private Chat</span>
          </button>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#969EAB] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search chats…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#F0F4F9] dark:bg-[#1E2536] text-[13px] placeholder-[#969EAB] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#F0F4F9] dark:bg-[#1E2536] text-[12px]">
            <button
              type="button"
              onClick={() => setShowArchived(false)}
              className={`py-1 rounded-md font-medium ${
                !showArchived ? 'bg-white dark:bg-[#161B26] text-[#202536] dark:text-[#F1F5F9] shadow-xs' : 'text-[#697386]'
              }`}
            >
              Active
            </button>
            <button
              type="button"
              onClick={() => setShowArchived(true)}
              className={`py-1 rounded-md font-medium ${
                showArchived ? 'bg-white dark:bg-[#161B26] text-[#202536] dark:text-[#F1F5F9] shadow-xs' : 'text-[#697386]'
              }`}
            >
              Archived
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredConversations.map((conv) => {
            const isActive = activeConv?.id === conv.id;
            return (
              <div
                key={conv.id}
                className={`group rounded-xl px-3 py-2.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#202536] dark:text-[#F1F5F9]'
                    : 'hover:bg-[#F8F9FB] dark:hover:bg-[#1E2536] text-[#697386] dark:text-[#94A3B8]'
                }`}
                onClick={() => {
                  loadConversationDetail(conv.id);
                  setSearchParams({ chat: conv.id });
                }}
              >
                {renamingId === conv.id ? (
                  <input
                    type="text"
                    autoFocus
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    onBlur={() => handleRenameSubmit(conv.id)}
                    onKeyDown={(e) => e.key === 'Enter' && handleRenameSubmit(conv.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full px-2 py-1 text-[13px] rounded bg-white dark:bg-[#161B26] border border-[#665CE6]"
                  />
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium truncate text-[#202536] dark:text-[#F1F5F9]">
                        {conv.is_pinned ? '📌 ' : ''}
                        {conv.title}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#969EAB]">
                      <span className="font-mono tabular-nums">{formatRelativeTime(conv.updated_at)}</span>
                      <div
                        className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(conv.id);
                            setRenameText(conv.title);
                          }}
                          className="p-1 hover:text-[#202536] dark:hover:text-white"
                          title="Rename"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePin(conv)}
                          className="p-1 hover:text-[#665CE6]"
                          title={conv.is_pinned ? 'Unpin' : 'Pin'}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchive(conv)}
                          className="p-1 hover:text-[#202536] dark:hover:text-white"
                          title={conv.is_archived ? 'Unarchive' : 'Archive'}
                        >
                          <Archive className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteConv(conv)}
                          className="p-1 hover:text-[#DC2626]"
                          title="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}

          {filteredConversations.length === 0 && (
            <div className="py-10 px-4 text-center text-[13px] text-[#969EAB]">
              No {showArchived ? 'archived' : 'active'} conversations found.
            </div>
          )}
        </div>
      </aside>

      {/* Center: Streaming Gemini-Inspired Private Chat */}
      <section className="flex-1 flex flex-col min-w-0 bg-[#F8F9FB] dark:bg-[#0E1117]">
        {/* Chat Sub-Header */}
        <div className="px-5 py-3 bg-white dark:bg-[#161B26] border-b border-[#E9ECF1] dark:border-[#262F42] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Lock className="w-4 h-4 text-[#665CE6] shrink-0" />
            <div className="min-w-0">
              <div className="text-[14px] font-semibold truncate">
                {activeConv?.title || 'Private AI Exploration'}
              </div>
              <div className="text-[11.5px] text-[#697386] dark:text-[#94A3B8]">
                Private by default · Never shared with classmates or staff unless you publish from My Box
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#F0F4F9] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42]">
              <ProviderLogo provider={selectedProvider} size={16} />
              <select
                aria-label="Choose AI provider and model"
                value={`${selectedProvider}::${selectedModel}`}
                onChange={(e) => {
                  const [prov, mod] = e.target.value.split('::');
                  setSelectedProvider(prov);
                  setSelectedModel(mod);
                }}
                className="bg-transparent text-[12.5px] font-medium text-[#202536] dark:text-[#F1F5F9] focus:outline-none max-w-[210px]"
              >
                {providerOptions.map((o) => (
                  <option key={`${o.provider}::${o.model}`} value={`${o.provider}::${o.model}`}>
                    {o.modelLabel} · {o.providerLabel}
                  </option>
                ))}
              </select>
            </div>

            <Link
              to="/app/settings?tab=providers"
              className="p-2 rounded-lg text-[#697386] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
              title="Manage AI Providers & Personal API Keys"
            >
              <Settings className="w-4 h-4" />
            </Link>

            <button
              type="button"
              onClick={() => setShowRightPanel((v) => !v)}
              className={`hidden xl:inline-flex p-2 rounded-lg transition-colors ${
                showRightPanel
                  ? 'bg-[#F1EEFF] text-[#665CE6] dark:bg-[#221D3D] dark:text-[#A59DFF]'
                  : 'text-[#697386] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]'
              }`}
              title="Toggle My Box context drawer"
            >
              <PanelRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.length === 0 && !streaming && (
              <div className="py-12 text-center space-y-5">
                <div className="flex justify-center">
                  <SaathiCubeLogo size={68} animated showOrbit />
                </div>
                <div>
                  <h2 className="text-[22px] font-bold">Start a private research conversation</h2>
                  <p className="mt-1.5 text-[14px] text-[#697386] dark:text-[#94A3B8] max-w-md mx-auto">
                    Unpack assignment briefs, test messy questions, and save the sharpest prompts or insights into My Box.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2.5 max-w-xl mx-auto pt-2 text-left">
                  {starterPrompts.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => sendMessage({ overrideText: p })}
                      className="p-3.5 rounded-xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] hover:border-[#665CE6]/50 text-[13.5px] text-[#202536] dark:text-[#F1F5F9] transition-colors"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant = !isUser && idx === messages.length - 1;
              return (
                <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[88%] ${
                      isUser
                        ? 'bg-[#F0F4F9] dark:bg-[#1E2536] text-[#202536] dark:text-[#F1F5F9] rounded-2xl rounded-br-md px-4 py-3'
                        : 'w-full'
                    }`}
                  >
                    {!isUser && (
                      <div className="flex items-center gap-2 mb-2 text-[12px] text-[#697386] dark:text-[#94A3B8]">
                        <ProviderLogo provider={msg.provider || selectedProvider} size={15} />
                        <span className="font-medium text-[#202536] dark:text-[#F1F5F9]">Saathi AI</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px]">{msg.model || selectedModel}</span>
                      </div>
                    )}

                    <div className="saathi-prose text-[14.5px] leading-relaxed">
                      {isUser ? <p className="whitespace-pre-wrap">{msg.content}</p> : <ReactMarkdown>{msg.content}</ReactMarkdown>}
                    </div>

                    {msg.flag_reason && (
                      <div className="mt-2 text-[12px] text-[#D97706] bg-[#FFF3E9] dark:bg-[#332318] px-3 py-1.5 rounded-lg">
                        Notice: {msg.flag_reason}
                      </div>
                    )}

                    {/* Message Actions */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[#697386] dark:text-[#94A3B8]">
                      <button
                        type="button"
                        onClick={() => handleSaveToMyBox(msg)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-white dark:hover:bg-[#161B26] hover:text-[#665CE6] transition-colors"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>Save to My Box</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(msg.content);
                          setCopiedId(msg.id);
                          window.setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white dark:hover:bg-[#161B26] transition-colors"
                      >
                        {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>

                      {!isUser && (
                        <>
                          {isLastAssistant && (
                            <button
                              type="button"
                              disabled={streaming}
                              onClick={() => sendMessage({ regenerate: true })}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white dark:hover:bg-[#161B26] transition-colors"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Regenerate</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg, 'up')}
                            className={`p-1.5 rounded-lg hover:bg-white dark:hover:bg-[#161B26] ${
                              feedbackGiven[msg.id] === 'up' ? 'text-[#16A34A]' : ''
                            }`}
                            title="Helpful response"
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFeedback(msg, 'down')}
                            className={`p-1.5 rounded-lg hover:bg-white dark:hover:bg-[#161B26] ${
                              feedbackGiven[msg.id] === 'down' ? 'text-[#DC2626]' : ''
                            }`}
                            title="Needs improvement"
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleFlagMessage(msg)}
                            className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-[#161B26] hover:text-[#D97706]"
                            title="Flag response"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {streaming && (
              <div className="w-full">
                <div className="flex items-center gap-2 mb-2 text-[12px] text-[#665CE6] dark:text-[#A59DFF]">
                  <ProviderLogo provider={selectedProvider} size={15} />
                  <span className="font-medium">Saathi AI is thinking…</span>
                </div>
                <div className="saathi-prose text-[14.5px] leading-relaxed">
                  {streamingText ? <ReactMarkdown>{streamingText}</ReactMarkdown> : <span className="text-[#969EAB]">Streaming response…</span>}
                </div>
              </div>
            )}

            {streamError && (
              <div className="p-4 rounded-xl bg-[#FFF0F6] dark:bg-[#331928] border border-[#FCA5A5]/40 text-[#DC2626] dark:text-[#FCA5A5] text-[13.5px]">
                <div className="font-semibold">AI Provider Error</div>
                <p className="mt-1">{streamError}</p>
                <Link to="/app/settings?tab=providers" className="inline-block mt-2 underline text-[12.5px]">
                  Check AI Providers & API Keys in Settings
                </Link>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Gemini-Style Floating Composer */}
        <div className="px-4 sm:px-8 pb-5 pt-2">
          <div className="max-w-3xl mx-auto bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] focus-within:border-[#665CE6] shadow-xs p-3">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder="Ask a research question, test an angle, or unpack your studio brief…"
              className="w-full resize-none bg-transparent text-[14.5px] text-[#202536] dark:text-[#F1F5F9] placeholder-[#969EAB] focus:outline-none px-1.5"
            />
            <div className="mt-2 flex items-center justify-between gap-2 px-1">
              <div className="text-[11.5px] text-[#969EAB] truncate">
                Using <span className="font-medium text-[#697386] dark:text-[#94A3B8]">{selectedModel}</span> · Shift+Enter for new line
              </div>
              <button
                type="button"
                disabled={streaming || !input.trim()}
                onClick={() => sendMessage()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#665CE6] text-white text-[13px] font-medium hover:bg-[#554BD4] disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Right Contextual Panel: Saved My Box Items from this chat */}
      {showRightPanel && (
        <aside className="hidden xl:flex flex-col w-72 bg-white dark:bg-[#161B26] border-l border-[#E9ECF1] dark:border-[#262F42] p-4 overflow-y-auto shrink-0">
          <div className="text-[13px] font-semibold">Saved from this chat</div>
          <p className="mt-1 text-[12px] text-[#697386] dark:text-[#94A3B8]">
            Click "Save to My Box" on any prompt or AI reply to curate material for your Class Canvas.
          </p>

          <div className="mt-4 space-y-2.5 flex-1">
            {savedItems.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42]"
              >
                <div className="text-[11px] font-medium text-[#665CE6] dark:text-[#A59DFF] capitalize">{item.type}</div>
                <div className="mt-0.5 text-[13px] font-semibold line-clamp-2">{item.title}</div>
                <p className="mt-1 text-[12px] text-[#697386] dark:text-[#94A3B8] line-clamp-3">{item.content}</p>
              </div>
            ))}
            {savedItems.length === 0 && (
              <div className="p-4 rounded-xl border border-dashed border-[#E9ECF1] dark:border-[#262F42] text-center text-[12.5px] text-[#969EAB]">
                Nothing saved from this conversation yet.
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate('/app/my-box')}
            className="mt-4 w-full py-2 px-3 rounded-xl bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF] text-[13px] font-medium hover:opacity-90 transition-opacity"
          >
            Open My Box & Share →
          </button>
        </aside>
      )}
    </div>
  );
};
