import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Edit3,
  ExternalLink,
  GitCompare,
  MessageSquare,
  Network,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, getInitials } from '../lib/api';
import { useApp } from '../context/AppContext';
import { EvolutionMilestone, EvolutionProject } from '../types';

type DiagramKind = EvolutionMilestone['diagram_kind'];
type LensFilter = 'all' | 'question' | 'perspective' | 'debate' | 'breakthrough';

const LENS_ITEMS: Array<{ id: LensFilter; label: string; color: string }> = [
  { id: 'all', label: 'All moments', color: '#F4B6CC' },
  { id: 'question', label: 'First sparks', color: '#F5B700' },
  { id: 'perspective', label: 'New angles', color: '#06B6D4' },
  { id: 'debate', label: 'Debates', color: '#E11D48' },
  { id: 'breakthrough', label: 'Breakthroughs', color: '#65A30D' },
];

const DIAGRAM_OPTIONS: Array<{ id: DiagramKind; label: string }> = [
  { id: 'spark', label: 'Spark' },
  { id: 'orbit', label: 'Orbit' },
  { id: 'weave', label: 'Weave' },
  { id: 'vectors', label: 'Three Views' },
  { id: 'lens', label: 'Refocus' },
  { id: 'constellation', label: 'Together' },
];

const classifyMilestoneLens = (m: EvolutionMilestone): LensFilter => {
  if (m.viewpoints && m.viewpoints.length > 0) return 'debate';
  if (m.stage_number === 1) return 'question';
  if (m.stage_number >= 5 || m.diagram_kind === 'constellation' || m.diagram_kind === 'lens') return 'breakthrough';
  return 'perspective';
};

// Expressive minimal circular icon inside each Histography medallion
const MedallionGlyph: React.FC<{ kind: DiagramKind }> = ({ kind }) => (
  <svg viewBox="0 0 40 40" className="w-8 h-8" fill="none" aria-hidden="true">
    {kind === 'spark' && (
      <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
        <circle cx="20" cy="20" r="3.5" fill="currentColor" stroke="none" />
        <line x1="20" y1="6" x2="20" y2="12" />
        <line x1="20" y1="28" x2="20" y2="34" />
        <line x1="6" y1="20" x2="12" y2="20" />
        <line x1="28" y1="20" x2="34" y2="20" />
        <line x1="10" y1="10" x2="14.5" y2="14.5" />
        <line x1="25.5" y1="25.5" x2="30" y2="30" />
      </g>
    )}
    {kind === 'orbit' && (
      <g stroke="currentColor" strokeWidth="1.4">
        <ellipse cx="20" cy="20" rx="13" ry="7" transform="rotate(-30 20 20)" />
        <circle cx="20" cy="20" r="3" fill="currentColor" stroke="none" />
        <circle cx="11" cy="14" r="2.2" fill="white" />
      </g>
    )}
    {kind === 'weave' && (
      <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
        <path d="M 8 28 C 14 14, 26 26, 32 12" />
        <path d="M 8 14 C 14 26, 26 14, 32 28" strokeDasharray="2.5 2.5" />
        <circle cx="20" cy="20" r="3" fill="currentColor" stroke="none" />
      </g>
    )}
    {kind === 'vectors' && (
      <g stroke="currentColor" strokeWidth="1.4">
        <circle cx="14" cy="15" r="5" />
        <circle cx="26" cy="15" r="5" strokeDasharray="2 2" />
        <circle cx="20" cy="26" r="5" />
      </g>
    )}
    {kind === 'lens' && (
      <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
        <path d="M 20 8 C 27 14, 27 26, 20 32 C 13 26, 13 14, 20 8 Z" />
        <line x1="7" y1="20" x2="33" y2="20" />
        <circle cx="20" cy="20" r="2.5" fill="currentColor" stroke="none" />
      </g>
    )}
    {kind === 'constellation' && (
      <g stroke="currentColor" strokeWidth="1.3">
        <circle cx="13" cy="14" r="2.6" fill="currentColor" />
        <circle cx="27" cy="14" r="2.6" fill="currentColor" />
        <circle cx="13" cy="26" r="2.6" fill="currentColor" />
        <circle cx="27" cy="26" r="2.6" fill="currentColor" />
        <line x1="13" y1="14" x2="27" y2="14" />
        <line x1="13" y1="14" x2="13" y2="26" />
        <line x1="27" y1="14" x2="27" y2="26" />
        <line x1="13" y1="26" x2="27" y2="26" />
        <line x1="13" y1="14" x2="27" y2="26" strokeDasharray="2 2" />
      </g>
    )}
  </svg>
);

const WAVE_W = 1220;
const WAVE_H = 540;
const CENTER_Y = 268;

export const IdeaEvolutionPage: React.FC = () => {
  const { pushToast } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [projects, setProjects] = useState<EvolutionProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [activeLens, setActiveLens] = useState<LensFilter>('all');
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);
  const [hoveredX, setHoveredX] = useState<number | null>(null);

  // Clean overlays (Start vs Now comparison, AI Summary drawer, Add Moment modal)
  const [compareOpen, setCompareOpen] = useState(false);
  const [synthesisOpen, setSynthesisOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);

  // AI synthesis edit & regenerate state
  const [editingSynthesis, setEditingSynthesis] = useState(false);
  const [synthesisDraft, setSynthesisDraft] = useState('');
  const [savingSynthesis, setSavingSynthesis] = useState(false);
  const [regeneratingSynthesis, setRegeneratingSynthesis] = useState(false);

  // Add Milestone form state
  const [submittingMilestone, setSubmittingMilestone] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formStageLabel, setFormStageLabel] = useState('');
  const [formWhatHappened, setFormWhatHappened] = useState('');
  const [formPerspective, setFormPerspective] = useState('');
  const [formHowChanged, setFormHowChanged] = useState('');
  const [formUpdatedQuestion, setFormUpdatedQuestion] = useState('');
  const [formLinkedPostId, setFormLinkedPostId] = useState('');
  const [formResourceTitle, setFormResourceTitle] = useState('');
  const [formResourceUrl, setFormResourceUrl] = useState('');
  const [formDiagramKind, setFormDiagramKind] = useState<DiagramKind>('lens');

  const svgRef = useRef<SVGSVGElement | null>(null);

  const loadEvolution = async (preferredId?: string) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ projects: EvolutionProject[] }>('/api/evolution');
      const list = res.projects || [];
      setProjects(list);

      const paramId = preferredId || searchParams.get('project') || selectedProjectId;
      const chosen = list.find((p) => p.id === paramId) || list[0];
      if (chosen) {
        setSelectedProjectId(chosen.id);
        setSynthesisDraft(chosen.ai_synthesis || '');
      }
    } catch (err: any) {
      pushToast({ title: 'Could not load Idea Evolution', description: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvolution();
  }, []);

  const currentProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0] || null,
    [projects, selectedProjectId]
  );

  useEffect(() => {
    if (currentProject) {
      setSynthesisDraft(currentProject.ai_synthesis || '');
    }
  }, [currentProject?.id, currentProject?.ai_synthesis]);

  // Compute horizontal positions for every milestone along the blush-pink Histography wave
  const stageCoords = useMemo(() => {
    if (!currentProject || currentProject.milestones.length === 0) return [];
    const list = currentProject.milestones;
    const padX = 115;
    const span = WAVE_W - padX * 2;
    return list.map((m, idx) => {
      const t = list.length === 1 ? 0.5 : idx / (list.length - 1);
      const x = padX + t * span;
      // Gentle artistic vertical wave offset
      const yOffset = idx % 2 === 0 ? -12 : 14;
      const y = CENTER_Y + yOffset;
      const lens = classifyMilestoneLens(m);
      return { milestone: m, x, y, t, lens };
    });
  }, [currentProject]);

  // Generate Histography-inspired flowing dot-matrix soundwave!
  // Dot density swells dramatically around debates, collaborative spikes, and breakthroughs.
  const waveformDots = useMemo(() => {
    if (stageCoords.length === 0) return [];
    const dots: Array<{
      x: number;
      y: number;
      colIdx: number;
      nearestMilestoneId: string;
      nearestLens: LensFilter;
      intensity: number;
    }> = [];

    const totalCols = 96;
    const colSpacing = (WAVE_W - 44) / totalCols;

    for (let c = 0; c <= totalCols; c++) {
      const x = 22 + c * colSpacing;
      // Find influence of nearby milestones to determine amplitude (collaboration intensity!)
      let nearest = stageCoords[0];
      let minDist = Infinity;
      let amplitude = 18;

      stageCoords.forEach((sc, idx) => {
        const d = Math.abs(x - sc.x);
        if (d < minDist) {
          minDist = d;
          nearest = sc;
        }
        // Progressive growth from early solo spark -> rich intense later collaboration
        const baseEnergy = 26 + idx * 24 + (sc.milestone.viewpoints.length > 0 ? 58 : 0);
        const gaussian = Math.exp(-(d * d) / (2 * 64 * 64));
        amplitude += baseEnergy * gaussian;
      });

      // Organic rhythmic harmonic modulation (like Histography's jagged vertical spikes!)
      const spike =
        Math.abs(Math.sin(c * 1.37) * 26 + Math.cos(c * 2.91) * 18) +
        (c % 7 === 0 ? 34 : 0) +
        (c % 11 === 0 ? 22 : 0);

      const finalHalfHeight = Math.min(205, Math.max(14, amplitude * 0.68 + spike * (0.45 + (c / totalCols) * 0.9)));
      const rowStep = 7.4;
      const numRowsEachSide = Math.max(1, Math.floor(finalHalfHeight / rowStep));

      // Slightly asymmetric top/bottom feel just like Histography
      const topRows = Math.max(1, Math.round(numRowsEachSide * (0.85 + Math.sin(c * 0.9) * 0.2)));
      const botRows = Math.max(1, Math.round(numRowsEachSide * (0.82 + Math.cos(c * 0.7) * 0.22)));

      for (let r = -topRows; r <= botRows; r++) {
        // Skip very center line sparsely when near a medallion for breathable visual contrast
        const y = CENTER_Y + r * rowStep;
        if (y < 24 || y > WAVE_H - 28) continue;
        const distFromCenter = Math.abs(r) / Math.max(topRows, botRows, 1);
        dots.push({
          x,
          y,
          colIdx: c,
          nearestMilestoneId: nearest.milestone.id,
          nearestLens: nearest.lens,
          intensity: 1 - distFromCenter * 0.55,
        });
      }
    }
    return dots;
  }, [stageCoords]);

  const lensCounts = useMemo(() => {
    const counts: Record<LensFilter, number> = {
      all: stageCoords.length,
      question: 0,
      perspective: 0,
      debate: 0,
      breakthrough: 0,
    };
    stageCoords.forEach((sc) => {
      counts[sc.lens] += 1;
    });
    return counts;
  }, [stageCoords]);

  const selectedStageObj = useMemo(
    () => stageCoords.find((s) => s.milestone.id === selectedMilestoneId) || null,
    [stageCoords, selectedMilestoneId]
  );

  const hoveredStageLabel = useMemo(() => {
    if (hoveredX === null || stageCoords.length === 0) return null;
    let best = stageCoords[0];
    let bestD = Infinity;
    for (const sc of stageCoords) {
      const d = Math.abs(sc.x - hoveredX);
      if (d < bestD) {
        bestD = d;
        best = sc;
      }
    }
    return best;
  }, [hoveredX, stageCoords]);

  const handleStepMilestone = (dir: -1 | 1) => {
    if (stageCoords.length === 0) return;
    if (!selectedMilestoneId) {
      setSelectedMilestoneId(stageCoords[0].milestone.id);
      return;
    }
    const idx = stageCoords.findIndex((s) => s.milestone.id === selectedMilestoneId);
    const nextIdx = (idx + dir + stageCoords.length) % stageCoords.length;
    setSelectedMilestoneId(stageCoords[nextIdx].milestone.id);
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * WAVE_W;
    setHoveredX(Math.max(10, Math.min(WAVE_W - 10, relX)));
  };

  const handleSaveSynthesis = async () => {
    if (!currentProject || !synthesisDraft.trim()) return;
    setSavingSynthesis(true);
    try {
      const res = await apiFetch<{ ai_synthesis: string }>(`/api/evolution/${currentProject.id}/synthesis`, {
        method: 'PATCH',
        body: JSON.stringify({ aiSynthesis: synthesisDraft.trim() }),
      });
      setProjects((prev) =>
        prev.map((p) => (p.id === currentProject.id ? { ...p, ai_synthesis: res.ai_synthesis } : p))
      );
      setEditingSynthesis(false);
      pushToast({ title: 'Summary saved', tone: 'success' });
    } catch (err: any) {
      pushToast({ title: 'Could not save summary', description: err.message, tone: 'error' });
    } finally {
      setSavingSynthesis(false);
    }
  };

  const handleRegenerateSynthesis = async () => {
    if (!currentProject || regeneratingSynthesis) return;
    setRegeneratingSynthesis(true);
    try {
      const res = await apiFetch<{ ai_synthesis: string }>(
        `/api/evolution/${currentProject.id}/synthesize`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setProjects((prev) =>
        prev.map((p) => (p.id === currentProject.id ? { ...p, ai_synthesis: res.ai_synthesis } : p))
      );
      setSynthesisDraft(res.ai_synthesis);
      setEditingSynthesis(false);
      pushToast({ title: 'Summary refreshed from recorded moments', tone: 'success' });
    } catch (err: any) {
      pushToast({ title: 'Could not refresh summary', description: err.message, tone: 'error' });
    } finally {
      setRegeneratingSynthesis(false);
    }
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProject || !formTitle.trim() || !formWhatHappened.trim()) return;
    setSubmittingMilestone(true);
    try {
      const created = await apiFetch<{ id: string }>(`/api/evolution/${currentProject.id}/milestones`, {
        method: 'POST',
        body: JSON.stringify({
          title: formTitle.trim(),
          stageLabel: formStageLabel.trim() || undefined,
          whatHappened: formWhatHappened.trim(),
          perspectiveIntroduced: formPerspective.trim(),
          howItChanged: formHowChanged.trim(),
          updatedQuestion: formUpdatedQuestion.trim() || undefined,
          linkedPostId: formLinkedPostId || null,
          linkedResourceTitle: formResourceTitle.trim(),
          linkedResourceUrl: formResourceUrl.trim(),
          diagramKind: formDiagramKind,
        }),
      });
      setAddModalOpen(false);
      setFormTitle('');
      setFormStageLabel('');
      setFormWhatHappened('');
      setFormPerspective('');
      setFormHowChanged('');
      setFormUpdatedQuestion('');
      setFormLinkedPostId('');
      setFormResourceTitle('');
      setFormResourceUrl('');
      await loadEvolution(currentProject.id);
      if (created?.id) setSelectedMilestoneId(created.id);
      pushToast({ title: 'Moment added to timeline', tone: 'success' });
    } catch (err: any) {
      pushToast({ title: 'Could not add moment', description: err.message, tone: 'error' });
    } finally {
      setSubmittingMilestone(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center bg-[#F4B6CC] dark:bg-[#1B111A]">
        <div className="text-[14px] font-medium text-[#2A1922] dark:text-[#F4B6CC]">Loading timeline…</div>
      </div>
    );
  }

  if (!currentProject) {
    return (
      <div className="p-8 text-center text-[#6E6E73]">No timelines available yet.</div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex flex-col lg:flex-row bg-[#F4B6CC] dark:bg-[#1B111A] text-[#1E191D] dark:text-[#F8ECF2] overflow-hidden">
      {/* ================================================================= */}
      {/* HISTOGRAPHY-INSPIRED CHARCOAL INDEX RAIL (LEFT)                   */}
      {/* ================================================================= */}
      <aside className="lg:w-[238px] shrink-0 bg-[#232429] text-[#F5F5F7] flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-white/[0.08]">
        <div className="p-5 space-y-6">
          {/* Expressive Editorial Title */}
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#F4B6CC]">
              Idea Evolution
            </div>
            <h1 className="font-display text-[23px] font-bold leading-[1.1] tracking-[-0.02em] text-white">
              {currentProject.title}
            </h1>
            {projects.length > 1 && (
              <select
                aria-label="Switch timeline"
                value={currentProject.id}
                onChange={(e) => {
                  setSelectedProjectId(e.target.value);
                  setSearchParams({ project: e.target.value });
                  setSelectedMilestoneId(null);
                  setCompareOpen(false);
                }}
                className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-white/[0.08] text-[12px] text-white/90 focus:outline-none cursor-pointer"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id} className="text-[#1D1D1F]">
                    {p.course_code}: {p.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Interactive Lens Index (like Histography's left category counts) */}
          <nav aria-label="Filter timeline moments" className="divide-y divide-white/[0.08]">
            {LENS_ITEMS.map((item) => {
              const active = activeLens === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveLens(item.id)}
                  className={`w-full py-2.5 flex items-center justify-between text-left transition-colors ${
                    active ? 'text-white' : 'text-white/55 hover:text-white/90'
                  }`}
                >
                  <span className="flex items-center gap-2 text-[12.5px] font-medium">
                    <span
                      className="w-2 h-2 rounded-full transition-transform"
                      style={{
                        backgroundColor: item.color,
                        transform: active ? 'scale(1.25)' : 'scale(0.85)',
                        opacity: active ? 1 : 0.5,
                      }}
                    />
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono text-[11.5px] tabular-nums opacity-70">{lensCounts[item.id]}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Action Buttons */}
          <div className="space-y-2 pt-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                setCompareOpen((v) => !v);
                setSynthesisOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[12.5px] font-medium transition-colors ${
                compareOpen
                  ? 'bg-[#F4B6CC] text-[#1D1D1F]'
                  : 'bg-white/[0.08] text-white hover:bg-white/[0.14]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <GitCompare className="w-3.5 h-3.5" />
                <span>Start vs Now</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 opacity-60" />
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                setSynthesisOpen((v) => !v);
                setCompareOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[12.5px] font-medium transition-colors ${
                synthesisOpen
                  ? 'bg-[#F4B6CC] text-[#1D1D1F]'
                  : 'bg-white/[0.08] text-white hover:bg-white/[0.14]'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Story Summary</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 opacity-60" />
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setAddModalOpen(true)}
              className="w-full flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white text-[#1D1D1F] text-[12.5px] font-semibold hover:bg-[#F4B6CC] transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Moment</span>
            </motion.button>
          </div>
        </div>

        {/* Quiet Bottom Links */}
        <div className="px-5 py-4 border-t border-white/[0.08] flex items-center justify-between text-[12px] text-white/60">
          <Link
            to={`/app/landscape?course=${currentProject.course_id}`}
            className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
          >
            <Network className="w-3.5 h-3.5" />
            <span>Idea Map</span>
          </Link>
          {currentProject.shared_box_id && (
            <Link
              to={`/app/shared-boxes/${currentProject.shared_box_id}`}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Shared Box</span>
            </Link>
          )}
        </div>
      </aside>

      {/* ================================================================= */}
      {/* BLUSH-PINK DOT-WAVEFORM MAIN STAGE                                */}
      {/* ================================================================= */}
      <div className="flex-1 flex flex-col relative min-w-0 bg-[radial-gradient(ellipse_at_top_center,#F9CBDC_0%,#F3B2CA_55%,#ECA3BE_100%)] dark:bg-[radial-gradient(ellipse_at_top_center,#2C1829_0%,#1D111C_60%,#150C15_100%)]">
        {/* Whisper Top Meta Row (Histography style: quiet, airy, zero clutter) */}
        <div className="px-6 pt-4 pb-1 flex items-center justify-between gap-4 text-[12px] text-[#3B212E]/75 dark:text-[#F4B6CC]/80">
          <span className="truncate font-medium">
            Click any dot or medallion to explore how thinking shifted
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleStepMilestone(-1)}
              className="p-1.5 rounded-full bg-white/50 dark:bg-white/10 hover:bg-white/80 dark:hover:bg-white/20 text-[#1D1D1F] dark:text-white transition-colors"
              aria-label="Previous moment"
              title="Previous moment"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleStepMilestone(1)}
              className="p-1.5 rounded-full bg-white/50 dark:bg-white/10 hover:bg-white/80 dark:hover:bg-white/20 text-[#1D1D1F] dark:text-white transition-colors"
              aria-label="Next moment"
              title="Next moment"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Main Interactive Dot-Wave SVG Canvas */}
        <div className="flex-1 relative flex items-center justify-center px-2 sm:px-4 py-2 min-h-[430px]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${WAVE_W} ${WAVE_H}`}
            className="w-full h-full max-h-[600px] select-none cursor-crosshair"
            onMouseMove={handleSvgMouseMove}
            onMouseLeave={() => setHoveredX(null)}
            aria-label="Interactive dot-based Idea Evolution timeline"
          >
            {/* 1. Flowing Dot-Matrix Waveform (Histography density language!) */}
            <g>
              {waveformDots.map((dot, idx) => {
                const matchesLens = activeLens === 'all' || dot.nearestLens === activeLens;
                const nearCursor = hoveredX !== null && Math.abs(dot.x - hoveredX) < 28;
                const nearSelected = selectedMilestoneId === dot.nearestMilestoneId;

                return (
                  <circle
                    key={idx}
                    cx={dot.x}
                    cy={dot.y}
                    r={nearCursor ? 2.6 : nearSelected ? 2.35 : 1.95}
                    className="fill-[#2B1B24] dark:fill-[#F7C5D8] transition-opacity duration-150 cursor-pointer"
                    fillOpacity={
                      !matchesLens
                        ? 0.08
                        : nearCursor
                          ? 0.92
                          : nearSelected
                            ? 0.68
                            : 0.25 + dot.intensity * 0.42
                    }
                    onClick={() => {
                      setCompareOpen(false);
                      setSynthesisOpen(false);
                      setSelectedMilestoneId(dot.nearestMilestoneId);
                    }}
                  />
                );
              })}
            </g>

            {/* 2. Subtle Flowing Branching Story Paths Connecting Milestones */}
            <g className="pointer-events-none">
              {stageCoords.map((sc, idx) => {
                if (idx === stageCoords.length - 1) return null;
                const next = stageCoords[idx + 1];
                const midX = (sc.x + next.x) / 2;
                const isDebateBranch = next.milestone.viewpoints.length > 0 || sc.milestone.viewpoints.length > 0;

                return (
                  <g key={`path-${sc.milestone.id}`}>
                    <path
                      d={`M ${sc.x} ${sc.y} C ${midX} ${sc.y}, ${midX} ${next.y}, ${next.x} ${next.y}`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.6}
                      strokeOpacity={0.45}
                      className="text-[#2B1B24] dark:text-[#F4B6CC]"
                    />
                    {/* Expressive diverging upper & lower perspective arcs around Debate stage! */}
                    {isDebateBranch && (
                      <>
                        <path
                          d={`M ${sc.x} ${sc.y} Q ${midX} ${CENTER_Y - 108} ${next.x} ${next.y}`}
                          fill="none"
                          stroke="#E11D48"
                          strokeWidth={1.35}
                          strokeDasharray="4 4"
                          strokeOpacity={0.62}
                        />
                        <path
                          d={`M ${sc.x} ${sc.y} Q ${midX} ${CENTER_Y + 108} ${next.x} ${next.y}`}
                          fill="none"
                          stroke="#0D9488"
                          strokeWidth={1.35}
                          strokeDasharray="4 4"
                          strokeOpacity={0.62}
                        />
                      </>
                    )}
                  </g>
                );
              })}
            </g>

            {/* 3. Histography Vertical White Hairline Scrubber */}
            {hoveredX !== null && hoveredStageLabel && (
              <g className="pointer-events-none">
                <line
                  x1={hoveredX}
                  y1={28}
                  x2={hoveredX}
                  y2={WAVE_H - 18}
                  stroke="#FFFFFF"
                  strokeWidth={1.3}
                  strokeOpacity={0.85}
                />
                <circle cx={hoveredX} cy={36} r={3.5} fill="#FFFFFF" />
                <rect
                  x={Math.min(WAVE_W - 118, Math.max(8, hoveredX - 48))}
                  y={6}
                  width={96}
                  height={20}
                  rx={4}
                  fill="#FFFFFF"
                />
                <text
                  x={Math.min(WAVE_W - 70, Math.max(56, hoveredX))}
                  y={19.5}
                  textAnchor="middle"
                  className="fill-[#1D1D1F] text-[10.5px] font-mono font-semibold"
                >
                  {hoveredStageLabel.milestone.event_date}
                </text>
              </g>
            )}

            {/* 4. Interactive Milestone Medallions (Histography circles + crisp white caption cards) */}
            {stageCoords.map(({ milestone, x, y, lens }) => {
              const isSelected = selectedMilestoneId === milestone.id;
              const matchesLens = activeLens === 'all' || lens === activeLens;
              const isDebate = milestone.viewpoints.length > 0;
              const shortLabel = milestone.stage_label.length > 22 ? `${milestone.stage_label.slice(0, 21)}…` : milestone.stage_label;

              return (
                <g
                  key={milestone.id}
                  transform={`translate(${x}, ${y})`}
                  className="cursor-pointer transition-opacity duration-200"
                  style={{ opacity: matchesLens ? 1 : 0.25 }}
                  onClick={() => {
                    setCompareOpen(false);
                    setSynthesisOpen(false);
                    setSelectedMilestoneId(isSelected ? null : milestone.id);
                  }}
                >
                  {/* Active halo pulse ring */}
                  {isSelected && (
                    <circle r={42} fill="#FFFFFF" fillOpacity={0.35} stroke="#FFFFFF" strokeWidth={1.8} />
                  )}

                  {/* Sculptural Medallion Circle */}
                  <circle
                    r={isSelected ? 33 : 29}
                    fill={isDebate ? '#1F1B24' : '#261D26'}
                    stroke="#FFFFFF"
                    strokeWidth={isSelected ? 3.5 : 2.5}
                  />

                  {/* Expressive Vector Glyph inside medallion */}
                  <g transform="translate(-16, -16)" className="text-[#F8C8DA]">
                    <MedallionGlyph kind={milestone.diagram_kind} />
                  </g>

                  {/* Tiny crisp stage number pill on top-right of medallion */}
                  <circle cx={22} cy={-22} r={11} fill="#FFFFFF" />
                  <text
                    x={22}
                    y={-18.5}
                    textAnchor="middle"
                    className="fill-[#1D1D1F] text-[9.5px] font-mono font-bold"
                  >
                    {String(milestone.stage_number).padStart(2, '0')}
                  </text>

                  {/* Crisp White Histography Caption Plate directly below medallion */}
                  <g transform="translate(-62, 38)">
                    <rect
                      width={124}
                      height={42}
                      rx={8}
                      fill="#FFFFFF"
                      fillOpacity={isSelected ? 1 : 0.94}
                      stroke={isSelected ? '#1D1D1F' : 'rgba(0,0,0,0.06)'}
                      strokeWidth={isSelected ? 1.5 : 0.8}
                    />
                    <text x={10} y={17} className="fill-[#1D1D1F] text-[10.5px] font-bold">
                      {shortLabel}
                    </text>
                    <text x={10} y={32} className="fill-[#B83B6A] text-[10px] font-mono">
                      {milestone.event_date}
                      {milestone.contributor_name ? ` · ${milestone.contributor_name.split(' ')[0]}` : ''}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {/* =============================================================== */}
          {/* PROGRESSIVE STORY REVEAL CARD (The Pudding style, on select!)   */}
          {/* =============================================================== */}
          <AnimatePresence>
            {selectedStageObj && (
              <motion.div
                key={selectedStageObj.milestone.id}
                initial={{ opacity: 0, y: 24, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="absolute bottom-4 left-4 right-4 lg:left-8 lg:right-8 z-30 max-w-4xl mx-auto bg-white/95 dark:bg-[#17131D]/96 backdrop-blur-2xl rounded-3xl border border-black/[0.08] dark:border-white/[0.12] shadow-[0_20px_60px_rgba(32,12,24,0.22)] p-5 sm:p-6 max-h-[68vh] overflow-y-auto"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#B83B6A] dark:text-[#F4B6CC] font-mono">
                      <span>Stage {String(selectedStageObj.milestone.stage_number).padStart(2, '0')}</span>
                      <span>·</span>
                      <span>{selectedStageObj.milestone.event_date}</span>
                      {selectedStageObj.milestone.contributor_name && (
                        <>
                          <span>·</span>
                          <span className="font-sans font-medium text-[#1D1D1F] dark:text-white">
                            {selectedStageObj.milestone.contributor_name}
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="text-[19px] font-bold tracking-tight text-[#1D1D1F] dark:text-white">
                      {selectedStageObj.milestone.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStepMilestone(-1)}
                      className="p-2 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1]"
                      aria-label="Previous stage"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepMilestone(1)}
                      className="p-2 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1]"
                      aria-label="Next stage"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMilestoneId(null)}
                      className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#86868B]"
                      aria-label="Close"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Concise Story Shift */}
                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-[13.5px] leading-relaxed">
                  <div>
                    <div className="text-[11.5px] font-medium text-[#86868B] mb-1">What happened</div>
                    <p className="text-[#3A3A3C] dark:text-[#E5E5EA]">{selectedStageObj.milestone.what_happened}</p>
                  </div>
                  <div>
                    <div className="text-[11.5px] font-medium text-[#B83B6A] dark:text-[#F4B6CC] mb-1">
                      How thinking changed
                    </div>
                    <p className="font-medium text-[#1D1D1F] dark:text-white">
                      {selectedStageObj.milestone.how_it_changed}
                    </p>
                  </div>
                </div>

                {/* Preserved Multi-Viewpoint Disagreement (Stage 04!) */}
                {selectedStageObj.milestone.viewpoints.length > 0 && (
                  <div className="mt-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
                    <div className="text-[12px] font-medium text-[#E11D48] dark:text-[#FDA4AF] mb-2.5">
                      Three different takes — all kept visible
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {selectedStageObj.milestone.viewpoints.map((vp, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-2xl bg-[#FDF2F7] dark:bg-white/[0.05] space-y-1"
                        >
                          <div className="text-[13px] font-semibold text-[#1D1D1F] dark:text-white">{vp.author}</div>
                          <div className="text-[11.5px] font-medium text-[#B83B6A] dark:text-[#F4B6CC]">{vp.stance}</div>
                          <p className="text-[12px] text-[#515154] dark:text-[#C7C7CC] leading-snug">{vp.summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Direct Action Links */}
                <div className="mt-4 pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-wrap items-center gap-2.5">
                  {selectedStageObj.milestone.linked_post_id && (
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/app/courses/${selectedStageObj.milestone.linked_post_course_id || currentProject.course_id}/posts/${selectedStageObj.milestone.linked_post_id}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1D1D1F] dark:bg-white text-white dark:text-[#1D1D1F] text-[12.5px] font-semibold"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Open discussion</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {selectedStageObj.milestone.linked_resource_url && (
                    <a
                      href={selectedStageObj.milestone.linked_resource_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-black/[0.05] dark:bg-white/[0.09] text-[12.5px] font-medium"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{selectedStageObj.milestone.linked_resource_title || 'Resource'}</span>
                      <ExternalLink className="w-3 h-3 opacity-60" />
                    </a>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* =============================================================== */}
          {/* START VS NOW TRANSFORMATION OVERLAY                             */}
          {/* =============================================================== */}
          <AnimatePresence>
            {compareOpen && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
                className="absolute inset-4 sm:inset-8 z-30 flex items-center justify-center pointer-events-none"
              >
                <div className="pointer-events-auto w-full max-w-3xl bg-white/96 dark:bg-[#17131D]/96 backdrop-blur-2xl rounded-3xl border border-black/[0.08] dark:border-white/[0.12] shadow-2xl p-6 space-y-5 max-h-full overflow-y-auto">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[18px] font-bold">How the question transformed</h2>
                    <button
                      type="button"
                      onClick={() => setCompareOpen(false)}
                      className="p-1.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#86868B]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] space-y-2">
                      <div className="text-[11.5px] font-mono text-[#86868B]">Where it started</div>
                      <p className="text-[16px] font-medium leading-snug">“{currentProject.original_question}”</p>
                      <p className="text-[13px] text-[#6E6E73] dark:text-[#98989D]">{currentProject.original_summary}</p>
                    </div>
                    <div className="p-4 rounded-2xl bg-[#FDF2F7] dark:bg-[#2A1926] space-y-2">
                      <div className="text-[11.5px] font-mono text-[#B83B6A] dark:text-[#F4B6CC]">Where it is now</div>
                      <p className="text-[16px] font-semibold leading-snug">“{currentProject.current_question}”</p>
                      <p className="text-[13px] text-[#515154] dark:text-[#E5E5EA]">{currentProject.current_summary}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-black/[0.06] dark:border-white/[0.08] text-[13px]">
                    <div>
                      <div className="text-[12px] font-semibold mb-1.5">Still open</div>
                      <ul className="space-y-1 text-[#515154] dark:text-[#C7C7CC]">
                        {currentProject.remaining_questions.map((q, i) => (
                          <li key={i}>· {q}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <div className="text-[12px] font-semibold mb-1.5">Next steps</div>
                      <ul className="space-y-1 text-[#515154] dark:text-[#C7C7CC]">
                        {currentProject.next_steps.map((s, i) => (
                          <li key={i}>· {s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* =============================================================== */}
          {/* EDITABLE TRACEABLE AI SYNTHESIS OVERLAY                         */}
          {/* =============================================================== */}
          <AnimatePresence>
            {synthesisOpen && (
              <motion.div
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24 }}
                className="absolute top-4 right-4 bottom-4 z-30 w-[400px] max-w-[calc(100%-2rem)] bg-white/96 dark:bg-[#17131D]/96 backdrop-blur-2xl rounded-3xl border border-black/[0.08] dark:border-white/[0.12] shadow-2xl flex flex-col overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-[15px]">
                    <Sparkles className="w-4 h-4 text-[#B83B6A]" />
                    <span>Story Summary</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={regeneratingSynthesis}
                      onClick={handleRegenerateSynthesis}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-[11.5px] font-medium"
                    >
                      <RefreshCw className={`w-3 h-3 ${regeneratingSynthesis ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                    {!editingSynthesis && (
                      <button
                        type="button"
                        onClick={() => {
                          setSynthesisDraft(currentProject.ai_synthesis || '');
                          setEditingSynthesis(true);
                        }}
                        className="p-1.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
                        title="Edit summary"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSynthesisOpen(false)}
                      className="p-1.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#86868B]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  <div className="flex items-start gap-2 text-[12px] text-[#6E6E73] dark:text-[#98989D]">
                    <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                    <span>Grounded only in recorded moments — editable anytime, never shown as a student quote.</span>
                  </div>

                  {editingSynthesis ? (
                    <div className="space-y-3">
                      <textarea
                        rows={10}
                        value={synthesisDraft}
                        onChange={(e) => setSynthesisDraft(e.target.value)}
                        className="w-full p-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] text-[13.5px] leading-relaxed focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingSynthesis(false)}
                          className="px-3.5 py-1.5 rounded-full text-[12.5px] text-[#6E6E73]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingSynthesis}
                          onClick={handleSaveSynthesis}
                          className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-[#1D1D1F] dark:bg-white text-white dark:text-[#1D1D1F] text-[12.5px] font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[13.5px] leading-[1.68] text-[#3A3A3C] dark:text-[#E5E5EA] whitespace-pre-line">
                      {currentProject.ai_synthesis}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* =============================================================== */}
        {/* HISTOGRAPHY BOTTOM TIMELINE SCRUBBER STRIP                      */}
        {/* =============================================================== */}
        <div className="h-14 bg-[#232429] border-t border-white/[0.08] px-4 sm:px-6 flex items-center gap-3 overflow-x-auto">
          <span className="text-[11px] font-mono text-white/50 shrink-0 hidden sm:inline">
            {currentProject.milestones[0]?.event_date}
          </span>
          <div className="flex-1 flex items-center justify-between gap-2 min-w-[420px] px-2 py-1.5 rounded-xl bg-[#F4B6CC]/15 border border-[#F4B6CC]/30">
            {stageCoords.map(({ milestone }) => {
              const active = selectedMilestoneId === milestone.id;
              return (
                <button
                  key={milestone.id}
                  type="button"
                  onClick={() => {
                    setCompareOpen(false);
                    setSynthesisOpen(false);
                    setSelectedMilestoneId(milestone.id);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-all whitespace-nowrap ${
                    active
                      ? 'bg-[#F4B6CC] text-[#1D1D1F] font-semibold'
                      : 'text-white/80 hover:bg-white/10'
                  }`}
                >
                  <span className="font-mono text-[10.5px] opacity-75">
                    {String(milestone.stage_number).padStart(2, '0')}
                  </span>
                  <span className="hidden md:inline">{milestone.stage_label}</span>
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-mono text-white/50 shrink-0 hidden sm:inline">
            {currentProject.milestones[currentProject.milestones.length - 1]?.event_date}
          </span>
        </div>
      </div>

      {/* ================================================================= */}
      {/* ADD NEW MOMENT MODAL                                              */}
      {/* ================================================================= */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          onClick={() => setAddModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[88vh] overflow-y-auto bg-white dark:bg-[#17131D] text-[#1D1D1F] dark:text-white rounded-3xl border border-black/[0.08] dark:border-white/[0.12] shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-bold">
                Add Moment {String(currentProject.milestones.length + 1).padStart(2, '0')}
              </h2>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#86868B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateMilestone} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Moment title *"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-[13.5px] focus:outline-none"
                />
                <input
                  type="text"
                  value={formStageLabel}
                  onChange={(e) => setFormStageLabel(e.target.value)}
                  placeholder="Short label (e.g. Studio test)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-[13.5px] focus:outline-none"
                />
              </div>

              <textarea
                required
                rows={2}
                value={formWhatHappened}
                onChange={(e) => setFormWhatHappened(e.target.value)}
                placeholder="What happened? *"
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-[13.5px] focus:outline-none"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <textarea
                  rows={2}
                  value={formPerspective}
                  onChange={(e) => setFormPerspective(e.target.value)}
                  placeholder="New angle introduced"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-[13px] focus:outline-none"
                />
                <textarea
                  rows={2}
                  value={formHowChanged}
                  onChange={(e) => setFormHowChanged(e.target.value)}
                  placeholder="How thinking shifted"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-[13px] focus:outline-none"
                />
              </div>

              <input
                type="text"
                value={formUpdatedQuestion}
                onChange={(e) => setFormUpdatedQuestion(e.target.value)}
                placeholder="Updated research question (optional)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-[13px] focus:outline-none"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={formLinkedPostId}
                  onChange={(e) => setFormLinkedPostId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-[13px] focus:outline-none"
                >
                  <option value="">Link class discussion (optional)</option>
                  {currentProject.availablePosts.map((p) => (
                    <option key={p.id} value={p.id} className="text-[#1D1D1F]">
                      {p.title} ({p.author_name})
                    </option>
                  ))}
                </select>

                <select
                  value={formDiagramKind}
                  onChange={(e) => setFormDiagramKind(e.target.value as DiagramKind)}
                  className="w-full px-3 py-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-[13px] focus:outline-none"
                >
                  {DIAGRAM_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="text-[#1D1D1F]">
                      Icon: {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={formResourceTitle}
                  onChange={(e) => setFormResourceTitle(e.target.value)}
                  placeholder="Resource title (optional)"
                  className="w-full px-3.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-[13px] focus:outline-none"
                />
                <input
                  type="url"
                  value={formResourceUrl}
                  onChange={(e) => setFormResourceUrl(e.target.value)}
                  placeholder="Resource link https://..."
                  className="w-full px-3.5 py-2 rounded-xl bg-black/[0.04] dark:bg-white/[0.07] text-[13px] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-full text-[13px] text-[#86868B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingMilestone}
                  className="px-5 py-2 rounded-full bg-[#1D1D1F] dark:bg-white text-white dark:text-[#1D1D1F] text-[13px] font-semibold disabled:opacity-50"
                >
                  {submittingMilestone ? 'Adding…' : 'Add to Timeline'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
