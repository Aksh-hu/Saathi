import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Compass,
  List,
  Lock,
  MessageSquare,
  RotateCcw,
  Search,
  SlidersHorizontal,
  User as UserIcon,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiFetch, formatRelativeTime, getInitials } from '../lib/api';
import { useApp } from '../context/AppContext';
import {
  BadgeItem,
  LandscapeEdge,
  LandscapeNode,
  LandscapeStudent,
  ResearchCluster,
} from '../types';
import { RecognitionBadgeGraphic } from '../components/SaathiLogo';

interface LandscapeResponse {
  course: { id: string; code: string; title: string; term: string; description: string } | null;
  courses: Array<{ id: string; code: string; title: string }>;
  clusters: ResearchCluster[];
  nodes: LandscapeNode[];
  edges: LandscapeEdge[];
  students: LandscapeStudent[];
  isSampleEnvironment: boolean;
}

interface PublicStudentProfile {
  student: LandscapeStudent & { role: string };
  publishedPosts: Array<{
    id: string;
    course_id: string;
    title: string;
    research_question: string;
    post_type: string;
    cluster_id: string | null;
    helpful_count: number;
    created_at: string;
    course_title: string;
  }>;
  badges: BadgeItem[];
}

type LayoutMode = 'clusters' | 'ring' | 'chronological';
type RelationType = 'shared' | 'complementary' | 'contrasting';

// Vibrant, joyful student-friendly palette inspired by organic network maps
const VIBRANT_PALETTE = [
  { fill: '#F5B700', stroke: '#B47B00' }, // Marigold Yellow
  { fill: '#F97316', stroke: '#C2410C' }, // Warm Tangerine
  { fill: '#65A30D', stroke: '#3F6212' }, // Fresh Apple Green
  { fill: '#0F766E', stroke: '#115E59' }, // Deep Ocean Teal
  { fill: '#06B6D4', stroke: '#0E7490' }, // Bright Turquoise
  { fill: '#9333EA', stroke: '#6B21A8' }, // Berry Violet
  { fill: '#E11D48', stroke: '#9F1239' }, // Ruby Rose
];

const RELATION_META: Record<
  RelationType,
  { label: string; short: string; stroke: string; dash: string; chipClass: string }
> = {
  shared: {
    label: 'Shared interest',
    short: 'Shared',
    stroke: '#6366F1',
    dash: '',
    chipClass: 'text-[#4F46E5] dark:text-[#A5B4FC]',
  },
  complementary: {
    label: 'Builds together',
    short: 'Complementary',
    stroke: '#0D9488',
    dash: '6 4',
    chipClass: 'text-[#0F766E] dark:text-[#5EEAD4]',
  },
  contrasting: {
    label: 'Different take',
    short: 'Contrasting',
    stroke: '#E11D48',
    dash: '2.5 4.5',
    chipClass: 'text-[#E11D48] dark:text-[#FDA4AF]',
  },
};

const CANVAS_W = 1280;
const CANVAS_H = 820;

interface SatelliteDot {
  id: string;
  parentNodeId: string;
  clusterId: string;
  x: number;
  y: number;
  r: number;
  label: string;
}

export const IdeaLandscapePage: React.FC = () => {
  const { user, pushToast } = useApp();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [data, setData] = useState<LandscapeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // View & filter state (keeping Label Visibility slider & all controls!)
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('clusters');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClusterFilter, setSelectedClusterFilter] = useState<string>('all');
  const [selectedStudentFilter, setSelectedStudentFilter] = useState<string>('all');
  const [activeRelations, setActiveRelations] = useState<Record<RelationType, boolean>>({
    shared: true,
    complementary: true,
    contrasting: true,
  });
  const [labelDensity, setLabelDensity] = useState<number>(8);
  const [showEdges, setShowEdges] = useState(true);
  const [controlsOpen, setControlsOpen] = useState(true);

  // Interactive selection state (Kumu + Obsidian progressive disclosure)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    searchParams.get('idea') || searchParams.get('node')
  );
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const [selectedStudentProfile, setSelectedStudentProfile] = useState<PublicStudentProfile | null>(null);
  const [loadingStudent, setLoadingStudent] = useState(false);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [invitingUserId, setInvitingUserId] = useState<string | null>(null);

  // Pan & Zoom
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  const activeCourseId = searchParams.get('course') || '';

  const loadLandscape = useCallback(async (cid: string) => {
    setLoading(true);
    setError('');
    try {
      const url = cid ? `/api/landscape?courseId=${encodeURIComponent(cid)}` : '/api/landscape';
      const res = await apiFetch<LandscapeResponse>(url);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Could not load Idea Landscape.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLandscape(activeCourseId);
  }, [activeCourseId, loadLandscape]);

  // Assign vibrant non-corporate hues to each cluster
  const clusterPalette = useMemo(() => {
    const map = new Map<string, { fill: string; stroke: string }>();
    data?.clusters.forEach((c, idx) => {
      map.set(c.id, VIBRANT_PALETTE[idx % VIBRANT_PALETTE.length]);
    });
    return map;
  }, [data]);

  const openStudentProfile = async (studentUserId: string) => {
    setSelectedNodeId(null);
    setSelectedClusterId(null);
    setLoadingStudent(true);
    try {
      const res = await apiFetch<PublicStudentProfile>(`/api/students/${encodeURIComponent(studentUserId)}/public-profile`);
      setSelectedStudentProfile(res);
    } catch (err: any) {
      pushToast({ title: 'Could not load profile', description: err.message, tone: 'error' });
    } finally {
      setLoadingStudent(false);
    }
  };

  const handleInviteToSharedBox = async (targetUser: { id: string; display_name: string }, contextPost?: LandscapeNode) => {
    if (!data?.course || invitingUserId) return;
    setInvitingUserId(targetUser.id);
    try {
      const firstA = (user?.display_name || 'Aksh').split(' ')[0];
      const firstB = targetUser.display_name.split(' ')[0];
      const res = await apiFetch<{ id: string }>('/api/shared-boxes', {
        method: 'POST',
        body: JSON.stringify({
          courseId: data.course.id,
          sourcePostId: contextPost?.id || null,
          name: `${firstA} & ${firstB} · Shared Exploration`,
          purpose: contextPost
            ? `Exploring "${contextPost.title}" together.`
            : `Started from Idea Landscape.`,
          inviteUserIds: [targetUser.id],
        }),
      });
      pushToast({ title: 'Shared Box ready', description: `Invited ${targetUser.display_name}.`, tone: 'success' });
      navigate(`/app/shared-boxes/${res.id}`);
    } catch (err: any) {
      pushToast({ title: 'Could not create Shared Box', description: err.message, tone: 'error' });
    } finally {
      setInvitingUserId(null);
    }
  };

  // Filtered nodes & edges
  const { visibleNodes, visibleEdges, clusterMap, nodeMap } = useMemo(() => {
    const cMap = new Map<string, ResearchCluster>();
    const nMap = new Map<string, LandscapeNode>();
    if (!data) {
      return {
        visibleNodes: [] as LandscapeNode[],
        visibleEdges: [] as LandscapeEdge[],
        clusterMap: cMap,
        nodeMap: nMap,
      };
    }

    for (const c of data.clusters) cMap.set(c.id, c);
    for (const n of data.nodes) nMap.set(n.id, n);

    const q = searchQuery.trim().toLowerCase();
    const filtered = data.nodes.filter((n) => {
      if (selectedClusterFilter !== 'all' && n.cluster_id !== selectedClusterFilter) return false;
      if (selectedStudentFilter !== 'all' && n.author.id !== selectedStudentFilter) return false;
      if (q) {
        const hay = `${n.title} ${n.research_question} ${n.content} ${n.author.display_name} ${n.author.student_id} ${n.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const visibleIds = new Set(filtered.map((n) => n.id));
    const filteredEdges = data.edges.filter(
      (e) =>
        activeRelations[e.relation_type] &&
        visibleIds.has(e.source_post_id) &&
        visibleIds.has(e.target_post_id)
    );

    return { visibleNodes: filtered, visibleEdges: filteredEdges, clusterMap: cMap, nodeMap: nMap };
  }, [data, searchQuery, selectedClusterFilter, selectedStudentFilter, activeRelations]);

  // Organic multi-dot constellation layout (modeled after vibrant network clusters)
  const layout = useMemo(() => {
    const positions = new Map<string, { x: number; y: number; r: number }>();
    const clusterCenters = new Map<string, { x: number; y: number; labelX: number; labelY: number; count: number }>();
    const satellites: SatelliteDot[] = [];
    const intraLinks: Array<{ x1: number; y1: number; x2: number; y2: number; clusterId: string; parentIds: [string, string] }> = [];

    if (!data || data.clusters.length === 0) {
      return { positions, clusterCenters, satellites, intraLinks };
    }

    const clusters = data.clusters;
    const nodesByCluster = new Map<string, LandscapeNode[]>();
    for (const c of clusters) nodesByCluster.set(c.id, []);
    for (const n of data.nodes) {
      const list = nodesByCluster.get(n.cluster_id) || nodesByCluster.get(clusters[0].id)!;
      list.push(n);
    }

    if (layoutMode === 'clusters') {
      // Organic asymmetrical archipelago like our reference network graph
      const sevenOrganic: Array<{ cx: number; cy: number; lx: number; ly: number }> = [
        { cx: 295, cy: 205, lx: 155, ly: 118 }, // Marigold top-left
        { cx: 520, cy: 255, lx: 505, ly: 122 }, // Tangerine upper-mid
        { cx: 880, cy: 175, lx: 1035, ly: 110 }, // Apple green top-right
        { cx: 290, cy: 525, lx: 165, ly: 635 }, // Ocean teal lower-left
        { cx: 615, cy: 645, lx: 470, ly: 755 }, // Turquoise bottom-center
        { cx: 925, cy: 430, lx: 1110, ly: 350 }, // Berry violet mid-right
        { cx: 1010, cy: 655, lx: 1145, ly: 752 }, // Ruby rose bottom-right
      ];

      clusters.forEach((cl, idx) => {
        const list = nodesByCluster.get(cl.id) || [];
        let cx: number;
        let cy: number;
        let lx: number;
        let ly: number;

        if (clusters.length === 7) {
          ({ cx, cy, lx, ly } = sevenOrganic[idx]);
        } else if (clusters.length === 3) {
          const tri = [
            { cx: 360, cy: 295, lx: 210, ly: 185 },
            { cx: 910, cy: 290, lx: 1040, ly: 185 },
            { cx: 640, cy: 595, lx: 640, ly: 740 },
          ];
          ({ cx, cy, lx, ly } = tri[idx]);
        } else {
          const angle = (idx / clusters.length) * Math.PI * 2 - Math.PI / 2;
          cx = CANVAS_W / 2 + Math.cos(angle) * 355;
          cy = CANVAS_H / 2 + Math.sin(angle) * 240;
          lx = CANVAS_W / 2 + Math.cos(angle) * 465;
          ly = CANVAS_H / 2 + Math.sin(angle) * 315;
        }

        clusterCenters.set(cl.id, { x: cx, y: cy, labelX: lx, labelY: ly, count: list.length });

        const clusterNodePositions: Array<{ id: string; x: number; y: number; r: number }> = [];

        list.forEach((node, nIdx) => {
          const r = Math.min(24, Math.max(15, 14 + node.connection_count * 1.9 + Math.min(node.helpful_count, 8) * 0.4));
          let nx = cx;
          let ny = cy;
          if (list.length > 1) {
            const stepAngle = (nIdx / list.length) * Math.PI * 2 - 0.5 + idx * 0.7;
            const spreadX = list.length === 2 ? 54 : 68;
            const spreadY = list.length === 2 ? 38 : 50;
            nx = cx + Math.cos(stepAngle) * spreadX;
            ny = cy + Math.sin(stepAngle) * spreadY;
          }
          positions.set(node.id, { x: nx, y: ny, r });
          clusterNodePositions.push({ id: node.id, x: nx, y: ny, r });

          // Generate organic companion satellite dots from this idea's real tags & discussion activity
          const tagCount = Math.min(5, Math.max(3, node.tags.length + Math.min(2, node.comment_count)));
          for (let s = 0; s < tagCount; s++) {
            const seed = (idx + 1) * 19 + (nIdx + 1) * 11 + s * 29;
            const ang = ((s / tagCount) * Math.PI * 2) + ((seed % 10) * 0.14);
            const dist = r + 24 + (seed % 26);
            const sx = nx + Math.cos(ang) * dist;
            const sy = ny + Math.sin(ang) * dist;
            const sr = 5.5 + (seed % 5);
            satellites.push({
              id: `${node.id}-sat-${s}`,
              parentNodeId: node.id,
              clusterId: cl.id,
              x: sx,
              y: sy,
              r: sr,
              label: node.tags[s] ? `#${node.tags[s]}` : 'Class note',
            });
          }
        });

        // Organic mesh lines tying nodes inside the same cluster together
        for (let i = 0; i < clusterNodePositions.length; i++) {
          for (let j = i + 1; j < clusterNodePositions.length; j++) {
            intraLinks.push({
              x1: clusterNodePositions[i].x,
              y1: clusterNodePositions[i].y,
              x2: clusterNodePositions[j].x,
              y2: clusterNodePositions[j].y,
              clusterId: cl.id,
              parentIds: [clusterNodePositions[i].id, clusterNodePositions[j].id],
            });
          }
        }
      });
    } else if (layoutMode === 'ring') {
      const ordered: LandscapeNode[] = [];
      for (const c of clusters) ordered.push(...(nodesByCluster.get(c.id) || []));
      const total = Math.max(ordered.length, 1);
      ordered.forEach((node, i) => {
        const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
        const r = Math.min(22, Math.max(14, 13 + node.connection_count * 1.7));
        positions.set(node.id, {
          x: CANVAS_W / 2 + Math.cos(angle) * 380,
          y: CANVAS_H / 2 + Math.sin(angle) * 285,
          r,
        });
      });
    } else {
      const sorted = [...data.nodes].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      const total = Math.max(sorted.length - 1, 1);
      sorted.forEach((node, i) => {
        const clIdx = Math.max(0, clusters.findIndex((c) => c.id === node.cluster_id));
        const x = 140 + (i / total) * (CANVAS_W - 280);
        const y = 135 + (clIdx / Math.max(clusters.length - 1, 1)) * (CANVAS_H - 260);
        const r = Math.min(22, Math.max(14, 13 + node.connection_count * 1.7));
        positions.set(node.id, { x, y, r });
      });
    }

    return { positions, clusterCenters, satellites, intraLinks };
  }, [data, layoutMode]);

  // Visible satellites filtered to visible nodes
  const visibleNodeIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  // Respect Label Visibility slider + always show hovered & selected
  const labeledNodeIds = useMemo(() => {
    const ids = new Set<string>();
    if (selectedNodeId) ids.add(selectedNodeId);
    if (hoveredNodeId) ids.add(hoveredNodeId);

    const ranked = [...visibleNodes].sort(
      (a, b) => b.connection_count * 3 + b.helpful_count - (a.connection_count * 3 + a.helpful_count)
    );
    const limit = zoom >= 1.35 ? visibleNodes.length : labelDensity;
    for (let i = 0; i < Math.min(limit, ranked.length); i++) {
      ids.add(ranked[i].id);
    }
    return ids;
  }, [visibleNodes, selectedNodeId, hoveredNodeId, labelDensity, zoom]);

  const selectedNode = selectedNodeId ? nodeMap.get(selectedNodeId) || null : null;
  const selectedCluster = selectedClusterId ? clusterMap.get(selectedClusterId) || null : null;

  const selectedNodeConnections = useMemo(() => {
    if (!selectedNode || !data) return [];
    return data.edges
      .filter((e) => e.source_post_id === selectedNode.id || e.target_post_id === selectedNode.id)
      .map((edge) => {
        const peerId = edge.source_post_id === selectedNode.id ? edge.target_post_id : edge.source_post_id;
        return { edge, peer: nodeMap.get(peerId) };
      })
      .filter((item): item is { edge: LandscapeEdge; peer: LandscapeNode } => Boolean(item.peer));
  }, [selectedNode, data, nodeMap]);

  // Kumu / Obsidian neighborhood spotlight
  const focusedNodeSet = useMemo(() => {
    const set = new Set<string>();
    const activeId = hoveredNodeId || selectedNodeId;
    if (activeId) {
      set.add(activeId);
      for (const e of visibleEdges) {
        if (e.source_post_id === activeId) set.add(e.target_post_id);
        if (e.target_post_id === activeId) set.add(e.source_post_id);
      }
      return set;
    }
    if (hoveredEdgeId) {
      const edge = visibleEdges.find((e) => e.id === hoveredEdgeId);
      if (edge) {
        set.add(edge.source_post_id);
        set.add(edge.target_post_id);
      }
      return set;
    }
    if (selectedClusterId) {
      for (const n of visibleNodes) {
        if (n.cluster_id === selectedClusterId) set.add(n.id);
      }
      return set;
    }
    return null;
  }, [hoveredNodeId, selectedNodeId, hoveredEdgeId, selectedClusterId, visibleEdges, visibleNodes]);

  const hoveredEdgeObj = useMemo(() => {
    if (!hoveredEdgeId) return null;
    const edge = visibleEdges.find((e) => e.id === hoveredEdgeId);
    if (!edge) return null;
    const src = nodeMap.get(edge.source_post_id);
    const tgt = nodeMap.get(edge.target_post_id);
    if (!src || !tgt) return null;
    return { edge, src, tgt };
  }, [hoveredEdgeId, visibleEdges, nodeMap]);

  // Pan & Zoom handlers
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    setZoom((z) => Math.min(2.3, Math.max(0.55, Number((z * factor).toFixed(3)))));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-interactive="true"]')) return;
    draggingRef.current = { startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y };
    setIsPanning(true);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current) return;
    setPan({
      x: draggingRef.current.origX + (e.clientX - draggingRef.current.startX),
      y: draggingRef.current.origY + (e.clientY - draggingRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
    setIsPanning(false);
  };

  const resetViewport = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSelectedClusterFilter('all');
    setSelectedStudentFilter('all');
    setSearchQuery('');
    setSelectedClusterId(null);
    setSelectedNodeId(null);
    setSelectedStudentProfile(null);
  };

  const toggleRelation = (rel: RelationType) => {
    setActiveRelations((prev) => ({ ...prev, [rel]: !prev[rel] }));
  };

  const getOrganicLine = (x1: number, y1: number, x2: number, y2: number, seed: number) => {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const curve = Math.min(40, dist * 0.1) * (seed % 2 === 0 ? 1 : -1);
    const cx = mx - (dy / dist) * curve;
    const cy = my + (dx / dist) * curve;
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex flex-col bg-white dark:bg-[#0D1018] text-[#1D1D1F] dark:text-[#F5F5F7]">
      {/* Clean Minimal Apple-Style Top Strip */}
      <div className="border-b border-black/[0.06] dark:border-white/[0.08] bg-white/85 dark:bg-[#141720]/85 backdrop-blur-xl px-4 lg:px-6 py-2.5">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-[17px] font-semibold tracking-tight whitespace-nowrap">Idea Landscape</h1>
            <span className="text-[12.5px] text-[#86868B] dark:text-[#98989D] hidden sm:inline font-mono tabular-nums">
              {visibleNodes.length} ideas · {visibleEdges.length} links
            </span>
            {data && data.courses.length > 1 && (
              <select
                value={data.course?.id || ''}
                onChange={(e) => {
                  setSelectedNodeId(null);
                  setSelectedClusterId(null);
                  setSelectedStudentProfile(null);
                  setSearchParams({ course: e.target.value });
                }}
                aria-label="Select course"
                className="px-3 py-1 rounded-full bg-black/[0.04] dark:bg-white/[0.07] text-[12.5px] font-medium focus:outline-none cursor-pointer"
              >
                {data.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Map / List Segmented Control */}
            <div className="inline-flex rounded-full bg-black/[0.05] dark:bg-white/[0.08] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[12.5px] font-medium transition-all ${
                  viewMode === 'map'
                    ? 'bg-white dark:bg-[#1E2230] text-[#1D1D1F] dark:text-white shadow-xs'
                    : 'text-[#6E6E73] dark:text-[#98989D]'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Map</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-[12.5px] font-medium transition-all ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-[#1E2230] text-[#1D1D1F] dark:text-white shadow-xs'
                    : 'text-[#6E6E73] dark:text-[#98989D]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
              </button>
            </div>

            {viewMode === 'map' && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => setControlsOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors ${
                  controlsOpen
                    ? 'bg-[#1D1D1F] text-white dark:bg-white dark:text-[#1D1D1F]'
                    : 'bg-black/[0.05] dark:bg-white/[0.08] text-[#1D1D1F] dark:text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Controls</span>
              </motion.button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center py-24 gap-3 text-[#86868B]">
          <div className="w-7 h-7 rounded-full border-2 border-[#1D1D1F] dark:border-white border-t-transparent animate-spin" />
          <p className="text-[13.5px]">Mapping class ideas…</p>
        </div>
      ) : error ? (
        <div className="max-w-md mx-auto my-16 p-6 rounded-3xl bg-[#FBFBFD] dark:bg-[#16181F] text-center">
          <p className="text-[14px] text-[#E11D48] font-medium">{error}</p>
          <button
            type="button"
            onClick={() => loadLandscape(activeCourseId)}
            className="mt-4 px-5 py-2 rounded-full bg-[#1D1D1F] text-white text-[13px] font-medium"
          >
            Try Again
          </button>
        </div>
      ) : viewMode === 'list' ? (
        /* Clean Scannable List View */
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#86868B] absolute left-3.5 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ideas, tags, or classmates…"
                className="w-full pl-9 pr-3 py-2 rounded-full bg-black/[0.04] dark:bg-white/[0.07] text-[13.5px] focus:outline-none"
              />
            </div>
            <select
              value={selectedClusterFilter}
              onChange={(e) => setSelectedClusterFilter(e.target.value)}
              className="px-3.5 py-2 rounded-full bg-black/[0.04] dark:bg-white/[0.07] text-[13px]"
            >
              <option value="all">All themes</option>
              {data?.clusters.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              value={selectedStudentFilter}
              onChange={(e) => setSelectedStudentFilter(e.target.value)}
              className="px-3.5 py-2 rounded-full bg-black/[0.04] dark:bg-white/[0.07] text-[13px]"
            >
              <option value="all">All classmates</option>
              {data?.students.map((s) => (
                <option key={s.id} value={s.id}>{s.display_name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-6">
            {data?.clusters.map((cl) => {
              const clNodes = visibleNodes.filter((n) => n.cluster_id === cl.id);
              if (clNodes.length === 0) return null;
              const pal = clusterPalette.get(cl.id) || VIBRANT_PALETTE[0];
              return (
                <section key={cl.id} className="space-y-2.5">
                  <div className="flex items-center gap-2.5 px-1">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: pal.fill }} />
                    <h2 className="text-[16px] font-semibold">{cl.name}</h2>
                    <span className="text-[12px] text-[#86868B] font-mono">{clNodes.length}</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {clNodes.map((node) => (
                      <div
                        key={node.id}
                        className="p-4 rounded-2xl bg-[#FBFBFD] dark:bg-[#151822] border border-black/[0.06] dark:border-white/[0.08] flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => openStudentProfile(node.author.id)}
                              className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#515154] dark:text-[#D1D1D6] hover:underline"
                            >
                              <span
                                className="w-5 h-5 rounded-full text-white text-[9.5px] font-bold flex items-center justify-center"
                                style={{ backgroundColor: pal.fill }}
                              >
                                {getInitials(node.author.display_name)}
                              </span>
                              <span>{node.author.display_name}</span>
                            </button>
                            <span className="text-[11.5px] text-[#86868B]">{formatRelativeTime(node.created_at)}</span>
                          </div>
                          <h3 className="text-[15px] font-semibold leading-snug">{node.title}</h3>
                          <p className="text-[13px] text-[#6E6E73] dark:text-[#98989D] line-clamp-2">
                            “{node.research_question}”
                          </p>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <Link
                            to={`/app/courses/${node.course_id}/posts/${node.id}`}
                            className="px-3.5 py-1.5 rounded-full bg-[#1D1D1F] dark:bg-white text-white dark:text-[#1D1D1F] text-[12px] font-medium"
                          >
                            Discuss
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setViewMode('map');
                              setSelectedNodeId(node.id);
                            }}
                            className="px-3.5 py-1.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-[12px] font-medium"
                          >
                            Show on map
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        /* =============================================================== */
        /* VIBRANT ORGANIC KUMU + OBSIDIAN VISUALIZATION CANVAS            */
        /* =============================================================== */
        <div className="relative flex-1 overflow-hidden h-[calc(100vh-7.1rem)] min-h-[640px] bg-white dark:bg-[#0D1018]">
          <svg
            className={`w-full h-full select-none ${isPanning ? 'cursor-grabbing' : 'cursor-grab'}`}
            viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
            onWheel={handleWheel}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            aria-label="Interactive Idea Landscape network"
          >
            <g transform={`translate(${pan.x + (CANVAS_W * (1 - zoom)) / 2}, ${pan.y + (CANVAS_H * (1 - zoom)) / 2}) scale(${zoom})`}>
              {/* 1. Soft Ambient Color Halos behind Organic Clusters (ultra subtle, non-boxed!) */}
              {layoutMode === 'clusters' &&
                data?.clusters.map((cl) => {
                  const center = layout.clusterCenters.get(cl.id);
                  if (!center || center.count === 0) return null;
                  const pal = clusterPalette.get(cl.id) || VIBRANT_PALETTE[0];
                  const dimmed =
                    (selectedClusterFilter !== 'all' && selectedClusterFilter !== cl.id) ||
                    (selectedClusterId !== null && selectedClusterId !== cl.id) ||
                    (focusedNodeSet !== null && !visibleNodes.some((n) => n.cluster_id === cl.id && focusedNodeSet.has(n.id)));

                  return (
                    <circle
                      key={`halo-${cl.id}`}
                      cx={center.x}
                      cy={center.y}
                      r={125}
                      fill={pal.fill}
                      fillOpacity={dimmed ? 0.015 : 0.065}
                      className="pointer-events-none transition-opacity duration-200"
                    />
                  );
                })}

              {/* 2. Perspective Circle Guide */}
              {layoutMode === 'ring' && (
                <ellipse
                  cx={CANVAS_W / 2}
                  cy={CANVAS_H / 2}
                  rx={380}
                  ry={285}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity={0.1}
                  strokeDasharray="4 6"
                  className="pointer-events-none"
                />
              )}

              {/* 3. Timeline Axis Guide */}
              {layoutMode === 'chronological' && (
                <g className="pointer-events-none">
                  <line x1={120} y1={CANVAS_H - 60} x2={CANVAS_W - 120} y2={CANVAS_H - 60} stroke="currentColor" strokeOpacity={0.14} />
                  <text x={125} y={CANVAS_H - 38} className="fill-[#86868B] text-[11px] font-medium">
                    Earlier ideas
                  </text>
                  <text x={CANVAS_W - 125} y={CANVAS_H - 38} textAnchor="end" className="fill-[#86868B] text-[11px] font-medium">
                    Latest ideas
                  </text>
                </g>
              )}

              {/* 4. Organic Intra-Cluster Web & Satellite Stems (gives the vibrant connected organic network feel!) */}
              {layoutMode === 'clusters' && showEdges && (
                <g className="pointer-events-none">
                  {layout.intraLinks.map((lnk, idx) => {
                    if (!visibleNodeIdSet.has(lnk.parentIds[0]) || !visibleNodeIdSet.has(lnk.parentIds[1])) return null;
                    const pal = clusterPalette.get(lnk.clusterId) || VIBRANT_PALETTE[0];
                    const inFocus =
                      focusedNodeSet === null ||
                      (focusedNodeSet.has(lnk.parentIds[0]) && focusedNodeSet.has(lnk.parentIds[1]));
                    return (
                      <line
                        key={`intra-${idx}`}
                        x1={lnk.x1}
                        y1={lnk.y1}
                        x2={lnk.x2}
                        y2={lnk.y2}
                        stroke={pal.stroke}
                        strokeWidth={1.35}
                        strokeOpacity={inFocus ? 0.45 : 0.07}
                      />
                    );
                  })}

                  {layout.satellites.map((sat) => {
                    if (!visibleNodeIdSet.has(sat.parentNodeId)) return null;
                    const parentPos = layout.positions.get(sat.parentNodeId);
                    if (!parentPos) return null;
                    const pal = clusterPalette.get(sat.clusterId) || VIBRANT_PALETTE[0];
                    const inFocus = focusedNodeSet === null || focusedNodeSet.has(sat.parentNodeId);
                    return (
                      <line
                        key={`stem-${sat.id}`}
                        x1={parentPos.x}
                        y1={parentPos.y}
                        x2={sat.x}
                        y2={sat.y}
                        stroke={pal.stroke}
                        strokeWidth={1.05}
                        strokeOpacity={inFocus ? 0.36 : 0.05}
                      />
                    );
                  })}
                </g>
              )}

              {/* 5. Cross-Idea Semantic Connection Lines (Shared / Complementary / Contrasting) */}
              {showEdges &&
                visibleEdges.map((edge, idx) => {
                  const srcPos = layout.positions.get(edge.source_post_id);
                  const tgtPos = layout.positions.get(edge.target_post_id);
                  if (!srcPos || !tgtPos) return null;

                  const meta = RELATION_META[edge.relation_type];
                  const srcNode = nodeMap.get(edge.source_post_id);
                  const srcPal = srcNode ? clusterPalette.get(srcNode.cluster_id) : null;
                  const isHovered = hoveredEdgeId === edge.id;
                  const touchesFocus =
                    focusedNodeSet === null ||
                    (focusedNodeSet.has(edge.source_post_id) && focusedNodeSet.has(edge.target_post_id)) ||
                    edge.source_post_id === selectedNodeId ||
                    edge.target_post_id === selectedNodeId;

                  const strokeColor = isHovered || focusedNodeSet ? meta.stroke : (srcPal?.stroke || meta.stroke);
                  const d = getOrganicLine(srcPos.x, srcPos.y, tgtPos.x, tgtPos.y, idx);

                  return (
                    <g
                      key={edge.id}
                      data-interactive="true"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredEdgeId(edge.id)}
                      onMouseLeave={() => setHoveredEdgeId(null)}
                      onClick={() => {
                        setSelectedClusterId(null);
                        setSelectedStudentProfile(null);
                        setSelectedNodeId(edge.source_post_id);
                      }}
                    >
                      <path d={d} fill="none" stroke="transparent" strokeWidth={15} />
                      <path
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeDasharray={meta.dash}
                        strokeWidth={isHovered ? 3.2 : touchesFocus && focusedNodeSet ? 2.2 : 1.4}
                        strokeOpacity={isHovered ? 0.98 : touchesFocus ? 0.62 : 0.08}
                        className="transition-all duration-150"
                      />
                    </g>
                  );
                })}

              {/* 6. Organic Companion Satellite Dots (clicking opens parent idea!) */}
              {layoutMode === 'clusters' &&
                layout.satellites.map((sat) => {
                  if (!visibleNodeIdSet.has(sat.parentNodeId)) return null;
                  const pal = clusterPalette.get(sat.clusterId) || VIBRANT_PALETTE[0];
                  const dimmed = focusedNodeSet !== null && !focusedNodeSet.has(sat.parentNodeId);
                  return (
                    <circle
                      key={sat.id}
                      data-interactive="true"
                      cx={sat.x}
                      cy={sat.y}
                      r={sat.r}
                      fill={pal.fill}
                      fillOpacity={dimmed ? 0.14 : 0.78}
                      stroke={pal.stroke}
                      strokeWidth={1.1}
                      strokeOpacity={dimmed ? 0.12 : 0.65}
                      className="cursor-pointer transition-opacity duration-200"
                      onClick={() => {
                        setSelectedClusterId(null);
                        setSelectedStudentProfile(null);
                        setSelectedNodeId(sat.parentNodeId);
                      }}
                    >
                      <title>{sat.label}</title>
                    </circle>
                  );
                })}

              {/* 7. Primary Student Idea Nodes */}
              {visibleNodes.map((node) => {
                const pos = layout.positions.get(node.id);
                if (!pos) return null;
                const pal = clusterPalette.get(node.cluster_id) || VIBRANT_PALETTE[0];
                const isSelected = selectedNodeId === node.id;
                const isHovered = hoveredNodeId === node.id;
                const isDimmed = focusedNodeSet !== null && !focusedNodeSet.has(node.id);

                return (
                  <g
                    key={node.id}
                    data-interactive="true"
                    transform={`translate(${pos.x}, ${pos.y})`}
                    className="cursor-pointer transition-opacity duration-200"
                    style={{ opacity: isDimmed ? 0.16 : 1 }}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    onClick={() => {
                      setSelectedClusterId(null);
                      setSelectedStudentProfile(null);
                      setSelectedNodeId(node.id);
                    }}
                  >
                    {(isSelected || isHovered) && (
                      <circle
                        r={pos.r + 7}
                        fill={pal.fill}
                        fillOpacity={0.18}
                        stroke={pal.stroke}
                        strokeWidth={isSelected ? 2.2 : 1.4}
                      />
                    )}
                    <circle
                      r={isHovered ? pos.r + 2 : pos.r}
                      fill={pal.fill}
                      stroke={isSelected ? '#1D1D1F' : pal.stroke}
                      strokeWidth={isSelected ? 2.6 : 1.6}
                      className="transition-all duration-150"
                    />
                    <text
                      y={3.5}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      className="text-[9.5px] font-bold pointer-events-none select-none"
                      style={{ textShadow: '0 1px 2px rgba(0,0,0,0.28)' }}
                    >
                      {getInitials(node.author.display_name)}
                    </text>
                  </g>
                );
              })}

              {/* 8. Clean Organic Cluster Titles floating right beside each colored cluster */}
              {layoutMode === 'clusters' &&
                data?.clusters.map((cl) => {
                  const center = layout.clusterCenters.get(cl.id);
                  if (!center || center.count === 0) return null;
                  const dimmed =
                    (selectedClusterFilter !== 'all' && selectedClusterFilter !== cl.id) ||
                    (focusedNodeSet !== null && !visibleNodes.some((n) => n.cluster_id === cl.id && focusedNodeSet.has(n.id)));
                  const words = cl.name.split(' ');
                  const line1 = words.slice(0, Math.ceil(words.length / 2)).join(' ');
                  const line2 = words.slice(Math.ceil(words.length / 2)).join(' ');

                  return (
                    <g
                      key={`cl-lbl-${cl.id}`}
                      data-interactive="true"
                      className="cursor-pointer transition-opacity duration-200"
                      style={{ opacity: dimmed ? 0.2 : 1 }}
                      onClick={() => {
                        setSelectedNodeId(null);
                        setSelectedStudentProfile(null);
                        setSelectedClusterId(selectedClusterId === cl.id ? null : cl.id);
                      }}
                    >
                      <text
                        x={center.labelX}
                        y={center.labelY}
                        textAnchor="middle"
                        className="fill-[#1D1D1F] dark:fill-[#F5F5F7] text-[13px] font-semibold"
                      >
                        <tspan x={center.labelX} dy="0">{line1}</tspan>
                        {line2 && <tspan x={center.labelX} dy="15">{line2}</tspan>}
                      </text>
                    </g>
                  );
                })}

              {/* 9. Clean Floating Idea Labels (honoring Label Visibility slider!) */}
              {visibleNodes.map((node) => {
                if (!labeledNodeIds.has(node.id)) return null;
                const pos = layout.positions.get(node.id);
                if (!pos) return null;
                const isDimmed = focusedNodeSet !== null && !focusedNodeSet.has(node.id);
                const isSelected = selectedNodeId === node.id;
                const shortTitle = node.title.length > 32 ? `${node.title.slice(0, 31)}…` : node.title;
                const labelY = pos.y + pos.r + 15;

                return (
                  <g
                    key={`lbl-${node.id}`}
                    className="pointer-events-none transition-opacity duration-150"
                    style={{ opacity: isDimmed ? 0.1 : 1 }}
                  >
                    <rect
                      x={pos.x - Math.min(108, shortTitle.length * 3.15 + 10)}
                      y={labelY - 10}
                      width={Math.min(216, shortTitle.length * 6.3 + 20)}
                      height={18}
                      rx={9}
                      className="fill-white/92 dark:fill-[#141720]/92"
                      stroke={isSelected ? '#1D1D1F' : 'rgba(0,0,0,0.08)'}
                      strokeWidth={isSelected ? 1.2 : 0.75}
                    />
                    <text
                      x={pos.x}
                      y={labelY + 2}
                      textAnchor="middle"
                      className={`text-[10.5px] ${
                        isSelected
                          ? 'fill-[#1D1D1F] dark:fill-white font-semibold'
                          : 'fill-[#3A3A3C] dark:fill-[#E5E5EA] font-medium'
                      }`}
                    >
                      {shortTitle}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Floating Apple-Style Frosted Control Rail (Left) */}
          <AnimatePresence>
            {controlsOpen && (
              <motion.aside
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.18 }}
                className="absolute top-4 left-4 z-20 w-[252px] max-h-[calc(100%-5.75rem)] overflow-y-auto bg-white/85 dark:bg-[#141720]/88 backdrop-blur-2xl rounded-3xl border border-black/[0.07] dark:border-white/[0.1] shadow-[0_12px_36px_rgba(0,0,0,0.08)] p-4 space-y-4"
              >
                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#86868B] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Find idea or student…"
                    className="w-full pl-8 pr-7 py-1.5 rounded-full bg-black/[0.045] dark:bg-white/[0.08] text-[12.5px] placeholder-[#86868B] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-2 text-[#86868B] hover:text-[#1D1D1F]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Label Visibility Slider (Explicitly Kept!) */}
                <div>
                  <div className="flex items-center justify-between text-[12px] font-medium text-[#515154] dark:text-[#D1D1D6] mb-1">
                    <span>Label visibility</span>
                    <span className="font-mono text-[11.5px] tabular-nums text-[#86868B]">{labelDensity}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(visibleNodes.length, 18)}
                    value={labelDensity}
                    onChange={(e) => setLabelDensity(Number(e.target.value))}
                    className="w-full accent-[#1D1D1F] dark:accent-white cursor-pointer"
                  />
                </div>

                {/* Layout Switcher */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.07]">
                  {(
                    [
                      { id: 'clusters', label: 'Clusters' },
                      { id: 'ring', label: 'Circle' },
                      { id: 'chronological', label: 'Time' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLayoutMode(m.id)}
                      className={`py-1.5 rounded-xl text-[11.5px] font-medium transition-all ${
                        layoutMode === m.id
                          ? 'bg-white dark:bg-[#232736] text-[#1D1D1F] dark:text-white shadow-xs'
                          : 'text-[#6E6E73] dark:text-[#98989D]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Connection Filters */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[12px] font-medium text-[#515154] dark:text-[#D1D1D6]">
                    <span>Connections</span>
                    <button
                      type="button"
                      onClick={() => setShowEdges((s) => !s)}
                      className="text-[11.5px] text-[#6366F1] hover:underline"
                    >
                      {showEdges ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  <div className="space-y-1">
                    {(['shared', 'complementary', 'contrasting'] as RelationType[]).map((rel) => {
                      const meta = RELATION_META[rel];
                      const active = activeRelations[rel];
                      return (
                        <button
                          key={rel}
                          type="button"
                          onClick={() => toggleRelation(rel)}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-[12px] transition-all ${
                            active
                              ? 'bg-black/[0.04] dark:bg-white/[0.07] text-[#1D1D1F] dark:text-white font-medium'
                              : 'text-[#86868B] opacity-55'
                          }`}
                        >
                          <svg width="20" height="6" className="shrink-0">
                            <line
                              x1="0"
                              y1="3"
                              x2="20"
                              y2="3"
                              stroke={meta.stroke}
                              strokeWidth="2.4"
                              strokeDasharray={meta.dash}
                            />
                          </svg>
                          <span className="truncate">{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Themes Color Filter */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[12px] font-medium text-[#515154] dark:text-[#D1D1D6]">
                    <span>Themes</span>
                    {selectedClusterFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedClusterFilter('all');
                          setSelectedClusterId(null);
                        }}
                        className="text-[11.5px] text-[#6366F1] hover:underline"
                      >
                        All
                      </button>
                    )}
                  </div>
                  {data?.clusters.map((cl) => {
                    const pal = clusterPalette.get(cl.id) || VIBRANT_PALETTE[0];
                    const isActive = selectedClusterFilter === cl.id;
                    return (
                      <button
                        key={cl.id}
                        type="button"
                        onClick={() => {
                          setSelectedClusterFilter(isActive ? 'all' : cl.id);
                          setSelectedClusterId(isActive ? null : cl.id);
                          setSelectedNodeId(null);
                          setSelectedStudentProfile(null);
                        }}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-[12px] text-left transition-colors ${
                          isActive
                            ? 'bg-[#1D1D1F] text-white dark:bg-white dark:text-[#1D1D1F] font-medium'
                            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-[#3A3A3C] dark:text-[#D1D1D6]'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: pal.fill }} />
                        <span className="truncate">{cl.short_label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Student Filter */}
                <select
                  value={selectedStudentFilter}
                  onChange={(e) => setSelectedStudentFilter(e.target.value)}
                  aria-label="Filter by student"
                  className="w-full px-3 py-1.5 rounded-xl bg-black/[0.045] dark:bg-white/[0.08] text-[12px] focus:outline-none"
                >
                  <option value="all">All classmates ({data?.students.length || 0})</option>
                  {data?.students.map((s) => (
                    <option key={s.id} value={s.id}>{s.display_name}</option>
                  ))}
                </select>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Quiet Bottom-Left Legend + Privacy Reminder */}
          <div className="absolute bottom-4 left-4 z-10 hidden md:flex items-center gap-3.5 px-4 py-2 rounded-full bg-white/85 dark:bg-[#141720]/85 backdrop-blur-xl border border-black/[0.06] dark:border-white/[0.09] text-[11.5px] text-[#6E6E73] dark:text-[#98989D] shadow-xs">
            <span className="inline-flex items-center gap-1.5">
              <svg width="16" height="6"><line x1="0" y1="3" x2="16" y2="3" stroke="#6366F1" strokeWidth="2.2" /></svg>
              Shared
            </span>
            <span className="inline-flex items-center gap-1.5">
              <svg width="16" height="6"><line x1="0" y1="3" x2="16" y2="3" stroke="#0D9488" strokeWidth="2.2" strokeDasharray="4 3" /></svg>
              Builds together
            </span>
            <span className="inline-flex items-center gap-1.5">
              <svg width="16" height="6"><line x1="0" y1="3" x2="16" y2="3" stroke="#E11D48" strokeWidth="2.2" strokeDasharray="2 3.5" /></svg>
              Different take
            </span>
            <span className="h-3 w-px bg-black/10 dark:bg-white/15" />
            <span className="inline-flex items-center gap-1">
              <Lock className="w-3 h-3" />
              Private chats stay hidden
            </span>
          </div>

          {/* Crisp Round Zoom & Reset Controls */}
          <div className="absolute bottom-4 right-4 z-10 flex items-center gap-1 p-1 rounded-full bg-white/90 dark:bg-[#141720]/90 backdrop-blur-xl border border-black/[0.06] dark:border-white/[0.1] shadow-sm">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.3, Number((z * 1.15).toFixed(2))))}
              className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="px-1 font-mono text-[11.5px] text-[#6E6E73] tabular-nums">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.55, Number((z * 0.87).toFixed(2))))}
              className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={resetViewport}
              className="p-2 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08]"
              title="Reset view"
              aria-label="Reset view"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* Hover Connection Whisper Card (Top Center) */}
          <AnimatePresence>
            {hoveredEdgeObj && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.14 }}
                className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-30 w-[390px] max-w-[calc(100vw-2rem)] bg-white/94 dark:bg-[#141720]/95 backdrop-blur-2xl rounded-2xl border border-black/[0.08] dark:border-white/[0.1] shadow-xl px-4 py-3"
              >
                <div className="flex items-center justify-between text-[11.5px] font-medium">
                  <span className={RELATION_META[hoveredEdgeObj.edge.relation_type].chipClass}>
                    {RELATION_META[hoveredEdgeObj.edge.relation_type].label}
                  </span>
                  <span className="text-[#86868B]">
                    {hoveredEdgeObj.src.author.display_name.split(' ')[0]} ↔ {hoveredEdgeObj.tgt.author.display_name.split(' ')[0]}
                  </span>
                </div>
                <p className="mt-1 text-[13px] font-medium leading-snug">{hoveredEdgeObj.edge.summary}</p>
                {hoveredEdgeObj.edge.difference_note && (
                  <p className="mt-1 text-[12px] text-[#6E6E73] dark:text-[#98989D] leading-snug">
                    {hoveredEdgeObj.edge.difference_note}
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Progressive Disclosure Right Sheet (Appears ONLY on Click) */}
          <AnimatePresence>
            {(selectedNode || selectedCluster || selectedStudentProfile || loadingStudent) && (
              <motion.aside
                initial={{ opacity: 0, x: 28, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 28, scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="absolute top-4 right-4 bottom-16 z-30 w-[370px] max-w-[calc(100vw-2rem)] bg-white/94 dark:bg-[#141720]/95 backdrop-blur-2xl rounded-3xl border border-black/[0.08] dark:border-white/[0.1] shadow-2xl flex flex-col overflow-hidden"
              >
                {/* IDEA INSPECTOR */}
                {selectedNode && (
                  <>
                    <div className="px-5 pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[12px] text-[#6E6E73] dark:text-[#98989D]">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: clusterPalette.get(selectedNode.cluster_id)?.fill || '#6366F1' }}
                          />
                          <span className="truncate">{clusterMap.get(selectedNode.cluster_id)?.short_label}</span>
                        </div>
                        <h2 className="mt-1.5 text-[16.5px] font-semibold leading-snug">{selectedNode.title}</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedNodeId(null)}
                        className="p-1.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#86868B]"
                        aria-label="Close"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                      {/* Author Quick Row */}
                      <button
                        type="button"
                        onClick={() => openStudentProfile(selectedNode.author.id)}
                        className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/[0.06] dark:hover:bg-white/[0.09] text-left transition-colors"
                      >
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0"
                          style={{ backgroundColor: clusterPalette.get(selectedNode.cluster_id)?.fill || selectedNode.author.avatar_color }}
                        >
                          {getInitials(selectedNode.author.display_name)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13.5px] font-semibold truncate">{selectedNode.author.display_name}</div>
                          <div className="text-[12px] text-[#86868B]">See profile & posts</div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-[#86868B]" />
                      </button>

                      {/* Core Question */}
                      <div className="space-y-1">
                        <div className="text-[12px] font-medium text-[#86868B]">Main question</div>
                        <p className="text-[15px] font-medium leading-relaxed">“{selectedNode.research_question}”</p>
                      </div>

                      <p className="text-[13px] text-[#515154] dark:text-[#C7C7CC] leading-relaxed">
                        {selectedNode.content}
                      </p>

                      {selectedNode.tags.length > 0 && (
                        <div className="text-[12px] text-[#86868B]">
                          {selectedNode.tags.map((t) => `#${t}`).join(' · ')}
                        </div>
                      )}

                      {/* Connected Classmates */}
                      {selectedNodeConnections.length > 0 && (
                        <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2.5">
                          <div className="text-[12px] font-medium text-[#86868B]">
                            Connected classmates ({selectedNodeConnections.length})
                          </div>
                          {selectedNodeConnections.map(({ edge, peer }) => {
                            const meta = RELATION_META[edge.relation_type];
                            return (
                              <button
                                key={edge.id}
                                type="button"
                                onClick={() => setSelectedNodeId(peer.id)}
                                className="w-full text-left p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/[0.06] dark:hover:bg-white/[0.09] transition-colors space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2 text-[12px]">
                                  <span className="font-semibold truncate">{peer.author.display_name}</span>
                                  <span className={`font-medium shrink-0 ${meta.chipClass}`}>{meta.short}</span>
                                </div>
                                <div className="text-[12.5px] text-[#515154] dark:text-[#D1D1D6] leading-snug">
                                  {edge.summary}
                                </div>
                                {edge.difference_note && (
                                  <div className="text-[11.5px] text-[#86868B] leading-snug">
                                    {edge.difference_note}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="p-4 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2">
                      <Link
                        to={`/app/courses/${selectedNode.course_id}/posts/${selectedNode.id}`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1D1D1F] dark:bg-white text-white dark:text-[#1D1D1F] text-[12.5px] font-semibold"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Discuss</span>
                      </Link>
                      {selectedNode.author.id !== user?.id && (
                        <button
                          type="button"
                          disabled={invitingUserId === selectedNode.author.id}
                          onClick={() => handleInviteToSharedBox(selectedNode.author, selectedNode)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-black/[0.06] dark:bg-white/[0.1] text-[12.5px] font-semibold"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>{invitingUserId === selectedNode.author.id ? 'Creating…' : 'Collaborate'}</span>
                        </button>
                      )}
                    </div>
                  </>
                )}

                {/* CLUSTER INSPECTOR */}
                {!selectedNode && selectedCluster && (
                  <>
                    <div className="px-5 pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-[12px] text-[#86868B]">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: clusterPalette.get(selectedCluster.id)?.fill || selectedCluster.color }}
                          />
                          <span>Theme</span>
                        </div>
                        <h2 className="mt-1 text-[17px] font-semibold">{selectedCluster.name}</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedClusterId(null)}
                        className="p-1.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#86868B]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                      <p className="text-[13px] text-[#515154] dark:text-[#C7C7CC] leading-relaxed">
                        {selectedCluster.description}
                      </p>
                      <div className="space-y-2 pt-1">
                        {data?.nodes
                          .filter((n) => n.cluster_id === selectedCluster.id)
                          .map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                setSelectedClusterId(null);
                                setSelectedNodeId(n.id);
                              }}
                              className="w-full text-left p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/[0.06] dark:hover:bg-white/[0.09] transition-colors"
                            >
                              <div className="text-[13.5px] font-semibold">{n.title}</div>
                              <div className="text-[12px] text-[#86868B] mt-0.5">
                                {n.author.display_name} · {n.connection_count} links
                              </div>
                            </button>
                          ))}
                      </div>
                    </div>
                  </>
                )}

                {/* STUDENT PUBLIC PROFILE INSPECTOR */}
                {!selectedNode && !selectedCluster && (loadingStudent || selectedStudentProfile) && (
                  <>
                    <div className="px-5 pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
                      <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#86868B]">
                        <UserIcon className="w-4 h-4" />
                        <span>Classmate</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedStudentProfile(null)}
                        className="p-1.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-[#86868B]"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {loadingStudent ? (
                      <div className="p-8 text-center text-[13px] text-[#86868B]">Loading…</div>
                    ) : selectedStudentProfile ? (
                      <>
                        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                          <div className="flex items-center gap-3.5">
                            <div
                              className="w-12 h-12 rounded-full flex items-center justify-center text-white text-sm font-bold shrink-0"
                              style={{ backgroundColor: selectedStudentProfile.student.avatar_color }}
                            >
                              {getInitials(selectedStudentProfile.student.display_name)}
                            </div>
                            <div className="min-w-0">
                              <h2 className="text-[17px] font-semibold truncate">
                                {selectedStudentProfile.student.display_name}
                              </h2>
                              <div className="text-[12px] font-mono text-[#86868B]">
                                @{selectedStudentProfile.student.student_id}
                              </div>
                            </div>
                          </div>

                          {selectedStudentProfile.student.bio && (
                            <p className="text-[13px] text-[#515154] dark:text-[#C7C7CC] leading-relaxed">
                              {selectedStudentProfile.student.bio}
                            </p>
                          )}

                          {selectedStudentProfile.student.interests.length > 0 && (
                            <div className="text-[12.5px] text-[#6E6E73] dark:text-[#98989D]">
                              {selectedStudentProfile.student.interests.map((i) => `#${i}`).join(' · ')}
                            </div>
                          )}

                          {selectedStudentProfile.badges.length > 0 && (
                            <div className="space-y-2">
                              {selectedStudentProfile.badges.map((b) => (
                                <div
                                  key={b.id}
                                  className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05]"
                                >
                                  <RecognitionBadgeGraphic type={b.badge_type} size={26} />
                                  <div className="min-w-0">
                                    <div className="text-[12.5px] font-semibold">{b.title}</div>
                                    <div className="text-[11.5px] text-[#86868B] truncate">{b.reason}</div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="space-y-2 pt-1">
                            <div className="text-[12px] font-medium text-[#86868B]">
                              Published ideas ({selectedStudentProfile.publishedPosts.length})
                            </div>
                            {selectedStudentProfile.publishedPosts.map((p) => (
                              <Link
                                key={p.id}
                                to={`/app/courses/${p.course_id}/posts/${p.id}`}
                                className="block p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/[0.06] transition-colors"
                              >
                                <div className="text-[13px] font-semibold">{p.title}</div>
                                <div className="text-[11.5px] text-[#86868B] mt-0.5">{p.course_title}</div>
                              </Link>
                            ))}
                          </div>
                        </div>

                        {selectedStudentProfile.student.id !== user?.id && (
                          <div className="p-4 border-t border-black/[0.06] dark:border-white/[0.08]">
                            <button
                              type="button"
                              disabled={invitingUserId === selectedStudentProfile.student.id}
                              onClick={() => handleInviteToSharedBox(selectedStudentProfile.student)}
                              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#1D1D1F] dark:bg-white text-white dark:text-[#1D1D1F] text-[13px] font-semibold"
                            >
                              <Users className="w-4 h-4" />
                              <span>
                                {invitingUserId === selectedStudentProfile.student.id
                                  ? 'Creating…'
                                  : `Collaborate with ${selectedStudentProfile.student.display_name.split(' ')[0]}`}
                              </span>
                            </button>
                          </div>
                        )}
                      </>
                    ) : null}
                  </>
                )}
              </motion.aside>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};
