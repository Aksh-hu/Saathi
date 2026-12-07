import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  ExternalLink,
  Flag,
  GitBranch,
  MessageCircle,
  Network,
  Plus,
  Search,
  Shield,
  Sparkles,
  ThumbsUp,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, formatRelativeTime, getInitials } from '../lib/api';
import {
  Course,
  CourseAnnouncement,
  CoursePost,
  LearningGoal,
  MatchingSuggestion,
  ResourceLink,
} from '../types';

interface CourseMember {
  id: string;
  student_id: string;
  display_name: string;
  avatar_color: string;
  bio: string;
  role: string;
  badges: string[];
}

export const ClassCanvasPage: React.FC = () => {
  const { courseId = 'course_narrative' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, joinWsRoom, leaveWsRoom, subscribeWs, pushToast, showSuggestion } = useApp();

  const [course, setCourse] = useState<Course | null>(null);
  const [membershipRole, setMembershipRole] = useState<string>('student');
  const [members, setMembers] = useState<CourseMember[]>([]);
  const [goals, setGoals] = useState<LearningGoal[]>([]);
  const [announcements, setAnnouncements] = useState<CourseAnnouncement[]>([]);
  const [posts, setPosts] = useState<CoursePost[]>([]);
  const [popularTags, setPopularTags] = useState<Array<{ tag: string; count: number }>>([]);
  const [suggestions, setSuggestions] = useState<MatchingSuggestion[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<'feed' | 'goals' | 'members' | 'overview' | 'staff'>('feed');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterPostType, setFilterPostType] = useState<string>('all');

  // Post Composer Modal
  const [composeOpen, setComposeOpen] = useState(searchParams.get('compose') === '1');
  const [postTitle, setPostTitle] = useState('');
  const [postResearchQuestion, setPostResearchQuestion] = useState('');
  const [postType, setPostType] = useState('idea');
  const [postContent, setPostContent] = useState('');
  const [excerptPrompt, setExcerptPrompt] = useState('');
  const [excerptResponse, setExcerptResponse] = useState('');
  const [postGoalId, setPostGoalId] = useState('');
  const [postTags, setPostTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [postResources, setPostResources] = useState<ResourceLink[]>([]);
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [composerPreview, setComposerPreview] = useState(false);
  const [suggestingTags, setSuggestingTags] = useState(false);
  const [submittingPost, setSubmittingPost] = useState(false);

  // Staff Console State
  const [staffData, setStaffData] = useState<{ reports: any[]; stats: any; feedbackSummary: any[] } | null>(null);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalDesc, setNewGoalDesc] = useState('');
  const [newGoalWeek, setNewGoalWeek] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const loadCourse = useCallback(async () => {
    try {
      const data = await apiFetch<any>(`/api/courses/${courseId}`);
      setCourse(data.course);
      setMembershipRole(data.membershipRole);
      setMembers(data.members || []);
      setGoals(data.learningGoals || []);
      setAnnouncements(data.announcements || []);
      setPosts(data.posts || []);
      setPopularTags(data.popularTags || []);
      setSuggestions(data.suggestions || []);
    } catch (err: any) {
      pushToast({ title: 'Could not load course', description: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [courseId, pushToast]);

  useEffect(() => {
    setLoading(true);
    loadCourse();
    joinWsRoom('course', courseId);
    const unsub = subscribeWs((event, payload) => {
      if ((event === 'post:created' || event === 'comment:created') && (!payload?.courseId || payload.courseId === courseId)) {
        loadCourse();
      }
    });
    return () => {
      leaveWsRoom('course', courseId);
      unsub();
    };
  }, [courseId, loadCourse, joinWsRoom, leaveWsRoom, subscribeWs]);

  useEffect(() => {
    if (searchParams.get('compose') === '1') {
      setComposeOpen(true);
    }
  }, [searchParams]);

  const isStaff = membershipRole === 'staff' || user?.role === 'staff';

  useEffect(() => {
    if (activeTab === 'staff' && isStaff) {
      apiFetch<any>(`/api/courses/${courseId}/staff/overview`)
        .then(setStaffData)
        .catch(() => {});
    }
  }, [activeTab, isStaff, courseId]);

  const handleToggleHelpful = async (postId: string) => {
    try {
      const res = await apiFetch<{ helpful_count: number; user_marked_helpful: boolean }>(
        `/api/courses/${courseId}/posts/${postId}/helpful`,
        { method: 'POST' }
      );
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? { ...p, helpful_count: res.helpful_count, user_marked_helpful: res.user_marked_helpful }
            : p
        )
      );
    } catch {
      // ignore
    }
  };

  const handleSuggestTags = async () => {
    if (!postTitle.trim() && !postContent.trim()) return;
    setSuggestingTags(true);
    try {
      const res = await apiFetch<{ tags: string[] }>(`/api/courses/${courseId}/suggest-tags`, {
        method: 'POST',
        body: JSON.stringify({ title: postTitle, content: postContent }),
      });
      if (res.tags?.length) {
        setPostTags((prev) => Array.from(new Set([...prev, ...res.tags])).slice(0, 8));
        pushToast({ title: 'Review AI-suggested tags before publishing', tone: 'info' });
      }
    } finally {
      setSuggestingTags(false);
    }
  };

  const handleCreatePost = async (visibility: 'course' | 'draft') => {
    if (!postTitle.trim() || !postContent.trim()) {
      pushToast({ title: 'Title and explanation are required', tone: 'error' });
      return;
    }
    setSubmittingPost(true);
    try {
      const res = await apiFetch<{ id: string; suggestions: MatchingSuggestion[] }>(
        `/api/courses/${courseId}/posts`,
        {
          method: 'POST',
          body: JSON.stringify({
            title: postTitle,
            researchQuestion: postResearchQuestion.trim(),
            content: postContent,
            postType,
            excerptPrompt,
            excerptResponse,
            learningGoalId: postGoalId || null,
            tags: postTags,
            resources: postResources,
            visibility,
          }),
        }
      );

      setComposeOpen(false);
      setSearchParams({});
      setPostTitle('');
      setPostResearchQuestion('');
      setPostContent('');
      setExcerptPrompt('');
      setExcerptResponse('');
      setPostTags([]);
      setPostResources([]);
      setComposerPreview(false);
      await loadCourse();

      if (visibility === 'draft') {
        pushToast({ title: 'Draft saved privately', description: 'Only you can see drafts until published.', tone: 'info' });
      } else {
        pushToast({ title: 'Published to Class Canvas', tone: 'success' });
        if (res.suggestions && res.suggestions.length > 0) {
          showSuggestion(res.suggestions[0]);
        }
      }
    } catch (err: any) {
      pushToast({ title: 'Could not save post', description: err.message, tone: 'error' });
    } finally {
      setSubmittingPost(false);
    }
  };

  const handleReportPost = async (postId: string) => {
    await apiFetch('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        courseId,
        targetType: 'post',
        targetId: postId,
        reason: 'Flagged for course facilitator review',
      }),
    });
    pushToast({ title: 'Report submitted to course staff', tone: 'info' });
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    await apiFetch(`/api/courses/${courseId}/staff/goals`, {
      method: 'POST',
      body: JSON.stringify({ title: newGoalTitle, description: newGoalDesc, weekLabel: newGoalWeek }),
    });
    setNewGoalTitle('');
    setNewGoalDesc('');
    setNewGoalWeek('');
    await loadCourse();
    pushToast({ title: 'Learning goal added', tone: 'success' });
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    await apiFetch(`/api/courses/${courseId}/staff/announcements`, {
      method: 'POST',
      body: JSON.stringify({ title: annTitle, body: annBody }),
    });
    setAnnTitle('');
    setAnnBody('');
    await loadCourse();
    pushToast({ title: 'Announcement sent to enrolled students', tone: 'success' });
  };

  const filteredPosts = posts.filter((p) => {
    if (selectedTag && !p.tags.includes(selectedTag)) return false;
    if (filterPostType !== 'all' && p.post_type !== filterPostType) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.tags.some((t) => t.includes(q)) ||
        p.author_name.toLowerCase().includes(q)
      );
    }
    return true;
  });

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-6 py-8 space-y-4">
        <div className="h-28 rounded-2xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] animate-pulse" />
        <div className="h-64 rounded-2xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Course Header */}
      <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="text-[12.5px] font-mono text-[#665CE6] dark:text-[#A59DFF]">
              {course?.code} · {course?.term} · Facilitator: {course?.facilitator_name}
            </div>
            <h1 className="mt-1 text-[26px] font-bold tracking-tight">{course?.title}</h1>
            <p className="mt-1.5 text-[14px] text-[#697386] dark:text-[#94A3B8] leading-relaxed">
              {course?.description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to={`/app/landscape?course=${courseId}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#1E2536] border border-[#DCE0E8] dark:border-[#2C364D] text-[13px] font-medium text-[#1E2235] dark:text-[#E2E8F0] hover:border-[#2B26A8]/45 transition-colors whitespace-nowrap"
            >
              <Network className="w-4 h-4 text-[#2B26A8] dark:text-[#A59DFF]" />
              <span>Idea Landscape</span>
            </Link>
            <Link
              to="/app/evolution"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#1E2536] border border-[#DCE0E8] dark:border-[#2C364D] text-[13px] font-medium text-[#1E2235] dark:text-[#E2E8F0] hover:border-[#2B26A8]/45 transition-colors whitespace-nowrap"
            >
              <GitBranch className="w-4 h-4 text-[#0F766E] dark:text-[#5EEAD4]" />
              <span>Idea Evolution</span>
            </Link>
            <button
              type="button"
              onClick={() => setComposeOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Share on Class Canvas</span>
            </button>
          </div>
        </div>

        {/* Course Navigation Tabs */}
        <div className="mt-6 pt-4 border-t border-[#E9ECF1] dark:border-[#262F42] flex flex-wrap items-center gap-2">
          {[
            { id: 'feed', label: `Ideas & Discussions (${posts.length})` },
            { id: 'goals', label: `Learning Goals (${goals.length})` },
            { id: 'members', label: `Classmates (${members.length})` },
            { id: 'overview', label: `Announcements (${announcements.length})` },
            ...(isStaff ? [{ id: 'staff', label: 'Course Staff Console' }] : []),
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF]'
                  : 'text-[#697386] dark:text-[#94A3B8] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active Smart Suggestion Strip */}
      {activeTab === 'feed' && suggestions.length > 0 && (
        <div className="bg-[#F1EEFF]/70 dark:bg-[#221D3D] border border-[#665CE6]/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Compass className="w-5 h-5 text-[#665CE6] shrink-0 mt-0.5" />
            <div>
              <div className="text-[13.5px] font-semibold">
                Smart match: {suggestions[0].matched_user_name} is exploring a related topic
              </div>
              <p className="text-[12.5px] text-[#697386] dark:text-[#94A3B8]">{suggestions[0].explanation}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => showSuggestion(suggestions[0])}
            className="px-3.5 py-1.5 rounded-xl bg-[#665CE6] text-white text-[12.5px] font-medium whitespace-nowrap shrink-0"
          >
            View Suggestion
          </button>
        </div>
      )}

      {/* TAB: IDEAS & FEED */}
      {activeTab === 'feed' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Feed Column */}
          <div className="lg:col-span-8 space-y-4">
            {/* Search & Type Filter */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#969EAB] absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter posts by keyword, classmate, or tag…"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px] focus:outline-none focus:border-[#665CE6]"
                />
              </div>
              <select
                value={filterPostType}
                onChange={(e) => setFilterPostType(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
              >
                <option value="all">All contribution types</option>
                <option value="idea">Research Idea</option>
                <option value="ai_context">Selected AI Context</option>
                <option value="question">Question</option>
                <option value="prompt">Useful Prompt</option>
                <option value="article">Article / Resource</option>
                <option value="feedback_request">Feedback Request</option>
              </select>
            </div>

            {selectedTag && (
              <div className="flex items-center gap-2 text-[13px]">
                <span className="text-[#697386]">Filtered by tag:</span>
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] font-medium text-[12.5px]"
                >
                  #{selectedTag} <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {filteredPosts.map((post) => (
              <article
                key={post.id}
                className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 space-y-3.5 hover:border-[#665CE6]/35 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
                      style={{ backgroundColor: post.author_avatar_color }}
                    >
                      {getInitials(post.author_name)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold truncate">
                        {post.author_name}{' '}
                        <span className="font-mono text-[12px] font-normal text-[#969EAB]">
                          @{post.author_student_id}
                        </span>
                      </div>
                      <div className="text-[12px] text-[#697386] dark:text-[#94A3B8]">
                        {post.post_type.replace('_', ' ')} · {formatRelativeTime(post.created_at)}
                        {post.visibility === 'draft' ? ' · Private draft' : ''}
                        {post.learning_goal_title ? ` · Goal: ${post.learning_goal_title}` : ''}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleReportPost(post.id)}
                    className="p-1.5 rounded-lg text-[#969EAB] hover:text-[#D97706] hover:bg-[#FFF3E9] dark:hover:bg-[#332318]"
                    title="Report post"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div>
                  <Link
                    to={`/app/courses/${courseId}/posts/${post.id}`}
                    className="text-[17px] font-bold hover:text-[#665CE6] dark:hover:text-[#A59DFF] transition-colors"
                  >
                    {post.title}
                  </Link>
                  {post.research_question && (
                    <p className="mt-1 text-[13.5px] font-medium text-[#2B26A8] dark:text-[#A59DFF] leading-snug">
                      Question: {post.research_question}
                    </p>
                  )}
                  <p className="mt-1.5 text-[14px] text-[#697386] dark:text-[#94A3B8] leading-relaxed whitespace-pre-wrap">
                    {post.content}
                  </p>
                </div>

                {(post.excerpt_prompt || post.excerpt_response) && (
                  <div className="p-3.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] space-y-2 text-[13px]">
                    {post.excerpt_prompt && (
                      <div>
                        <span className="text-[11px] font-medium text-[#665CE6] dark:text-[#A59DFF]">
                          Shared Prompt
                        </span>
                        <p className="mt-0.5 text-[#202536] dark:text-[#F1F5F9]">{post.excerpt_prompt}</p>
                      </div>
                    )}
                    {post.excerpt_response && (
                      <div>
                        <span className="text-[11px] font-medium text-[#969EAB]">Selected AI Context</span>
                        <p className="mt-0.5 text-[#697386] dark:text-[#94A3B8] line-clamp-3">
                          {post.excerpt_response}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {post.resources.length > 0 && (
                  <div className="space-y-1.5">
                    {post.resources.map((r, idx) => (
                      <a
                        key={idx}
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 text-[13px] text-[#665CE6] dark:text-[#A59DFF] hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{r.title}</span>
                      </a>
                    ))}
                  </div>
                )}

                {/* Interactive Tags */}
                {post.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {post.tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                        className={`px-2.5 py-1 rounded-lg text-[12px] font-medium transition-colors ${
                          selectedTag === tag
                            ? 'bg-[#665CE6] text-white'
                            : 'bg-[#F0F4F9] dark:bg-[#1E2536] text-[#697386] dark:text-[#94A3B8] hover:text-[#665CE6]'
                        }`}
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}

                {/* Footer Interactions */}
                <div className="pt-3 border-t border-[#E9ECF1] dark:border-[#262F42] flex items-center justify-between text-[13px]">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleHelpful(post.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-colors tabular-nums ${
                        post.user_marked_helpful
                          ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF] font-medium'
                          : 'text-[#697386] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>Helpful ({post.helpful_count})</span>
                    </button>

                    <Link
                      to={`/app/courses/${courseId}/posts/${post.id}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[#697386] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536] tabular-nums"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{post.comment_count || 0} Replies</span>
                    </Link>
                  </div>

                  <Link
                    to={`/app/courses/${courseId}/posts/${post.id}`}
                    className="font-medium text-[#665CE6] dark:text-[#A59DFF] hover:underline"
                  >
                    Open Thread →
                  </Link>
                </div>
              </article>
            ))}

            {filteredPosts.length === 0 && (
              <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-10 text-center text-[14px] text-[#697386]">
                No posts match your current filter. Try clearing the tag filter or share a new idea.
              </div>
            )}
          </div>

          {/* Right Sidebar: Course Topic Tags & Learning Goals Preview */}
          <aside className="lg:col-span-4 space-y-5">
            <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5">
              <h2 className="text-[14.5px] font-semibold mb-3">Active Course Topics</h2>
              <div className="flex flex-wrap gap-2">
                {popularTags.map((t) => (
                  <button
                    key={t.tag}
                    type="button"
                    onClick={() => setSelectedTag(selectedTag === t.tag ? null : t.tag)}
                    className={`px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors tabular-nums ${
                      selectedTag === t.tag
                        ? 'bg-[#665CE6] text-white'
                        : 'bg-[#F0F4F9] dark:bg-[#1E2536] text-[#697386] dark:text-[#94A3B8] hover:text-[#202536]'
                    }`}
                  >
                    #{t.tag} · {t.count}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[14.5px] font-semibold">Studio Learning Goals</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('goals')}
                  className="text-[12px] text-[#665CE6] hover:underline"
                >
                  All
                </button>
              </div>
              <div className="space-y-3">
                {goals.slice(0, 3).map((g) => (
                  <div key={g.id} className="text-[13px]">
                    <div className="font-medium text-[#202536] dark:text-[#F1F5F9]">{g.title}</div>
                    <div className="text-[11.5px] text-[#969EAB]">{g.week_label}</div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* TAB: LEARNING GOALS */}
      {activeTab === 'goals' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {goals.map((g, idx) => (
            <div
              key={g.id}
              className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5"
            >
              <div className="text-[12px] font-mono text-[#665CE6] dark:text-[#A59DFF]">
                Goal 0{idx + 1} {g.week_label ? `· ${g.week_label}` : ''}
              </div>
              <h3 className="mt-1.5 text-[16px] font-bold">{g.title}</h3>
              <p className="mt-1.5 text-[13.5px] text-[#697386] dark:text-[#94A3B8] leading-relaxed">
                {g.description}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* TAB: MEMBERS */}
      {activeTab === 'members' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {members.map((m) => (
            <div
              key={m.id}
              className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 flex items-start gap-3.5"
            >
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-semibold shrink-0"
                style={{ backgroundColor: m.avatar_color }}
              >
                {getInitials(m.display_name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[15px] font-semibold truncate">{m.display_name}</span>
                  <span className="text-[12px] font-mono text-[#969EAB]">@{m.student_id}</span>
                </div>
                <div className="text-[12px] text-[#665CE6] dark:text-[#A59DFF] capitalize">
                  {m.role}
                  {m.badges.length > 0 ? ` · Recognized: ${m.badges.join(', ')}` : ''}
                </div>
                {m.bio && <p className="mt-1.5 text-[13px] text-[#697386] dark:text-[#94A3B8]">{m.bio}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB: OVERVIEW & ANNOUNCEMENTS */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {announcements.map((a) => (
            <div
              key={a.id}
              className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5"
            >
              <div className="flex items-center gap-2 text-[12px] text-[#697386]">
                <BookOpen className="w-3.5 h-3.5 text-[#665CE6]" />
                <span>{a.author_name}</span>
                <span>·</span>
                <span>{formatRelativeTime(a.created_at)}</span>
              </div>
              <h3 className="mt-1.5 text-[16px] font-bold">{a.title}</h3>
              <p className="mt-1.5 text-[14px] text-[#697386] dark:text-[#94A3B8] leading-relaxed">{a.body}</p>
            </div>
          ))}
        </div>
      )}

      {/* TAB: COURSE STAFF CONSOLE */}
      {activeTab === 'staff' && isStaff && (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-[#EAF9F8] dark:bg-[#122B2C] border border-[#5EEAD4]/40 text-[13px] text-[#0F766E] dark:text-[#5EEAD4] flex items-center gap-2.5">
            <Shield className="w-4 h-4 shrink-0" />
            <span>
              Privacy Guarantee: Course staff manage course goals, announcements, and published content moderation only. Individual students' private My Space AI chats and My Box libraries remain inaccessible.
            </span>
          </div>

          {staffData && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Published Posts', value: staffData.stats.publishedPosts },
                { label: 'Thread Replies', value: staffData.stats.totalReplies },
                { label: 'Shared Boxes', value: staffData.stats.activeSharedBoxes },
                { label: 'Badges Awarded', value: staffData.stats.badgesAwarded },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-4"
                >
                  <div className="text-[12px] text-[#697386]">{stat.label}</div>
                  <div className="mt-1 text-[24px] font-bold font-mono tabular-nums">{stat.value}</div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Add Learning Goal */}
            <form
              onSubmit={handleAddGoal}
              className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 space-y-3"
            >
              <h3 className="text-[15.5px] font-bold">Manage Learning Goals</h3>
              <input
                type="text"
                required
                value={newGoalTitle}
                onChange={(e) => setNewGoalTitle(e.target.value)}
                placeholder="Goal title"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
              />
              <input
                type="text"
                value={newGoalWeek}
                onChange={(e) => setNewGoalWeek(e.target.value)}
                placeholder="Schedule label (e.g. Weeks 5–6)"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
              />
              <textarea
                rows={2}
                value={newGoalDesc}
                onChange={(e) => setNewGoalDesc(e.target.value)}
                placeholder="Goal description"
                className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#665CE6] text-white text-[13px] font-medium hover:bg-[#554BD4]"
              >
                Add Learning Goal
              </button>

              <div className="pt-3 border-t border-[#E9ECF1] dark:border-[#262F42] space-y-2">
                {goals.map((g) => (
                  <div key={g.id} className="flex items-center justify-between text-[13px]">
                    <span className="truncate">{g.title}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/courses/${courseId}/staff/goals/${g.id}`, { method: 'DELETE' });
                        await loadCourse();
                      }}
                      className="text-[#969EAB] hover:text-[#DC2626] p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </form>

            {/* Post Announcement & Moderation Queue */}
            <div className="space-y-6">
              <form
                onSubmit={handlePostAnnouncement}
                className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5 space-y-3"
              >
                <h3 className="text-[15.5px] font-bold">Broadcast Course Announcement</h3>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Announcement headline"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
                />
                <textarea
                  rows={3}
                  required
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Write an update for all enrolled students…"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#665CE6] text-white text-[13px] font-medium hover:bg-[#554BD4]"
                >
                  Publish Announcement
                </button>
              </form>

              <div className="bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-5">
                <h3 className="text-[15.5px] font-bold mb-3">Moderation & Flagged Reports</h3>
                {staffData?.reports && staffData.reports.length > 0 ? (
                  <div className="space-y-2.5">
                    {staffData.reports.map((r) => (
                      <div
                        key={r.id}
                        className="p-3 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                      >
                        <div className="font-semibold">
                          {r.target_type} · {r.status}
                        </div>
                        <div className="text-[#697386] dark:text-[#94A3B8]">{r.reason}</div>
                        {r.status === 'open' && (
                          <div className="mt-2 flex gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/courses/${courseId}/staff/reports/${r.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'resolved', hideContent: false }),
                                });
                                const updated = await apiFetch<any>(`/api/courses/${courseId}/staff/overview`);
                                setStaffData(updated);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#161B26] border border-[#E9ECF1] text-[12px]"
                            >
                              Dismiss
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/courses/${courseId}/staff/reports/${r.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'resolved', hideContent: true }),
                                });
                                const updated = await apiFetch<any>(`/api/courses/${courseId}/staff/overview`);
                                setStaffData(updated);
                                await loadCourse();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#FFF0F6] text-[#DC2626] text-[12px]"
                            >
                              Hide Content
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[13px] text-[#697386]">No open moderation reports in this course.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Post Creator Modal with Preview, Draft Saving, AI Tag Suggestions & Resource Links */}
      {composeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
          onClick={() => {
            setComposeOpen(false);
            setSearchParams({});
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[19px] font-bold">Share on {course?.title} Canvas</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setComposerPreview((v) => !v)}
                  className="px-3 py-1 rounded-lg bg-[#F0F4F9] dark:bg-[#1E2536] text-[12.5px] font-medium"
                >
                  {composerPreview ? 'Edit' : 'Preview'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setComposeOpen(false);
                    setSearchParams({});
                  }}
                  className="text-[#969EAB]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {composerPreview ? (
              <div className="p-5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] space-y-3">
                <div className="text-[12px] text-[#665CE6] font-medium capitalize">{postType.replace('_', ' ')}</div>
                <h3 className="text-[18px] font-bold">{postTitle || 'Untitled contribution'}</h3>
                <p className="text-[14px] text-[#697386] dark:text-[#94A3B8] whitespace-pre-wrap">
                  {postContent || 'No explanation added yet.'}
                </p>
                {excerptPrompt && (
                  <div className="p-3 rounded-lg bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]">
                    <div className="text-[11px] font-medium text-[#665CE6]">Prompt</div>
                    <p>{excerptPrompt}</p>
                  </div>
                )}
                {postTags.length > 0 && (
                  <div className="text-[12.5px] text-[#665CE6]">{postTags.map((t) => `#${t}`).join(' · ')}</div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-[#697386] mb-1">Contribution Type</label>
                    <select
                      value={postType}
                      onChange={(e) => setPostType(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
                    >
                      <option value="idea">Research Idea</option>
                      <option value="ai_context">Selected AI Context</option>
                      <option value="prompt">Useful Prompt</option>
                      <option value="question">Research Question</option>
                      <option value="observation">Studio Observation</option>
                      <option value="article">Article / Reading</option>
                      <option value="feedback_request">Request for Feedback</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#697386] mb-1">Link to Learning Goal</label>
                    <select
                      value={postGoalId}
                      onChange={(e) => setPostGoalId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
                    >
                      <option value="">Optional learning goal</option>
                      {goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#697386] mb-1">Title</label>
                  <input
                    type="text"
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    placeholder="e.g. How Quiet Thresholds Shape Spatial Memory in Exhibitions"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#697386] mb-1">
                    Research Question (optional — highlighted in Idea Landscape)
                  </label>
                  <input
                    type="text"
                    value={postResearchQuestion}
                    onChange={(e) => setPostResearchQuestion(e.target.value)}
                    placeholder="e.g. Can generative AI accelerate exploration without flattening personal style?"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13.5px]"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#697386] mb-1">Explanation & Context</label>
                  <textarea
                    rows={4}
                    value={postContent}
                    onChange={(e) => setPostContent(e.target.value)}
                    placeholder="Share your thinking, what you want fresh perspective on, or why this sparked your curiosity…"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[14px]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-medium text-[#697386] mb-1">Selected AI Prompt (optional)</label>
                    <textarea
                      rows={2}
                      value={excerptPrompt}
                      onChange={(e) => setExcerptPrompt(e.target.value)}
                      placeholder="Paste a helpful prompt you used…"
                      className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-medium text-[#697386] mb-1">Selected AI Takeaway (optional)</label>
                    <textarea
                      rows={2}
                      value={excerptResponse}
                      onChange={(e) => setExcerptResponse(e.target.value)}
                      placeholder="Paste only the excerpt you want classmates to see…"
                      className="w-full px-3 py-2 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                    />
                  </div>
                </div>

                {/* Tags */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[12px] font-medium text-[#697386]">Tags (matches related classmates)</label>
                    <button
                      type="button"
                      disabled={suggestingTags}
                      onClick={handleSuggestTags}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#665CE6] hover:underline"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{suggestingTags ? 'Suggesting…' : 'AI Suggest Tags'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {postTags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setPostTags((prev) => prev.filter((x) => x !== t))}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] text-[12px] font-medium"
                      >
                        #{t} <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const clean = tagDraft.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
                        if (clean && !postTags.includes(clean)) setPostTags((p) => [...p, clean]);
                        setTagDraft('');
                      }
                    }}
                    placeholder="Type a tag and press Enter…"
                    className="w-full px-3 py-1.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                  />

                  {popularTags.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#969EAB]">
                      <span>Course tags:</span>
                      {popularTags.slice(0, 6).map((pt) => (
                        <button
                          key={pt.tag}
                          type="button"
                          onClick={() => !postTags.includes(pt.tag) && setPostTags((p) => [...p, pt.tag])}
                          className="hover:text-[#665CE6]"
                        >
                          +#{pt.tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Optional Resource Links */}
                <div>
                  <label className="block text-[12px] font-medium text-[#697386] mb-1">Attach Research Links (optional)</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={resTitle}
                      onChange={(e) => setResTitle(e.target.value)}
                      placeholder="Article or paper title"
                      className="flex-1 px-3 py-1.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                    />
                    <input
                      type="url"
                      value={resUrl}
                      onChange={(e) => setResUrl(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 px-3 py-1.5 rounded-xl bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (resTitle.trim() && resUrl.trim()) {
                          setPostResources((p) => [...p, { title: resTitle.trim(), url: resUrl.trim() }]);
                          setResTitle('');
                          setResUrl('');
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#F0F4F9] dark:bg-[#1E2536] text-[12.5px] font-medium whitespace-nowrap"
                    >
                      Add Link
                    </button>
                  </div>
                  {postResources.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {postResources.map((r, i) => (
                        <div key={i} className="flex items-center justify-between text-[12.5px] text-[#665CE6]">
                          <span className="truncate">{r.title}</span>
                          <button
                            type="button"
                            onClick={() => setPostResources((p) => p.filter((_, idx) => idx !== i))}
                            className="text-[#969EAB] hover:text-[#DC2626]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#E9ECF1] dark:border-[#262F42]">
              <button
                type="button"
                disabled={submittingPost}
                onClick={() => handleCreatePost('draft')}
                className="px-4 py-2 rounded-xl bg-[#F0F4F9] dark:bg-[#1E2536] text-[13.5px] font-medium hover:opacity-90"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={submittingPost}
                onClick={() => handleCreatePost('course')}
                className="px-5 py-2 rounded-xl bg-[#665CE6] text-white text-[13.5px] font-medium hover:bg-[#554BD4] disabled:opacity-60"
              >
                {submittingPost ? 'Publishing…' : 'Publish to Class Canvas'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
