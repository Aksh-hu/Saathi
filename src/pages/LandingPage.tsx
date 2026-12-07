import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  GitBranch,
  Lock,
  MessageSquare,
  Network,
  Sparkles,
  Users,
} from 'lucide-react';
import { ProviderLogo, SaathiCubeLogo, SaathiWordmark } from '../components/SaathiLogo';
import { useApp } from '../context/AppContext';

export const LandingPage: React.FC = () => {
  const { user, enterAsDefaultUser, pushToast } = useApp();
  const navigate = useNavigate();
  const [entering, setEntering] = React.useState(false);

  const handleEnter = async (destination = '/app') => {
    if (user) {
      navigate(destination);
      return;
    }
    setEntering(true);
    try {
      const authed = await enterAsDefaultUser();
      if (authed) {
        pushToast({ title: `Welcome, ${authed.display_name}`, tone: 'success' });
        navigate(destination);
      } else {
        navigate('/login');
      }
    } catch {
      navigate('/login');
    } finally {
      setEntering(false);
    }
  };

  const quickSpaces = [
    {
      title: 'My Space',
      short: 'Think solo with AI',
      to: '/app/my-space',
      icon: MessageSquare,
      accent: '#6366F1',
      tint: 'bg-[#EEF2FF] dark:bg-[#221F44]',
    },
    {
      title: 'Idea Landscape',
      short: 'See how classmates connect',
      to: '/app/landscape',
      icon: Network,
      accent: '#0EA5E9',
      tint: 'bg-[#E0F2FE] dark:bg-[#112A3A]',
    },
    {
      title: 'Idea Evolution',
      short: 'Watch thinking unfold',
      to: '/app/evolution',
      icon: GitBranch,
      accent: '#EC4899',
      tint: 'bg-[#FCE7F3] dark:bg-[#36172A]',
    },
    {
      title: 'Shared Box',
      short: 'Co-create live together',
      to: '/app/shared-boxes',
      icon: Users,
      accent: '#10B981',
      tint: 'bg-[#D1FAE5] dark:bg-[#102E26]',
    },
  ];

  return (
    <div className="min-h-screen bg-[#FBFBFD] dark:bg-[#0C0E14] text-[#1D1D1F] dark:text-[#F5F5F7] selection:bg-[#EC4899]/20">
      {/* Strict 3-Zone Apple-Clean Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FBFBFD]/80 dark:bg-[#0C0E14]/80 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08]">
        <div className="max-w-6xl mx-auto h-15 px-6 flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <SaathiWordmark size="sm" />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-[13.5px] font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
            <button
              type="button"
              onClick={() => handleEnter('/app/shared-boxes')}
              className="hover:text-[#1D1D1F] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Shared Box
            </button>
            <button
              type="button"
              onClick={() => handleEnter('/app/landscape')}
              className="hover:text-[#1D1D1F] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Idea Landscape
            </button>
            <button
              type="button"
              onClick={() => handleEnter('/app/evolution')}
              className="hover:text-[#1D1D1F] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Idea Evolution
            </button>
            <button
              type="button"
              onClick={() => handleEnter('/app/my-space')}
              className="hover:text-[#1D1D1F] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              My Space
            </button>
          </nav>

          <div className="shrink-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              disabled={entering}
              onClick={() => handleEnter('/app')}
              className="px-4 py-2 rounded-full bg-[#1D1D1F] dark:bg-white text-white dark:text-[#1D1D1F] text-[13px] font-medium hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0"
            >
              {entering ? 'Opening…' : user ? 'Open App' : 'Enter Saathi'}
            </motion.button>
          </div>
        </div>
      </header>

      {/* Centerpiece Starting Stage: Big Animated 3D Logo + Name + Enter */}
      <main className="max-w-5xl mx-auto px-6 pt-12 pb-20 sm:pt-16">
        <section className="flex flex-col items-center text-center">
          {/* Big Animated Logo */}
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex items-center justify-center"
          >
            <motion.div
              animate={{ y: [0, -8, 0] }}
              transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
              className="relative"
            >
              <SaathiCubeLogo size={204} animated />
            </motion.div>
          </motion.div>

          {/* Brand Name & Clear Simple Idea */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="mt-4 space-y-3 max-w-2xl"
          >
            <h1 className="font-display text-[clamp(2.8rem,5.5vw,4.5rem)] font-bold tracking-[-0.04em] leading-[1.02] text-[#1D1D1F] dark:text-white">
              Saathi
            </h1>
            <p className="text-[clamp(1.1rem,2vw,1.45rem)] font-medium tracking-[-0.015em] text-[#515154] dark:text-[#A1A1A6] text-balance">
              Different perspectives. One evolving idea.
            </p>
            <p className="text-[15px] text-[#86868B] dark:text-[#8E8E93] max-w-md mx-auto">
              Think privately with AI, see how your class connects, and build ideas together.
            </p>
          </motion.div>

          {/* Primary Enter Action + Switch Student */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <motion.button
              type="button"
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.97 }}
              disabled={entering}
              onClick={() => handleEnter('/app')}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#1D1D1F] dark:bg-white text-white dark:text-[#1D1D1F] text-[15px] font-semibold shadow-[0_8px_24px_rgba(0,0,0,0.12)] hover:shadow-[0_12px_30px_rgba(0,0,0,0.16)] disabled:opacity-60 transition-all whitespace-nowrap"
            >
              <span>{entering ? 'Opening Saathi…' : user ? `Continue as ${user.display_name}` : 'Enter Saathi'}</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>

            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.12] text-[14.5px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:border-black/20 dark:hover:border-white/25 transition-colors whitespace-nowrap"
              >
                Switch Student
              </Link>
            </motion.div>
          </motion.div>
        </section>

        {/* Interactive Visual Space Buttons (Zero Clutter, Instant Jump) */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-3.5"
        >
          {quickSpaces.map((item) => (
            <motion.button
              key={item.title}
              type="button"
              whileHover={{ y: -4, scale: 1.015 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => handleEnter(item.to)}
              className="group text-left p-5 rounded-3xl bg-white dark:bg-[#16181F] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_2px_14px_rgba(0,0,0,0.03)] hover:shadow-[0_12px_30px_rgba(0,0,0,0.07)] transition-shadow"
            >
              <div className="flex items-center justify-between">
                <div className={`w-11 h-11 rounded-2xl ${item.tint} flex items-center justify-center`}>
                  <item.icon className="w-5 h-5" style={{ color: item.accent }} />
                </div>
                <ArrowRight className="w-4 h-4 text-[#AEAEB2] group-hover:text-[#1D1D1F] dark:group-hover:text-white group-hover:translate-x-0.5 transition-all" />
              </div>
              <div className="mt-4 text-[16px] font-semibold tracking-tight">{item.title}</div>
              <div className="mt-0.5 text-[13px] text-[#6E6E73] dark:text-[#8E8E93]">{item.short}</div>
            </motion.button>
          ))}
        </motion.section>

        {/* Editorial Visual Illustration Showcase */}
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.38, ease: [0.16, 1, 0.3, 1] }}
          className="mt-10 rounded-[28px] overflow-hidden bg-white dark:bg-[#16181F] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_10px_36px_rgba(0,0,0,0.04)]"
        >
          <div className="relative overflow-hidden bg-[#FAF9F6] dark:bg-[#12151D]">
            <motion.img
              src="/src/assets/images/saathi_editorial_banner_1796489035576.jpg"
              alt="Students sharing perspectives around interconnected idea constellations"
              referrerPolicy="no-referrer"
              initial={{ scale: 1.03 }}
              animate={{ scale: 1 }}
              transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
              className="w-full h-[210px] sm:h-[300px] lg:h-[340px] object-cover object-center"
            />
          </div>

          <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 border-t border-black/[0.05] dark:border-white/[0.07] text-[13px] text-[#6E6E73] dark:text-[#98989D]">
            <span className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
              <Lock className="w-3.5 h-3.5 text-[#6366F1]" />
              Private chats stay private. Share only what you pick.
            </span>

            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#EC4899]" />
                Choose your AI:
              </span>
              <span className="inline-flex items-center gap-1.5"><ProviderLogo provider="gemini" size={15} /> Gemini</span>
              <span className="inline-flex items-center gap-1.5"><ProviderLogo provider="openai" size={15} /> OpenAI</span>
              <span className="inline-flex items-center gap-1.5"><ProviderLogo provider="anthropic" size={15} /> Claude</span>
            </div>
          </div>
        </motion.section>
      </main>
    </div>
  );
};
