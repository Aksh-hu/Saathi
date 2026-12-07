import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Archive,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Command,
  Compass,
  GitBranch,
  HelpCircle,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Network,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RecognitionBadgeGraphic, SaathiWordmark } from './SaathiLogo';
import { apiFetch, getInitials } from '../lib/api';

export const AppShell: React.FC = () => {
  const {
    user,
    university,
    courses,
    unreadNotifications,
    theme,
    toggleTheme,
    logout,
    activeSuggestion,
    dismissSuggestion,
    celebratedBadge,
    dismissBadgeCelebration,
    toasts,
    dismissToast,
    pushToast,
  } = useApp();

  const location = useLocation();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [coursesExpanded, setCoursesExpanded] = useState(true);
  const [commandOpen, setCommandOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{
    chats: any[];
    myBox: any[];
    posts: any[];
    sharedBoxes: any[];
  } | null>(null);
  const [creatingSharedFromSug, setCreatingSharedFromSug] = useState(false);

  // Cmd/Ctrl+K command palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
        setHelpOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Global search inside Command Menu
  useEffect(() => {
    if (!commandOpen) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiFetch<any>(`/api/search?q=${encodeURIComponent(trimmed)}`);
        setSearchResults(res);
      } catch {
        setSearchResults(null);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery, commandOpen]);

  const primaryCourseId = courses[0]?.id || 'course_ai_creativity';

  const getBreadcrumbs = (): Array<{ label: string; to?: string }> => {
    const path = location.pathname;
    if (path === '/app') return [{ label: 'Home' }];
    if (path.startsWith('/app/my-space')) return [{ label: 'My Space' }, { label: 'Private AI Workspace' }];
    if (path.startsWith('/app/my-box')) return [{ label: 'My Box' }, { label: 'Personal Library' }];
    if (path.startsWith('/app/landscape')) return [{ label: 'Idea Landscape' }, { label: 'See How Ideas Connect' }];
    if (path.startsWith('/app/evolution')) return [{ label: 'Idea Evolution' }, { label: 'Follow How Thinking Changes' }];
    if (path.startsWith('/app/courses/')) {
      const parts = path.split('/');
      const cid = parts[3];
      const course = courses.find((c) => c.id === cid);
      const crumbs: Array<{ label: string; to?: string }> = [
        { label: 'Class Canvas', to: `/app/courses/${cid}` },
        { label: course ? course.title : 'Course' },
      ];
      if (parts[4] === 'posts' && parts[5]) {
        crumbs.push({ label: 'Discussion Thread' });
      }
      return crumbs;
    }
    if (path.startsWith('/app/shared-boxes')) {
      return [{ label: 'Shared Box', to: '/app/shared-boxes' }, { label: 'Collaborative Workspace' }];
    }
    if (path.startsWith('/app/notifications')) return [{ label: 'Notifications' }];
    if (path.startsWith('/app/profile')) return [{ label: 'Profile' }];
    if (path.startsWith('/app/settings')) return [{ label: 'Settings' }];
    return [{ label: 'Saathi' }];
  };

  const breadcrumbs = getBreadcrumbs();

  const handleInviteFromSuggestion = async () => {
    if (!activeSuggestion || creatingSharedFromSug) return;
    setCreatingSharedFromSug(true);
    try {
      const res = await apiFetch<{ id: string }>('/api/shared-boxes', {
        method: 'POST',
        body: JSON.stringify({
          courseId: activeSuggestion.course_id,
          sourcePostId: activeSuggestion.matched_post_id,
          name: `${activeSuggestion.matched_user_name.split(' ')[0]} & ${user?.display_name.split(' ')[0]} · Shared Exploration`,
          purpose: activeSuggestion.explanation,
          inviteUserIds: [activeSuggestion.matched_user_id],
        }),
      });
      await apiFetch(`/api/suggestions/${activeSuggestion.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'acted' }),
      });
      dismissSuggestion(activeSuggestion.id);
      pushToast({
        title: 'Shared Box created',
        description: `Invited ${activeSuggestion.matched_user_name} to collaborate live.`,
        tone: 'success',
      });
      navigate(`/app/shared-boxes/${res.id}`);
    } catch (err: any) {
      pushToast({ title: 'Could not create Shared Box', description: err.message, tone: 'error' });
    } finally {
      setCreatingSharedFromSug(false);
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `group flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13.5px] font-medium transition-all whitespace-nowrap ${
      isActive
        ? 'bg-[#1D1D1F] text-white dark:bg-white dark:text-[#1D1D1F] shadow-xs'
        : 'text-[#6E6E73] dark:text-[#98989D] hover:bg-black/[0.045] dark:hover:bg-white/[0.06] hover:text-[#1D1D1F] dark:hover:text-white'
    }`;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white/95 dark:bg-[#141720] border-r border-black/[0.06] dark:border-white/[0.08] w-62 shrink-0">
      {/* Brand header — always returns to the animated Starting Page */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-black/[0.06] dark:border-white/[0.08]">
        <Link
          to="/"
          title="Back to Saathi Starting Page"
          className="focus:outline-none hover:opacity-85 transition-opacity"
        >
          <SaathiWordmark size="sm" />
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[#697386] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* University & Course Selector */}
      <div className="px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={() => navigate(`/app/courses/${primaryCourseId}`)}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-left hover:border-[#665CE6]/40 transition-colors"
        >
          <div className="min-w-0">
            <div className="text-[11px] text-[#969EAB] dark:text-[#64748B] truncate">
              {university?.name || 'Central Saint Design University'}
            </div>
            <div className="text-[13px] font-semibold text-[#202536] dark:text-[#F1F5F9] truncate">
              {courses[0]?.title || 'Narrative Environments'}
            </div>
          </div>
          <ChevronDown className="w-3.5 h-3.5 text-[#969EAB] shrink-0" />
        </button>
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
        <NavLink to="/app" end className={navLinkClass}>
          <Home className="w-4 h-4 shrink-0" />
          <span>Home</span>
        </NavLink>
        <NavLink to="/app/my-space" className={navLinkClass}>
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span>My Space</span>
        </NavLink>
        <NavLink to="/app/my-box" className={navLinkClass}>
          <Archive className="w-4 h-4 shrink-0" />
          <span>My Box</span>
        </NavLink>

        <NavLink to="/app/shared-boxes" className={navLinkClass}>
          <Users className="w-4 h-4 shrink-0" />
          <span>Shared Box</span>
        </NavLink>

        {/* Class Canvas + expandable joined courses */}
        <div>
          <div className="flex items-center">
            <NavLink
              to={`/app/courses/${primaryCourseId}`}
              className={({ isActive }) =>
                `flex-1 flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13.5px] font-medium transition-all whitespace-nowrap ${
                  isActive || location.pathname.startsWith('/app/courses/')
                    ? 'bg-[#1D1D1F] text-white dark:bg-white dark:text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] dark:text-[#98989D] hover:bg-black/[0.045] dark:hover:bg-white/[0.06] hover:text-[#1D1D1F] dark:hover:text-white'
                }`
              }
            >
              <LayoutGrid className="w-4 h-4 shrink-0" />
              <span>Class Canvas</span>
            </NavLink>
            <button
              type="button"
              onClick={() => setCoursesExpanded((e) => !e)}
              className="p-1.5 text-[#969EAB] hover:text-[#202536] dark:hover:text-[#F1F5F9] rounded-md"
              aria-label="Toggle courses list"
            >
              {coursesExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>

          {coursesExpanded && courses.length > 0 && (
            <div className="ml-5 mt-1 pl-3 border-l border-[#E9ECF1] dark:border-[#262F42] space-y-0.5">
              {courses.map((c) => (
                <NavLink
                  key={c.id}
                  to={`/app/courses/${c.id}`}
                  className={({ isActive }) =>
                    `block px-2.5 py-1.5 rounded-md text-[12.5px] truncate transition-colors ${
                      isActive
                        ? 'text-[#665CE6] dark:text-[#A59DFF] font-medium bg-[#F8F9FB] dark:bg-[#1E2536]'
                        : 'text-[#697386] dark:text-[#94A3B8] hover:text-[#202536] dark:hover:text-[#F1F5F9]'
                    }`
                  }
                >
                  <span className="font-mono text-[11px] opacity-70 mr-1.5">{c.code}</span>
                  {c.title}
                </NavLink>
              ))}
            </div>
          )}
        </div>

        <NavLink to="/app/landscape" className={navLinkClass}>
          <Network className="w-4 h-4 shrink-0" />
          <span>Idea Landscape</span>
        </NavLink>

        <NavLink to="/app/evolution" className={navLinkClass}>
          <GitBranch className="w-4 h-4 shrink-0" />
          <span>Idea Evolution</span>
        </NavLink>

        <NavLink to="/app/notifications" className={navLinkClass}>
          <Bell className="w-4 h-4 shrink-0" />
          <span className="flex-1">Notifications</span>
          {unreadNotifications > 0 && (
            <span className="font-mono text-[11px] tabular-nums font-semibold text-[#665CE6] dark:text-[#A59DFF]">
              {unreadNotifications}
            </span>
          )}
        </NavLink>
      </nav>

      {/* Bottom section: Help, Settings, Theme, Profile */}
      <div className="p-3 border-t border-[#E9ECF1] dark:border-[#262F42] space-y-1">
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] text-[#697386] dark:text-[#94A3B8] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536] hover:text-[#202536] dark:hover:text-[#F1F5F9] transition-colors"
        >
          <HelpCircle className="w-4 h-4 shrink-0" />
          <span>Help & Blueprint Guide</span>
        </button>

        <NavLink to="/app/settings" className={navLinkClass}>
          <Settings className="w-4 h-4 shrink-0" />
          <span>Settings & AI Keys</span>
        </NavLink>

        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] text-[#697386] dark:text-[#94A3B8] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536] hover:text-[#202536] dark:hover:text-[#F1F5F9] transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
          <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
        </button>

        {user && (
          <div className="pt-2 mt-2 border-t border-[#E9ECF1] dark:border-[#262F42] flex items-center gap-2.5 px-1">
            <Link
              to="/app/profile"
              className="flex items-center gap-2.5 flex-1 min-w-0 p-1 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536] transition-colors"
            >
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
                style={{ backgroundColor: user.avatar_color }}
              >
                {getInitials(user.display_name)}
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-[#202536] dark:text-[#F1F5F9] truncate">
                  {user.display_name}
                </div>
                <div className="text-[11px] font-mono text-[#969EAB] truncate">
                  @{user.student_id} · {user.role === 'staff' ? 'Staff' : 'Student'}
                </div>
              </div>
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="p-1.5 rounded-lg text-[#969EAB] hover:text-[#DC2626] hover:bg-[#FFF0F6] dark:hover:bg-[#331928] transition-colors"
              title="Sign out or switch Student ID"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF9F6] dark:bg-[#0E1117] text-[#202536] dark:text-[#F1F5F9]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/35 backdrop-blur-[2px]" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-[#161B26]/90 backdrop-blur-md border-b border-[#E9ECF1] dark:border-[#262F42] px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#697386] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13.5px] min-w-0">
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#969EAB] shrink-0" />}
                  {crumb.to ? (
                    <Link
                      to={crumb.to}
                      className="text-[#697386] dark:text-[#94A3B8] hover:text-[#202536] dark:hover:text-[#F1F5F9] whitespace-nowrap"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-[#202536] dark:text-[#F1F5F9] truncate">{crumb.label}</span>
                  )}
                </React.Fragment>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.07] text-[12.5px] font-medium text-[#515154] dark:text-[#D1D1D6] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] hover:text-[#1D1D1F] dark:hover:text-white transition-colors whitespace-nowrap"
              title="Go to Saathi Starting Page"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#EC4899]" />
              <span className="hidden sm:inline">Start Page</span>
            </Link>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.07] text-[12.5px] text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Search</span>
              <kbd className="hidden md:inline-flex items-center gap-0.5 text-[11px] font-mono opacity-60 ml-1">
                <Command className="w-3 h-3" />K
              </kbd>
            </button>

            <Link
              to="/app/notifications"
              className="relative p-2 rounded-full text-[#6E6E73] dark:text-[#98989D] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EC4899] text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </Link>

            {user && (
              <Link
                to="/app/profile"
                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0 ring-2 ring-transparent hover:ring-[#665CE6]/30 transition-all"
                style={{ backgroundColor: user.avatar_color }}
                title={`${user.display_name} (@${user.student_id})`}
              >
                {getInitials(user.display_name)}
              </Link>
            )}
          </div>
        </header>

        {/* Workspace Viewport */}
        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Command Palette & Global Search Modal */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/35 backdrop-blur-[2px]"
          onClick={() => setCommandOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[#E9ECF1] dark:border-[#262F42]">
              <Search className="w-4 h-4 text-[#969EAB]" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search private chats, My Box, Class Canvas posts, or Shared Boxes..."
                className="flex-1 bg-transparent text-[14px] text-[#202536] dark:text-[#F1F5F9] placeholder-[#969EAB] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="text-xs text-[#969EAB] hover:text-[#202536] dark:hover:text-[#F1F5F9]"
              >
                ESC
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
              {!searchQuery.trim() ? (
                <div className="space-y-1">
                  <div className="px-2 py-1 text-[11.5px] font-medium text-[#969EAB]">Quick navigation</div>
                  {[
                    { label: 'New Private AI Chat in My Space', to: '/app/my-space', icon: MessageSquare },
                    { label: 'Open My Box Personal Library', to: '/app/my-box', icon: Archive },
                    { label: `Open ${courses[0]?.title || 'Class'} Canvas`, to: `/app/courses/${primaryCourseId}`, icon: LayoutGrid },
                    { label: 'Explore Idea Landscape (Class Knowledge Map)', to: '/app/landscape', icon: Network },
                    { label: 'Follow Idea Evolution Timeline', to: '/app/evolution', icon: GitBranch },
                    { label: 'Browse Shared Boxes & Whiteboards', to: '/app/shared-boxes', icon: Users },
                    { label: 'Configure AI Providers & Models', to: '/app/settings?tab=providers', icon: Sparkles },
                  ].map((item) => (
                    <button
                      key={item.to}
                      type="button"
                      onClick={() => {
                        setCommandOpen(false);
                        navigate(item.to);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] text-left text-[#202536] dark:text-[#F1F5F9] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
                    >
                      <item.icon className="w-4 h-4 text-[#665CE6]" />
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              ) : searchResults ? (
                <div className="space-y-4">
                  {searchResults.posts.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[11.5px] font-medium text-[#969EAB]">Class Canvas Posts</div>
                      {searchResults.posts.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setCommandOpen(false);
                            navigate(`/app/courses/${p.course_id}/posts/${p.id}`);
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
                        >
                          <div className="text-[13.5px] font-medium">{p.title}</div>
                          <div className="text-[12px] text-[#697386] dark:text-[#94A3B8]">
                            {p.course_title} · {p.author_name}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.myBox.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[11.5px] font-medium text-[#969EAB]">My Box (Private)</div>
                      {searchResults.myBox.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setCommandOpen(false);
                            navigate('/app/my-box');
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
                        >
                          <div className="text-[13.5px] font-medium">{m.title}</div>
                          <div className="text-[12px] text-[#697386] dark:text-[#94A3B8]">{m.type}</div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.chats.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[11.5px] font-medium text-[#969EAB]">Private AI Chats</div>
                      {searchResults.chats.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setCommandOpen(false);
                            navigate(`/app/my-space?chat=${c.id}`);
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536] text-[13.5px]"
                        >
                          {c.title}
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.sharedBoxes.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[11.5px] font-medium text-[#969EAB]">Shared Boxes</div>
                      {searchResults.sharedBoxes.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setCommandOpen(false);
                            navigate(`/app/shared-boxes/${b.id}`);
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
                        >
                          <div className="text-[13.5px] font-medium">{b.name}</div>
                          <div className="text-[12px] text-[#697386] dark:text-[#94A3B8]">{b.course_title}</div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.posts.length === 0 &&
                    searchResults.myBox.length === 0 &&
                    searchResults.chats.length === 0 &&
                    searchResults.sharedBoxes.length === 0 && (
                      <div className="py-8 text-center text-[13px] text-[#697386] dark:text-[#94A3B8]">
                        No matching items found for "{searchQuery}".
                      </div>
                    )}
                </div>
              ) : (
                <div className="py-6 text-center text-[13px] text-[#969EAB]">Searching…</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Help & Blueprint Workflow Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#665CE6]" />
                <h2 className="text-lg font-semibold">How Saathi Connects Learning</h2>
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="p-1 rounded-lg text-[#969EAB] hover:text-[#202536] dark:hover:text-[#F1F5F9]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2.5 text-[13.5px] text-[#697386] dark:text-[#94A3B8] list-decimal ml-4">
              <li>
                <strong className="text-[#202536] dark:text-[#F1F5F9]">Explore in My Space:</strong> Ask questions privately with Saathi Built-in Gemini or your own connected AI provider.
              </li>
              <li>
                <strong className="text-[#202536] dark:text-[#F1F5F9]">Save to My Box:</strong> Curate helpful prompts, AI excerpts, and notes in your personal library.
              </li>
              <li>
                <strong className="text-[#202536] dark:text-[#F1F5F9]">Share to Class Canvas:</strong> Preview and publish selected context with topic tags.
              </li>
              <li>
                <strong className="text-[#202536] dark:text-[#F1F5F9]">Discover via Idea Landscape:</strong> Explore visual clusters of published class ideas, shared interests, complementary angles, and contrasting viewpoints — private chats are never analyzed.
              </li>
              <li>
                <strong className="text-[#202536] dark:text-[#F1F5F9]">Discuss, Collaborate & Evolve:</strong> Use @mentions, co-create live in a Shared Box with AI chat + whiteboard, and trace how collective questions transform in Idea Evolution.
              </li>
            </ol>
            <div className="mt-5 pt-4 border-t border-[#E9ECF1] dark:border-[#262F42] flex justify-end">
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#665CE6] text-white text-[13px] font-medium hover:bg-[#554BD4] transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stage 5: Smart Suggestion Popup (Related Ideas) */}
      {activeSuggestion && (
        <div className="fixed bottom-5 right-5 z-40 w-[380px] max-w-[calc(100vw-2rem)] bg-white dark:bg-[#161B26] rounded-2xl border border-[#665CE6]/30 shadow-2xl p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 text-[#665CE6] dark:text-[#A59DFF] text-[12.5px] font-semibold">
              <Compass className="w-4 h-4" />
              <span>Related Idea Discovered</span>
            </div>
            <button
              type="button"
              onClick={() => dismissSuggestion(activeSuggestion.id)}
              className="p-1 rounded-md text-[#969EAB] hover:text-[#202536] dark:hover:text-[#F1F5F9]"
              aria-label="Dismiss suggestion"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
              style={{ backgroundColor: activeSuggestion.matched_avatar_color }}
            >
              {getInitials(activeSuggestion.matched_user_name)}
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-[#202536] dark:text-[#F1F5F9] truncate">
                {activeSuggestion.matched_user_name}
              </div>
              <div className="text-[12px] text-[#697386] dark:text-[#94A3B8] truncate">
                @{activeSuggestion.matched_student_id} · {activeSuggestion.course_title}
              </div>
            </div>
          </div>

          <div className="mt-3 p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] space-y-1.5">
            {activeSuggestion.relation_type && (
              <span
                className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                  activeSuggestion.relation_type === 'contrasting'
                    ? 'bg-[#FFF7ED] dark:bg-[#332214] text-[#C2410C] dark:text-[#FDBA74]'
                    : activeSuggestion.relation_type === 'complementary'
                      ? 'bg-[#ECFDF5] dark:bg-[#122B26] text-[#0F766E] dark:text-[#5EEAD4]'
                      : 'bg-[#EEF2FF] dark:bg-[#231F44] text-[#4F46E5] dark:text-[#A59DFF]'
                }`}
              >
                {activeSuggestion.relation_type === 'contrasting'
                  ? 'Contrasting interpretation'
                  : activeSuggestion.relation_type === 'complementary'
                    ? 'Complementary perspective'
                    : 'Shared interest'}
              </span>
            )}
            <div className="text-[13px] font-semibold text-[#202536] dark:text-[#F1F5F9]">
              {activeSuggestion.matched_post_title}
            </div>
            <p className="text-[12.5px] text-[#697386] dark:text-[#94A3B8] leading-relaxed">
              {activeSuggestion.explanation}
            </p>
            {activeSuggestion.difference_note && (
              <p className="text-[12px] text-[#475569] dark:text-[#CBD5E1] pt-1 border-t border-[#E9ECF1] dark:border-[#2C364D]">
                <strong className="font-medium">Where perspectives differ:</strong> {activeSuggestion.difference_note}
              </p>
            )}
            {activeSuggestion.shared_tags.length > 0 && (
              <div className="pt-0.5 text-[12px] text-[#665CE6] dark:text-[#A59DFF]">
                {activeSuggestion.shared_tags.map((t) => `#${t}`).join(' · ')}
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const target = `/app/courses/${activeSuggestion.course_id}/posts/${activeSuggestion.matched_post_id}`;
                dismissSuggestion(activeSuggestion.id);
                navigate(target);
              }}
              className="flex-1 px-3 py-2 rounded-lg bg-[#665CE6] text-white text-[12.5px] font-medium hover:bg-[#554BD4] transition-colors whitespace-nowrap"
            >
              View & Discuss
            </button>
            <button
              type="button"
              disabled={creatingSharedFromSug}
              onClick={handleInviteFromSuggestion}
              className="flex-1 px-3 py-2 rounded-lg bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF] text-[12.5px] font-medium hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              {creatingSharedFromSug ? 'Creating…' : 'Invite to Shared Box'}
            </button>
          </div>
          <div className="mt-2.5 text-center">
            <button
              type="button"
              onClick={() => {
                dismissSuggestion(activeSuggestion.id);
                navigate(`/app/landscape?course=${activeSuggestion.course_id}&node=${activeSuggestion.matched_post_id}`);
              }}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[#697386] dark:text-[#94A3B8] hover:text-[#665CE6] dark:hover:text-[#A59DFF]"
            >
              <Network className="w-3.5 h-3.5" />
              See connection in Idea Landscape
            </button>
          </div>
        </div>
      )}

      {/* Stage 9: Badge Recognition Celebration Popup */}
      {celebratedBadge && (
        <div className="fixed top-20 right-5 z-50 w-[340px] max-w-[calc(100vw-2rem)] bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] shadow-2xl p-4">
          <div className="flex items-start gap-3">
            <RecognitionBadgeGraphic type={celebratedBadge.badge_type} size={42} />
            <div className="flex-1 min-w-0">
              <div className="text-[11.5px] font-semibold text-[#665CE6] dark:text-[#A59DFF]">
                Recognition Earned
              </div>
              <div className="text-[15px] font-bold text-[#202536] dark:text-[#F1F5F9]">
                {celebratedBadge.title} Badge
              </div>
              <p className="mt-1 text-[12.5px] text-[#697386] dark:text-[#94A3B8] leading-snug">
                {celebratedBadge.reason}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissBadgeCelebration}
              className="p-1 text-[#969EAB] hover:text-[#202536] dark:hover:text-[#F1F5F9]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Subtle Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-5 left-5 z-40 space-y-2 max-w-sm">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="flex items-start gap-3 px-4 py-3 rounded-xl bg-white dark:bg-[#161B26] border border-[#E9ECF1] dark:border-[#262F42] shadow-lg"
            >
              <div className="flex-1 min-w-0">
                <div
                  className={`text-[13px] font-semibold ${
                    t.tone === 'error'
                      ? 'text-[#DC2626]'
                      : t.tone === 'success'
                        ? 'text-[#16A34A] dark:text-[#4ADE80]'
                        : 'text-[#202536] dark:text-[#F1F5F9]'
                  }`}
                >
                  {t.title}
                </div>
                {t.description && (
                  <div className="text-[12px] text-[#697386] dark:text-[#94A3B8] mt-0.5 line-clamp-2">
                    {t.description}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-[#969EAB] hover:text-[#202536] dark:hover:text-[#F1F5F9]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
