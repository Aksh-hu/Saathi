import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  AtSign,
  Edit3,
  ExternalLink,
  Flag,
  Link2,
  MessageSquare,
  Plus,
  Send,
  ThumbsUp,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, formatRelativeTime, getInitials } from '../lib/api';
import { CoursePost, ResourceLink, SharedBoxSummary, ThreadComment } from '../types';

interface SimpleMember {
  id: string;
  student_id: string;
  display_name: string;
  avatar_color: string;
}

export const ThreadDetailPage: React.FC = () => {
  const { courseId = 'course_narrative', postId = '' } = useParams();
  const navigate = useNavigate();
  const { user, joinWsRoom, leaveWsRoom, subscribeWs, pushToast } = useApp();

  const [post, setPost] = useState<CoursePost | null>(null);
  const [comments, setComments] = useState<ThreadComment[]>([]);
  const [members, setMembers] = useState<SimpleMember[]>([]);
  const [linkedBoxes, setLinkedBoxes] = useState<SharedBoxSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [replyText, setReplyText] = useState('');
  const [replyParentId, setReplyParentId] = useState<string | null>(null);
  const [replyResources, setReplyResources] = useState<ResourceLink[]>([]);
  const [showResourceInputs, setShowResourceInputs] = useState(false);
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // @mention autocomplete
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);

  // Inline comment edit
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');

  // Create Shared Box Modal
  const [sharedModalOpen, setSharedModalOpen] = useState(false);
  const [boxName, setBoxName] = useState('');
  const [boxPurpose, setBoxPurpose] = useState('');
  const [inviteIds, setInviteIds] = useState<string[]>([]);
  const [creatingBox, setCreatingBox] = useState(false);

  const loadThread = useCallback(async () => {
    try {
      const data = await apiFetch<{
        post: CoursePost;
        comments: ThreadComment[];
        members: SimpleMember[];
        linkedSharedBoxes: SharedBoxSummary[];
      }>(`/api/courses/${courseId}/posts/${postId}`);
      setPost(data.post);
      setComments(data.comments || []);
      setMembers(data.members || []);
      setLinkedBoxes(data.linkedSharedBoxes || []);
    } catch (err: any) {
      pushToast({ title: 'Could not load discussion', description: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [courseId, postId, pushToast]);

  useEffect(() => {
    loadThread();
    joinWsRoom('course', courseId);
    const unsub = subscribeWs((event, payload) => {
      if (event === 'comment:created' && payload?.postId === postId) {
        setComments((prev) =>
          prev.some((c) => c.id === payload.comment.id) ? prev : [...prev, payload.comment]
        );
      }
    });
    return () => {
      leaveWsRoom('course', courseId);
      unsub();
    };
  }, [courseId, postId, loadThread, joinWsRoom, leaveWsRoom, subscribeWs]);

  const handleReplyInputChange = (val: string) => {
    setReplyText(val);
    const match = val.match(/@([a-zA-Z0-9._-]*)$/);
    if (match) setMentionQuery(match[1].toLowerCase());
    else setMentionQuery(null);
  };

  const insertMention = (member: SimpleMember) => {
    const replaced = replyText.replace(/@([a-zA-Z0-9._-]*)$/, `@${member.student_id} `);
    setReplyText(replaced.includes(`@${member.student_id}`) ? replaced : `${replyText} @${member.student_id} `);
    setMentionQuery(null);
  };

  const handlePostReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ comment: ThreadComment }>(
        `/api/courses/${courseId}/posts/${postId}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({
            content: replyText,
            parentId: replyParentId,
            resources: replyResources,
          }),
        }
      );
      setComments((prev) => (prev.some((c) => c.id === res.comment.id) ? prev : [...prev, res.comment]));
      setReplyText('');
      setReplyParentId(null);
      setReplyResources([]);
      setShowResourceInputs(false);
      pushToast({ title: 'Reply posted', tone: 'success' });
    } catch (err: any) {
      pushToast({ title: 'Could not post reply', description: err.message, tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostHelpful = async () => {
    if (!post) return;
    const res = await apiFetch<{ helpful_count: number; user_marked_helpful: boolean }>(
      `/api/courses/${courseId}/posts/${post.id}/helpful`,
      { method: 'POST' }
    );
    setPost({ ...post, helpful_count: res.helpful_count, user_marked_helpful: res.user_marked_helpful });
  };

  const handleCommentHelpful = async (commentId: string) => {
    const res = await apiFetch<{ helpful_count: number; user_marked_helpful: boolean }>(
      `/api/comments/${commentId}/helpful`,
      { method: 'POST' }
    );
    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? { ...c, helpful_count: res.helpful_count, user_marked_helpful: res.user_marked_helpful }
          : c
      )
    );
  };

  const handleSaveCommentEdit = async (commentId: string) => {
    if (!editingCommentText.trim()) return;
    await apiFetch(`/api/comments/${commentId}`, {
      method: 'PATCH',
      body: JSON.stringify({ content: editingCommentText }),
    });
    setComments((prev) =>
      prev.map((c) => (c.id === commentId ? { ...c, content: editingCommentText } : c))
    );
    setEditingCommentId(null);
  };

  const handleDeleteComment = async (commentId: string) => {
    await apiFetch(`/api/comments/${commentId}`, { method: 'DELETE' });
    setComments((prev) => prev.filter((c) => c.id !== commentId));
    pushToast({ title: 'Comment deleted', tone: 'info' });
  };

  const openSharedBoxModal = () => {
    if (!post) return;
    setBoxName(`${post.title.slice(0, 42)} · Shared Lab`);
    setBoxPurpose(`Continuing our Class Canvas discussion on "${post.title}" with live AI synthesis and shared whiteboard.`);
    const participantSet = new Set<string>();
    if (post.author_id !== user?.id) participantSet.add(post.author_id);
    for (const c of comments) {
      if (c.author_id !== user?.id) participantSet.add(c.author_id);
    }
    setInviteIds(Array.from(participantSet));
    setSharedModalOpen(true);
  };

  const handleCreateSharedBox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boxName.trim()) return;
    setCreatingBox(true);
    try {
      const res = await apiFetch<{ id: string }>('/api/shared-boxes', {
        method: 'POST',
        body: JSON.stringify({
          courseId,
          sourcePostId: postId,
          name: boxName,
          purpose: boxPurpose,
          inviteUserIds: inviteIds,
        }),
      });
      setSharedModalOpen(false);
      pushToast({ title: 'Shared Box created', description: 'Classmates invited to collaborate live.', tone: 'success' });
      navigate(`/app/shared-boxes/${res.id}`);
    } catch (err: any) {
      pushToast({ title: 'Could not create Shared Box', description: err.message, tone: 'error' });
    } finally {
      setCreatingBox(false);
    }
  };

  const renderCommentTree = (parentId: string | null, depth = 0) => {
    const branch = comments.filter((c) => (c.parent_id || null) === parentId);
    return branch.map((c) => (
      <div key={c.id} className={depth > 0 ? 'ml-6 sm:ml-10 pl-4 border-l border-[#E9ECF1] dark:border-[#262F42] mt-3' : 'mt-4'}>
        <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-semibold shrink-0"
                style={{ backgroundColor: c.author_avatar_color }}
              >
                {getInitials(c.author_name)}
              </div>
              <div>
                <span className="text-[13.5px] font-semibold">{c.author_name}</span>{' '}
                <span className="text-[12px] font-mono text-[#969EAB]">@{c.author_student_id}</span>
                <span className="text-[12px] text-[#969EAB]"> · {formatRelativeTime(c.created_at)}</span>
              </div>
            </div>

            <div className="flex items-center gap-1 text-[#969EAB]">
              {c.author_id === user?.id && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCommentId(c.id);
                      setEditingCommentText(c.content);
                    }}
                    className="p-1 hover:text-[#202536] dark:hover:text-white"
                    title="Edit reply"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteComment(c.id)}
                    className="p-1 hover:text-[#DC2626]"
                    title="Delete reply"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={async () => {
                  await apiFetch('/api/reports', {
                    method: 'POST',
                    body: JSON.stringify({
                      courseId,
                      targetType: 'comment',
                      targetId: c.id,
                      reason: 'Reported comment in thread',
                    }),
                  });
                  pushToast({ title: 'Reply reported for facilitator review', tone: 'info' });
                }}
                className="p-1 hover:text-[#D97706]"
                title="Report reply"
              >
                <Flag className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {editingCommentId === c.id ? (
            <div className="space-y-2">
              <textarea
                rows={3}
                value={editingCommentText}
                onChange={(e) => setEditingCommentText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#665CE6] text-[13.5px]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveCommentEdit(c.id)}
                  className="px-3 py-1 rounded-lg bg-[#665CE6] text-white text-[12px] font-medium"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingCommentId(null)}
                  className="px-3 py-1 rounded-lg text-[12px] text-[#697386]"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[14px] text-[#202536] dark:text-[#F1F5F9] leading-relaxed whitespace-pre-wrap">
              {c.content}
            </p>
          )}

          {c.resources.length > 0 && (
            <div className="p-3 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] space-y-1.5">
              <div className="text-[11px] font-semibold text-[#665CE6] dark:text-[#A59DFF]">
                Shared Research Articles ({c.resources.length})
              </div>
              {c.resources.map((r, idx) => (
                <a
                  key={idx}
                  href={r.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-[13px] text-[#202536] dark:text-[#F1F5F9] hover:text-[#665CE6] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#665CE6] shrink-0" />
                  <span className="truncate">{r.title}</span>
                </a>
              ))}
            </div>
          )}

          <div className="flex items-center gap-3 pt-1 text-[12.5px]">
            <button
              type="button"
              onClick={() => handleCommentHelpful(c.id)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg transition-colors tabular-nums ${
                c.user_marked_helpful
                  ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] font-medium'
                  : 'text-[#697386] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>Helpful ({c.helpful_count})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setReplyParentId(c.id);
                setReplyText(`@${c.author_student_id} `);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[#697386] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Reply</span>
            </button>
          </div>
        </div>
        {renderCommentTree(c.id, depth + 1)}
      </div>
    ));
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-8">
        <div className="h-56 rounded-2xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] animate-pulse" />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-12 text-center">
        <p className="text-[#697386]">Discussion post not found.</p>
        <Link to={`/app/courses/${courseId}`} className="text-[#665CE6] underline mt-2 inline-block">
          Back to Class Canvas
        </Link>
      </div>
    );
  }

  const matchingMentionMembers =
    mentionQuery !== null
      ? members.filter(
          (m) =>
            m.student_id.toLowerCase().includes(mentionQuery) ||
            m.display_name.toLowerCase().includes(mentionQuery)
        )
      : [];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Back & Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/app/courses/${courseId}`}
          className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#697386] hover:text-[#202536] dark:hover:text-[#F1F5F9]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to {post.course_title || 'Class Canvas'}</span>
        </Link>

        <button
          type="button"
          onClick={openSharedBoxModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4] transition-colors whitespace-nowrap"
        >
          <Users className="w-4 h-4" />
          <span>Start Shared Box from Thread</span>
        </button>
      </div>

      {/* Original Post */}
      <article className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
            style={{ backgroundColor: post.author_avatar_color }}
          >
            {getInitials(post.author_name)}
          </div>
          <div>
            <div className="text-[14.5px] font-semibold">
              {post.author_name}{' '}
              <span className="font-mono text-[12px] font-normal text-[#969EAB]">@{post.author_student_id}</span>
            </div>
            <div className="text-[12px] text-[#697386] dark:text-[#94A3B8]">
              {post.post_type.replace('_', ' ')} · {formatRelativeTime(post.created_at)}
              {post.learning_goal_title ? ` · Learning Goal: ${post.learning_goal_title}` : ''}
            </div>
          </div>
        </div>

        <h1 className="text-[22px] font-bold tracking-tight">{post.title}</h1>
        <p className="text-[15px] text-[#202536] dark:text-[#F1F5F9] leading-relaxed whitespace-pre-wrap">
          {post.content}
        </p>

        {(post.excerpt_prompt || post.excerpt_response) && (
          <div className="p-4 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] space-y-3 text-[13.5px]">
            {post.excerpt_prompt && (
              <div>
                <div className="text-[11.5px] font-semibold text-[#665CE6] dark:text-[#A59DFF]">Shared Prompt</div>
                <p className="mt-1">{post.excerpt_prompt}</p>
              </div>
            )}
            {post.excerpt_response && (
              <div>
                <div className="text-[11.5px] font-semibold text-[#969EAB]">Selected AI Context</div>
                <p className="mt-1 text-[#697386] dark:text-[#94A3B8] whitespace-pre-wrap">{post.excerpt_response}</p>
              </div>
            )}
          </div>
        )}

        {post.resources.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[12px] font-semibold text-[#697386]">Attached References</div>
            {post.resources.map((r, i) => (
              <a
                key={i}
                href={r.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 text-[13.5px] text-[#665CE6] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                <span>{r.title}</span>
              </a>
            ))}
          </div>
        )}

        {post.tags.length > 0 && (
          <div className="text-[13px] text-[#665CE6] dark:text-[#A59DFF]">
            {post.tags.map((t) => `#${t}`).join(' · ')}
          </div>
        )}

        <div className="pt-3 border-t border-[#E9ECF1] dark:border-[#262F42] flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handlePostHelpful}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[13px] font-medium transition-colors tabular-nums ${
              post.user_marked_helpful
                ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6]'
                : 'bg-[#F0F4F9] dark:bg-[#1E2536] text-[#697386]'
            }`}
          >
            <ThumbsUp className="w-4 h-4" />
            <span>Helpful ({post.helpful_count})</span>
          </button>

          {linkedBoxes.length > 0 && (
            <div className="flex items-center gap-2">
              {linkedBoxes.map((b) => (
                <Link
                  key={b.id}
                  to={`/app/shared-boxes/${b.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EAF9F8] dark:bg-[#122B2C] text-[#0F766E] dark:text-[#5EEAD4] text-[12.5px] font-medium"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Open Shared Box: {b.name}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </article>

      {/* Reply Composer with @Mentions & Multi-Article Resource Sharing */}
      <form
        onSubmit={handlePostReply}
        className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 space-y-3 relative"
      >
        <div className="flex items-center justify-between">
          <div className="text-[14px] font-semibold">
            {replyParentId ? 'Replying to a comment' : 'Join the discussion'}
          </div>
          {replyParentId && (
            <button
              type="button"
              onClick={() => setReplyParentId(null)}
              className="text-[12px] text-[#697386] hover:text-[#202536]"
            >
              Cancel nested reply
            </button>
          )}
        </div>

        <div className="relative">
          <textarea
            rows={3}
            value={replyText}
            onChange={(e) => handleReplyInputChange(e.target.value)}
            placeholder="Share a fresh angle, ask a question, or type @ to mention a classmate (e.g. @alex.c)…"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px] focus:outline-none focus:border-[#665CE6]"
          />

          {/* @Mention Autocomplete Dropdown */}
          {mentionQuery !== null && matchingMentionMembers.length > 0 && (
            <div className="absolute left-0 bottom-full mb-1.5 w-64 bg-white dark:bg-[#161B26] rounded-xl border border-[#E9ECF1] dark:border-[#262F42] shadow-xl p-1.5 z-20">
              {matchingMentionMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => insertMention(m)}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536] text-left text-[13px]"
                >
                  <span
                    className="w-5 h-5 rounded-full text-white text-[10px] font-semibold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: m.avatar_color }}
                  >
                    {getInitials(m.display_name)}
                  </span>
                  <span className="font-medium truncate">{m.display_name}</span>
                  <span className="font-mono text-[11px] text-[#969EAB] ml-auto">@{m.student_id}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Attach Research Articles */}
        {showResourceInputs && (
          <div className="p-3.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] space-y-2.5">
            <div className="text-[12px] font-semibold text-[#697386]">Attach Research Articles or Links</div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                placeholder="Article title (e.g. Listening Benches in Archives)"
                className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
              />
              <input
                type="url"
                value={resUrl}
                onChange={(e) => setResUrl(e.target.value)}
                placeholder="https://..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (resTitle.trim() && resUrl.trim()) {
                    setReplyResources((p) => [...p, { title: resTitle.trim(), url: resUrl.trim() }]);
                    setResTitle('');
                    setResUrl('');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-[#665CE6] text-white text-[12.5px] font-medium whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 inline mr-1" />
                Add
              </button>
            </div>
            {replyResources.length > 0 && (
              <div className="space-y-1 pt-1">
                {replyResources.map((r, i) => (
                  <div key={i} className="flex items-center justify-between text-[12.5px] text-[#665CE6]">
                    <span className="truncate">{r.title}</span>
                    <button
                      type="button"
                      onClick={() => setReplyResources((p) => p.filter((_, idx) => idx !== i))}
                      className="text-[#969EAB] hover:text-[#DC2626]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowResourceInputs((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0F4F9] dark:bg-[#1E2536] text-[12.5px] font-medium text-[#697386] dark:text-[#94A3B8] hover:text-[#202536]"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Share Articles ({replyResources.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setReplyText((t) => `${t}${t && !t.endsWith(' ') ? ' ' : ''}@`);
                setMentionQuery('');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0F4F9] dark:bg-[#1E2536] text-[12.5px] font-medium text-[#697386] dark:text-[#94A3B8]"
            >
              <AtSign className="w-3.5 h-3.5" />
              <span>Mention</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting || !replyText.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4] disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Posting…' : 'Post Reply'}</span>
          </button>
        </div>
      </form>

      {/* Threaded Replies */}
      <div>
        <h2 className="text-[15.5px] font-semibold">Discussion ({comments.length})</h2>
        {comments.length === 0 ? (
          <div className="mt-3 bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-8 text-center text-[13.5px] text-[#697386]">
            No replies yet. Mention a classmate with @ or share relevant readings to kick off the conversation.
          </div>
        ) : (
          renderCommentTree(null)
        )}
      </div>

      {/* Create Shared Box Modal */}
      {sharedModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
          onClick={() => setSharedModalOpen(false)}
        >
          <form
            onSubmit={handleCreateSharedBox}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold">Start a Collaborative Shared Box</h2>
              <button type="button" onClick={() => setSharedModalOpen(false)} className="text-[#969EAB]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] text-[#697386] dark:text-[#94A3B8]">
              Create a real-time shared AI workspace and interactive whiteboard with selected classmates. Private chats are never transferred automatically.
            </p>

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Shared Box Name</label>
              <input
                type="text"
                required
                value={boxName}
                onChange={(e) => setBoxName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1">Shared Purpose</label>
              <textarea
                rows={2}
                value={boxPurpose}
                onChange={(e) => setBoxPurpose(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#697386] mb-1.5">Invite Course Classmates</label>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {members
                  .filter((m) => m.id !== user?.id)
                  .map((m) => {
                    const checked = inviteIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="flex items-center gap-2.5 p-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] cursor-pointer text-[13px]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setInviteIds((prev) => (checked ? prev.filter((x) => x !== m.id) : [...prev, m.id]))
                          }
                          className="rounded text-[#665CE6]"
                        />
                        <span className="font-medium">{m.display_name}</span>
                        <span className="font-mono text-[11.5px] text-[#969EAB]">@{m.student_id}</span>
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSharedModalOpen(false)}
                className="px-4 py-2 rounded-xl text-[13.5px] text-[#697386]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingBox}
                className="px-5 py-2 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4]"
              >
                {creatingBox ? 'Creating…' : 'Create Shared Box'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
