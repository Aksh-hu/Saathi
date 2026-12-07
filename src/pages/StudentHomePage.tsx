import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Archive,
  ArrowRight,
  Compass,
  GitBranch,
  LayoutGrid,
  MessageSquare,
  Network,
  Plus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, formatRelativeTime, getInitials } from '../lib/api';
import {
  Course,
  MatchingSuggestion,
  MyBoxItem,
  NotificationItem,
  PrivateConversation,
  SharedBoxSummary,
} from '../types';

interface HomeData {
  recentChats: PrivateConversation[];
  recentMyBox: MyBoxItem[];
  joinedCourses: Course[];
  recentDiscussions: Array<{
    id: string;
    course_id: string;
    title: string;
    post_type: string;
    created_at: string;
    helpful_count: number;
    author_name: string;
    author_color: string;
    course_title: string;
    comment_count: number;
  }>;
  mentionsAndReplies: NotificationItem[];
  suggestions: MatchingSuggestion[];
  sharedBoxes: SharedBoxSummary[];
}

export const StudentHomePage: React.FC = () => {
  const { user, courses, showSuggestion } = useApp();
  const navigate = useNavigate();

  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<HomeData>('/api/home')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const primaryCourseId = courses[0]?.id || 'course_ai_creativity';

  const visualShortcuts = [
    {
      label: 'Shared Box',
      hint: 'Live board & AI',
      to: '/app/shared-boxes',
      icon: Users,
      accent: '#10B981',
      bg: 'bg-[#D1FAE5] dark:bg-[#102E24]',
    },
    {
      label: 'Idea Landscape',
      hint: 'Class map',
      to: `/app/landscape?course=${primaryCourseId}`,
      icon: Network,
      accent: '#06B6D4',
      bg: 'bg-[#E0F7FA] dark:bg-[#102A33]',
    },
    {
      label: 'Idea Evolution',
      hint: 'Pink dot timeline',
      to: '/app/evolution',
      icon: GitBranch,
      accent: '#EC4899',
      bg: 'bg-[#FCE7F3] dark:bg-[#331527]',
    },
    {
      label: 'My Space',
      hint: 'Private AI chat',
      to: '/app/my-space',
      icon: MessageSquare,
      accent: '#6366F1',
      bg: 'bg-[#EEF2FF] dark:bg-[#1E1C3D]',
    },
    {
      label: 'My Box',
      hint: 'Saved notes',
      to: '/app/my-box',
      icon: Archive,
      accent: '#F59E0B',
      bg: 'bg-[#FEF3C7] dark:bg-[#332610]',
    },
    {
      label: 'Class Canvas',
      hint: 'Shared posts',
      to: `/app/courses/${primaryCourseId}`,
      icon: LayoutGrid,
      accent: '#F97316',
      bg: 'bg-[#FFEDD5] dark:bg-[#331E12]',
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 space-y-7 text-[#1D1D1F] dark:text-[#F5F5F7]">
      {/* Airy Visual Welcome Banner (Apple-clean, low-text, tactile action buttons) */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-[28px] overflow-hidden bg-white dark:bg-[#151822] border border-black/[0.06] dark:border-white/[0.08] grid grid-cols-1 lg:grid-cols-12 shadow-[0_4px_24px_rgba(0,0,0,0.03)]"
      >
        <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="space-y-1.5">
            <div className="text-[12px] font-medium text-[#86868B] dark:text-[#98989D]">
              {courses[0]?.code || 'DES-415'} · {courses[0]?.title || 'AI, Creativity & Collective Intelligence'}
            </div>
            <h1 className="font-display text-[28px] sm:text-[32px] font-bold tracking-[-0.03em] leading-tight">
              Hey {user?.display_name.split(' ')[0]}, ready to explore?
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('/app/shared-boxes')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1D1D1F] dark:bg-white text-white dark:text-[#1D1D1F] text-[13.5px] font-semibold transition-all whitespace-nowrap"
            >
              <Users className="w-4 h-4" />
              <span>Shared Box</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate(`/app/landscape?course=${primaryCourseId}`)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#E0F7FA] dark:bg-[#102A33] text-[#0E7490] dark:text-[#67E8F9] text-[13.5px] font-semibold transition-all whitespace-nowrap"
            >
              <Network className="w-4 h-4" />
              <span>Idea Map</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('/app/evolution')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#F9C6D7]/70 dark:bg-[#3A1E30] text-[#1D1D1F] dark:text-[#F9C6D7] text-[13.5px] font-semibold transition-all whitespace-nowrap"
            >
              <GitBranch className="w-4 h-4" />
              <span>Pink Timeline</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('/app/my-space?new=1')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-[13.5px] font-medium hover:bg-black/[0.09] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Ask AI</span>
            </motion.button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[160px] lg:min-h-full bg-[#FAF9F6] dark:bg-[#11141C] overflow-hidden">
          <img
            src="/src/assets/images/saathi_editorial_banner_1796489035576.jpg"
            alt="Students sharing perspectives around interconnected idea constellations"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
        </div>
      </motion.section>

      {/* Milanote-Style Visual Space Tiles (Icons First, Minimal Words) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {visualShortcuts.map((tile) => (
          <motion.div key={tile.label} whileHover={{ y: -3, scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <Link
              to={tile.to}
              className="block p-4 rounded-2xl bg-white dark:bg-[#151822] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_2px_10px_rgba(0,0,0,0.02)] hover:shadow-[0_10px_24px_rgba(0,0,0,0.06)] transition-shadow"
            >
              <div className={`w-10 h-10 rounded-xl ${tile.bg} flex items-center justify-center`}>
                <tile.icon className="w-5 h-5" style={{ color: tile.accent }} />
              </div>
              <div className="mt-3 text-[13.5px] font-semibold tracking-tight truncate">{tile.label}</div>
              <div className="text-[11.5px] text-[#86868B] dark:text-[#98989D] truncate">{tile.hint}</div>
            </Link>
          </motion.div>
        ))}
      </div>

      {/* Main Activity Grid (Clean, Scannable, Zero Nested Box Clutter) */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-60 rounded-3xl bg-white dark:bg-[#151822] animate-pulse" />
          <div className="lg:col-span-4 h-60 rounded-3xl bg-white dark:bg-[#151822] animate-pulse" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Private AI + Class Stream */}
          <div className="lg:col-span-8 space-y-6">
            {/* Private AI Conversations */}
            <section className="bg-white dark:bg-[#151822] rounded-3xl border border-black/[0.06] dark:border-white/[0.08] p-5">
              <div className="flex items-center justify-between mb-3.5">
                <h2 className="text-[15.5px] font-semibold">Private AI Chats</h2>
                <Link to="/app/my-space" className="text-[12.5px] font-medium text-[#6366F1] hover:underline">
                  All chats
                </Link>
              </div>
              {data?.recentChats && data.recentChats.length > 0 ? (
                <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {data.recentChats.map((chat) => (
                    <Link
                      key={chat.id}
                      to={`/app/my-space?chat=${chat.id}`}
                      className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0 hover:opacity-80 transition-opacity"
                    >
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium truncate">{chat.title}</div>
                        <div className="text-[12.5px] text-[#86868B] truncate">{chat.last_message || 'Continue chat'}</div>
                      </div>
                      <span className="text-[11.5px] font-mono text-[#86868B] shrink-0 tabular-nums">
                        {formatRelativeTime(chat.updated_at)}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <Link to="/app/my-space?new=1" className="text-[13.5px] text-[#6366F1] font-medium hover:underline">
                  Start your first private chat →
                </Link>
              )}
            </section>

            {/* Recent Class Discussions */}
            <section className="bg-white dark:bg-[#151822] rounded-3xl border border-black/[0.06] dark:border-white/[0.08] p-5">
              <div className="flex items-center justify-between mb-3.5">
                <h2 className="text-[15.5px] font-semibold">Latest in Class</h2>
                <Link
                  to={`/app/courses/${primaryCourseId}`}
                  className="text-[12.5px] font-medium text-[#6366F1] hover:underline"
                >
                  Open canvas
                </Link>
              </div>
              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {data?.recentDiscussions.map((post) => (
                  <Link
                    key={post.id}
                    to={`/app/courses/${post.course_id}/posts/${post.id}`}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0 hover:opacity-80 transition-opacity"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[10.5px] font-bold shrink-0"
                        style={{ backgroundColor: post.author_color }}
                      >
                        {getInitials(post.author_name)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium truncate">{post.title}</div>
                        <div className="text-[12px] text-[#86868B] truncate">
                          {post.author_name} · {post.comment_count} replies
                        </div>
                      </div>
                    </div>
                    <span className="text-[11.5px] font-mono text-[#86868B] shrink-0 tabular-nums">
                      {formatRelativeTime(post.created_at)}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          </div>

          {/* Right: Shared Boxes First + Smart Classmate Matches */}
          <div className="lg:col-span-4 space-y-6">
            {/* Active Shared Boxes (Top Priority) */}
            <section className="bg-white dark:bg-[#151822] rounded-3xl border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#10B981]" />
                  <h2 className="text-[15px] font-semibold">Shared Boxes</h2>
                </div>
                <Link to="/app/shared-boxes" className="text-[12px] font-medium text-[#6366F1] hover:underline">
                  All
                </Link>
              </div>
              {data?.sharedBoxes && data.sharedBoxes.length > 0 ? (
                <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {data.sharedBoxes.map((box) => (
                    <Link
                      key={box.id}
                      to={`/app/shared-boxes/${box.id}`}
                      className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 hover:opacity-80 transition-opacity"
                    >
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium truncate">{box.name}</div>
                        <div className="text-[12px] text-[#86868B]">{box.participant_count} members</div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[#86868B] shrink-0" />
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[#86868B]">No shared workspaces yet.</p>
              )}
            </section>

            {/* Related Classmates */}
            <section className="bg-white dark:bg-[#151822] rounded-3xl border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#06B6D4]" />
                  <h2 className="text-[15px] font-semibold">Classmates to Meet</h2>
                </div>
                <Link
                  to={`/app/landscape?course=${primaryCourseId}`}
                  className="text-[12px] font-medium text-[#6366F1] hover:underline"
                >
                  Map
                </Link>
              </div>
              {data?.suggestions && data.suggestions.length > 0 ? (
                <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {data.suggestions.map((sug) => (
                    <div key={sug.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="font-semibold truncate">{sug.matched_user_name}</span>
                        {sug.relation_type && (
                          <span
                            className={`text-[11px] font-medium shrink-0 ${
                              sug.relation_type === 'contrasting'
                                ? 'text-[#E11D48]'
                                : sug.relation_type === 'complementary'
                                  ? 'text-[#0D9488]'
                                  : 'text-[#6366F1]'
                            }`}
                          >
                            {sug.relation_type === 'contrasting'
                              ? 'Different take'
                              : sug.relation_type === 'complementary'
                                ? 'Builds together'
                                : 'Shared'}
                          </span>
                        )}
                      </div>
                      <div className="text-[12.5px] text-[#6E6E73] dark:text-[#98989D] line-clamp-1">
                        {sug.matched_post_title}
                      </div>
                      <div className="pt-0.5 flex items-center gap-3 text-[12px]">
                        <button
                          type="button"
                          onClick={() => showSuggestion(sug)}
                          className="font-medium text-[#6366F1] hover:underline"
                        >
                          See why
                        </button>
                        <Link
                          to={`/app/courses/${sug.course_id}/posts/${sug.matched_post_id}`}
                          className="text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white"
                        >
                          Open thread
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[#86868B]">Share an idea to discover classmates.</p>
              )}
            </section>

            {/* Saved in My Box (Compact) */}
            {data?.recentMyBox && data.recentMyBox.length > 0 && (
              <section className="bg-white dark:bg-[#151822] rounded-3xl border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold">My Box</h2>
                  <Link to="/app/my-box" className="text-[12px] font-medium text-[#6366F1] hover:underline">
                    All
                  </Link>
                </div>
                <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {data.recentMyBox.slice(0, 3).map((item) => (
                    <Link
                      key={item.id}
                      to={`/app/my-box?item=${item.id}`}
                      className="block py-2.5 first:pt-0 last:pb-0 hover:opacity-80 transition-opacity"
                    >
                      <div className="text-[13.5px] font-medium truncate">{item.title}</div>
                      <div className="text-[12px] text-[#86868B] capitalize">{item.type}</div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
