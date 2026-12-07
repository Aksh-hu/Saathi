import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Lock,
  MessageSquare,
  Plus,
  Search,
  Share2,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, formatRelativeTime } from '../lib/api';
import { LearningGoal, MyBoxItem, MyBoxItemType } from '../types';

const ITEM_TYPES: Array<{ id: 'all' | MyBoxItemType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'prompt', label: 'Prompts' },
  { id: 'response', label: 'AI Responses' },
  { id: 'note', label: 'Notes' },
  { id: 'question', label: 'Questions' },
  { id: 'resource', label: 'Resources' },
  { id: 'reference', label: 'References' },
];

export const MyBoxPage: React.FC = () => {
  const { courses, pushToast, showSuggestion } = useApp();
  const navigate = useNavigate();

  const [items, setItems] = useState<MyBoxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'all' | MyBoxItemType>('all');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create / Edit item modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MyBoxItem | null>(null);
  const [formType, setFormType] = useState<MyBoxItemType>('note');
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formTags, setFormTags] = useState('');
  const [formUrl, setFormUrl] = useState('');

  // Share to Class Canvas preview modal
  const [shareOpen, setShareOpen] = useState(false);
  const [shareCourseId, setShareCourseId] = useState(courses[0]?.id || 'course_narrative');
  const [shareTitle, setShareTitle] = useState('');
  const [shareExplanation, setShareExplanation] = useState('');
  const [shareTags, setShareTags] = useState<string[]>(['spatial-memory', 'exhibition-design']);
  const [shareTagInput, setShareTagInput] = useState('');
  const [shareGoalId, setShareGoalId] = useState('');
  const [courseGoals, setCourseGoals] = useState<LearningGoal[]>([]);
  const [suggestingTags, setSuggestingTags] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const loadItems = async () => {
    try {
      const res = await apiFetch<{ items: MyBoxItem[] }>('/api/my-box');
      setItems(res.items || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, []);

  useEffect(() => {
    if (!shareOpen || !shareCourseId) return;
    apiFetch<{ learningGoals: LearningGoal[] }>(`/api/courses/${shareCourseId}`)
      .then((d) => setCourseGoals(d.learningGoals || []))
      .catch(() => setCourseGoals([]));
  }, [shareOpen, shareCourseId]);

  const openEditor = (item?: MyBoxItem) => {
    if (item) {
      setEditingItem(item);
      setFormType(item.type);
      setFormTitle(item.title);
      setFormContent(item.content);
      setFormTags(item.tags.join(', '));
      setFormUrl(item.url || '');
    } else {
      setEditingItem(null);
      setFormType('note');
      setFormTitle('');
      setFormContent('');
      setFormTags('');
      setFormUrl('');
    }
    setEditorOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const tags = formTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    try {
      if (editingItem) {
        await apiFetch(`/api/my-box/${editingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            type: formType,
            title: formTitle,
            content: formContent,
            tags,
            url: formUrl,
          }),
        });
        pushToast({ title: 'My Box item updated', tone: 'success' });
      } else {
        await apiFetch('/api/my-box', {
          method: 'POST',
          body: JSON.stringify({
            type: formType,
            title: formTitle,
            content: formContent,
            tags,
            url: formUrl,
            courseId: courses[0]?.id || 'course_narrative',
          }),
        });
        pushToast({ title: 'Added to My Box', tone: 'success' });
      }
      setEditorOpen(false);
      await loadItems();
    } catch (err: any) {
      pushToast({ title: 'Save failed', description: err.message, tone: 'error' });
    }
  };

  const handleToggleFav = async (item: MyBoxItem) => {
    await apiFetch(`/api/my-box/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_favourite: !item.is_favourite }),
    });
    await loadItems();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/my-box/${id}`, { method: 'DELETE' });
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    await loadItems();
    pushToast({ title: 'Removed from My Box', tone: 'info' });
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openShareModal = (overrideItems?: MyBoxItem[]) => {
    const chosen = overrideItems || items.filter((i) => selectedIds.includes(i.id));
    if (chosen.length === 0) return;
    setSelectedIds(chosen.map((c) => c.id));
    setShareCourseId(courses[0]?.id || 'course_narrative');
    setShareTitle(chosen[0].title.replace(/^Prompt:\s*/i, '').replace(/^AI Insight:\s*/i, ''));
    setShareExplanation(
      'Sharing the context and prompts that helped me clarify my research direction. Would love to hear if classmates are exploring overlapping angles or precedents!'
    );
    const mergedTags = Array.from(new Set(chosen.flatMap((c) => c.tags))).slice(0, 6);
    setShareTags(mergedTags.length > 0 ? mergedTags : ['spatial-memory', 'exhibition-design']);
    setShareOpen(true);
  };

  const selectedItems = items.filter((i) => selectedIds.includes(i.id));
  const previewPrompt = selectedItems.find((i) => i.type === 'prompt')?.content || '';
  const previewResponse =
    selectedItems.find((i) => i.type === 'response' || i.type === 'context' || i.type === 'note')?.content ||
    selectedItems[0]?.content ||
    '';

  const handleSuggestTags = async () => {
    setSuggestingTags(true);
    try {
      const res = await apiFetch<{ tags: string[] }>(`/api/courses/${shareCourseId}/suggest-tags`, {
        method: 'POST',
        body: JSON.stringify({
          title: shareTitle,
          content: `${shareExplanation}\n${previewPrompt}\n${previewResponse}`,
        }),
      });
      if (res.tags?.length) {
        setShareTags((prev) => Array.from(new Set([...prev, ...res.tags])).slice(0, 8));
        pushToast({ title: 'AI suggested tags added for your review', tone: 'info' });
      }
    } finally {
      setSuggestingTags(false);
    }
  };

  const handlePublishToCanvas = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    try {
      const resources = selectedItems
        .filter((i) => i.url)
        .map((i) => ({ title: i.title, url: i.url }));

      const res = await apiFetch<{ id: string; suggestions: any[] }>(`/api/courses/${shareCourseId}/posts`, {
        method: 'POST',
        body: JSON.stringify({
          title: shareTitle,
          content: shareExplanation,
          postType: previewPrompt ? 'ai_context' : 'idea',
          excerptPrompt: previewPrompt,
          excerptResponse: previewResponse,
          tags: shareTags,
          learningGoalId: shareGoalId || null,
          resources,
          visibility: 'course',
        }),
      });

      setShareOpen(false);
      setSelectedIds([]);
      pushToast({
        title: 'Published to Class Canvas',
        description:
          res.suggestions?.length > 0
            ? `Found ${res.suggestions.length} classmate(s) exploring a related topic!`
            : 'Your selected context is now visible to your course.',
        tone: 'success',
      });
      if (res.suggestions && res.suggestions.length > 0) {
        showSuggestion(res.suggestions[0]);
      }
      navigate(`/app/courses/${shareCourseId}`);
    } catch (err: any) {
      pushToast({ title: 'Could not publish', description: err.message, tone: 'error' });
    } finally {
      setPublishing(false);
    }
  };

  const filtered = items.filter((item) => {
    if (filterType !== 'all' && item.type !== filterType) return false;
    if (onlyFavs && !item.is_favourite) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#665CE6] dark:text-[#A59DFF]">
            <Lock className="w-3.5 h-3.5" />
            <span>Private Personal Library</span>
          </div>
          <h1 className="mt-1 text-[26px] font-bold tracking-tight">My Box</h1>
          <p className="mt-1 text-[14px] text-[#697386] dark:text-[#94A3B8]">
            Organize saved prompts, AI responses, questions, and references. Select items to preview and share onto your Class Canvas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => openShareModal()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4] transition-colors whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              <span>Share Selected ({selectedIds.length}) to Class Canvas</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openEditor()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px] font-medium hover:border-[#665CE6]/40 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#665CE6]" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] overflow-x-auto">
          {ITEM_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterType(t.id)}
              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                filterType === t.id
                  ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF]'
                  : 'text-[#697386] dark:text-[#94A3B8] hover:text-[#202536]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-[#969EAB] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search My Box…"
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13px] focus:outline-none focus:border-[#665CE6]"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyFavs((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[13px] font-medium transition-colors whitespace-nowrap ${
              onlyFavs
                ? 'bg-[#FFF3E9] dark:bg-[#332318] border-[#FDBA74] text-[#D97706]'
                : 'bg-white dark:bg-[#161B26] border-[#E9ECF1] dark:border-[#262F42] text-[#697386]'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>Favourites</span>
          </button>
        </div>
      </div>

      {/* Items Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-44 rounded-2xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] animate-pulse" />
          <div className="h-44 rounded-2xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] animate-pulse" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-12 text-center">
          <h2 className="text-[16px] font-semibold">No saved items match this filter</h2>
          <p className="mt-1 text-[13.5px] text-[#697386] dark:text-[#94A3B8]">
            Save prompts or responses from My Space, or add your own research notes directly.
          </p>
          <button
            type="button"
            onClick={() => openEditor()}
            className="mt-4 px-4 py-2 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4]"
          >
            Add First Item
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <div
                key={item.id}
                className={`bg-white dark:bg-[#161B26] rounded-2xl border p-5 flex flex-col justify-between transition-colors ${
                  isSelected
                    ? 'border-[#665CE6] ring-1 ring-[#665CE6]/25'
                    : 'border-[#E9ECF1] dark:border-[#262F42]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex items-center gap-2.5 cursor-pointer text-[12px] text-[#697386] dark:text-[#94A3B8]">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(item.id)}
                        className="rounded border-[#CBD5E1] text-[#665CE6]"
                      />
                      <span className="capitalize font-medium text-[#665CE6] dark:text-[#A59DFF]">{item.type}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatRelativeTime(item.updated_at)}</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => handleToggleFav(item)}
                      className={`p-1 rounded-md transition-colors ${
                        item.is_favourite ? 'text-[#F59E0B]' : 'text-[#969EAB] hover:text-[#F59E0B]'
                      }`}
                      aria-label="Toggle favourite"
                    >
                      <Star className={`w-4 h-4 ${item.is_favourite ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <h3 className="mt-2.5 text-[15.5px] font-semibold leading-snug">{item.title}</h3>
                  <p className="mt-2 text-[13.5px] text-[#697386] dark:text-[#94A3B8] whitespace-pre-wrap line-clamp-4 leading-relaxed">
                    {item.content}
                  </p>

                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-[12.5px] text-[#665CE6] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span className="truncate max-w-xs">{item.url}</span>
                    </a>
                  )}

                  {item.tags.length > 0 && (
                    <div className="mt-3 text-[12px] text-[#697386] dark:text-[#94A3B8]">
                      {item.tags.map((t) => `#${t}`).join(' · ')}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="mt-4 pt-3 border-t border-[#E9ECF1] dark:border-[#262F42] flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openShareModal([item])}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF] font-medium hover:opacity-90"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share to Canvas</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/app/my-space?prompt=${encodeURIComponent(item.content)}`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[#697386] dark:text-[#94A3B8] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Reuse in AI</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 text-[#969EAB]">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(item.content);
                        setCopiedId(item.id);
                        window.setTimeout(() => setCopiedId(null), 1500);
                      }}
                      className="p-1.5 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536] hover:text-[#202536]"
                      title="Copy"
                    >
                      {copiedId === item.id ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor(item)}
                      className="p-1.5 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536] hover:text-[#202536]"
                      title="Edit"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 rounded-lg hover:bg-[#FFF0F6] dark:hover:bg-[#331928] hover:text-[#DC2626]"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]"
          onClick={() => setEditorOpen(false)}
        >
          <form
            onSubmit={handleSaveItem}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold">{editingItem ? 'Edit My Box Item' : 'Add to My Box'}</h2>
              <button type="button" onClick={() => setEditorOpen(false)} className="text-[#969EAB]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-[#697386] mb-1">Type</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as MyBoxItemType)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
                >
                  <option value="prompt">Prompt</option>
                  <option value="response">AI Response</option>
                  <option value="note">Research Note</option>
                  <option value="context">Context</option>
                  <option value="question">Question</option>
                  <option value="resource">Useful Resource</option>
                  <option value="reference">Reference</option>
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#697386] mb-1">Tags (comma separated)</label>
                <input
                  type="text"
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  placeholder="spatial-memory, soundscapes"
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Title</label>
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Give this research note a clear title"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Content</label>
              <textarea
                rows={5}
                required
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                placeholder="Paste a prompt, response excerpt, or your own notes…"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Reference URL (optional)</label>
              <input
                type="url"
                value={formUrl}
                onChange={(e) => setFormUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-4 py-2 rounded-xl text-[13.5px] text-[#697386] hover:bg-[#F0F4F9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4]"
              >
                Save to My Box
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Controlled Share to Class Canvas Preview Modal */}
      {shareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
          onClick={() => setShareOpen(false)}
        >
          <form
            onSubmit={handlePublishToCanvas}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[19px] font-bold">Preview & Share to Class Canvas</h2>
                <p className="text-[13px] text-[#697386] dark:text-[#94A3B8] mt-0.5">
                  Only the material previewed below will be published to your course. Your remaining private chats stay private.
                </p>
              </div>
              <button type="button" onClick={() => setShareOpen(false)} className="text-[#969EAB]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-[#697386] mb-1">Course Canvas</label>
                <select
                  value={shareCourseId}
                  onChange={(e) => setShareCourseId(e.target.value)}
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
                <label className="block text-[12px] font-medium text-[#697386] mb-1">Learning Goal (optional)</label>
                <select
                  value={shareGoalId}
                  onChange={(e) => setShareGoalId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
                >
                  <option value="">None selected</option>
                  {courseGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Post Title</label>
              <input
                type="text"
                required
                value={shareTitle}
                onChange={(e) => setShareTitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Your Explanation / Question for Classmates</label>
              <textarea
                rows={3}
                required
                value={shareExplanation}
                onChange={(e) => setShareExplanation(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
              />
            </div>

            {/* Interactive Tags with reviewable AI Tag Suggestion */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[12px] font-medium text-[#697386]">Topic Tags (used to match related classmates)</label>
                <button
                  type="button"
                  disabled={suggestingTags}
                  onClick={handleSuggestTags}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#665CE6] hover:underline"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{suggestingTags ? 'Suggesting…' : 'Suggest tags with AI'}</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                {shareTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setShareTags((prev) => prev.filter((t) => t !== tag))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF] text-[12px] font-medium"
                  >
                    <span>#{tag}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={shareTagInput}
                  onChange={(e) => setShareTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const clean = shareTagInput.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
                      if (clean && !shareTags.includes(clean)) setShareTags((p) => [...p, clean]);
                      setShareTagInput('');
                    }
                  }}
                  placeholder="Add a tag and press Enter (e.g. sensory-narrative)"
                  className="flex-1 px-3 py-1.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                />
              </div>
            </div>

            {/* Exact Excerpt Preview */}
            <div className="p-4 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] space-y-2.5">
              <div className="text-[11.5px] font-semibold text-[#665CE6] dark:text-[#A59DFF]">
                Exact Selected Material Preview
              </div>
              {previewPrompt && (
                <div>
                  <div className="text-[11px] text-[#969EAB]">Shared Prompt</div>
                  <p className="text-[13px] mt-0.5">{previewPrompt}</p>
                </div>
              )}
              {previewResponse && (
                <div>
                  <div className="text-[11px] text-[#969EAB]">Shared Context / Excerpt</div>
                  <p className="text-[13px] mt-0.5 whitespace-pre-wrap line-clamp-5 text-[#697386] dark:text-[#94A3B8]">
                    {previewResponse}
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="px-4 py-2 rounded-xl text-[13.5px] text-[#697386] hover:bg-[#F0F4F9]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={publishing}
                className="px-5 py-2 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4] disabled:opacity-60"
              >
                {publishing ? 'Publishing & Matching…' : 'Confirm & Publish to Class Canvas'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
