import React, { useEffect, useRef, useState } from 'react';
import Konva from 'konva';
import {
  ArrowRight,
  Maximize2,
  MousePointer,
  Pencil,
  Plus,
  Sparkles,
  StickyNote,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { WhiteboardElement } from '../types';

export interface RemoteCursor {
  userId: string;
  displayName: string;
  avatarColor: string;
  x: number;
  y: number;
  lastSeen: number;
}

interface CollaborativeWhiteboardProps {
  elements: WhiteboardElement[];
  remoteCursors: Record<string, RemoteCursor>;
  darkMode: boolean;
  currentUserName: string;
  onUpsertElement: (el: WhiteboardElement) => void;
  onDeleteElement: (id: string) => void;
  onCursorMove: (x: number, y: number) => void;
  onAskAiAboutElement?: (el: WhiteboardElement) => void;
}

const PASTEL_SWATCHES = [
  { hex: '#F1EEFF', label: 'Lavender' },
  { hex: '#EAF9F8', label: 'Aqua' },
  { hex: '#FFF0F6', label: 'Pink' },
  { hex: '#FFF3E9', label: 'Peach' },
  { hex: '#FFFFFF', label: 'White' },
];

type ToolMode = 'select' | 'pen' | 'arrow';

export const CollaborativeWhiteboard: React.FC<CollaborativeWhiteboardProps> = ({
  elements,
  remoteCursors,
  darkMode,
  currentUserName,
  onUpsertElement,
  onDeleteElement,
  onCursorMove,
  onAskAiAboutElement,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const contentLayerRef = useRef<Konva.Layer | null>(null);
  const cursorLayerRef = useRef<Konva.Layer | null>(null);

  const [tool, setTool] = useState<ToolMode>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scale, setScale] = useState(1);

  // Refs to avoid recreating Konva stage on every prop update
  const toolRef = useRef<ToolMode>(tool);
  toolRef.current = tool;
  const onUpsertRef = useRef(onUpsertElement);
  onUpsertRef.current = onUpsertElement;
  const onCursorRef = useRef(onCursorMove);
  onCursorRef.current = onCursorMove;
  const lastCursorEmitRef = useRef<number>(0);

  // Drawing state refs
  const drawingRef = useRef<{
    active: boolean;
    kind: 'path' | 'arrow';
    id: string;
    points: number[];
    tempLine: Konva.Line | Konva.Arrow | null;
  }>({ active: false, kind: 'path', id: '', points: [], tempLine: null });

  // Selected card inspector state
  const selectedElement = elements.find((e) => e.id === selectedId) || null;
  const [editTitle, setEditTitle] = useState('');
  const [editText, setEditText] = useState('');

  useEffect(() => {
    if (selectedElement) {
      setEditTitle(selectedElement.title || '');
      setEditText(selectedElement.text || '');
    }
  }, [selectedElement?.id, selectedElement?.title, selectedElement?.text]);

  // Initialize Konva Stage once and cleanly destroy on unmount
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const stage = new Konva.Stage({
      container,
      width: container.clientWidth || 800,
      height: container.clientHeight || 520,
      draggable: true,
    });

    const contentLayer = new Konva.Layer();
    const cursorLayer = new Konva.Layer({ listening: false });
    stage.add(contentLayer);
    stage.add(cursorLayer);

    stageRef.current = stage;
    contentLayerRef.current = contentLayer;
    cursorLayerRef.current = cursorLayer;

    const getWorldPoint = () => {
      const pointer = stage.getPointerPosition();
      if (!pointer) return { x: 0, y: 0 };
      const transform = stage.getAbsoluteTransform().copy().invert();
      return transform.point(pointer);
    };

    stage.on('mousedown touchstart', (e) => {
      if (e.target === stage) {
        setSelectedId(null);
      }

      if (toolRef.current === 'pen' || toolRef.current === 'arrow') {
        stage.draggable(false);
        const pt = getWorldPoint();
        const id = `wb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const points = [pt.x, pt.y, pt.x + 1, pt.y + 1];

        let shape: Konva.Line | Konva.Arrow;
        if (toolRef.current === 'arrow') {
          shape = new Konva.Arrow({
            points,
            stroke: '#665CE6',
            fill: '#665CE6',
            strokeWidth: 2.5,
            pointerLength: 9,
            pointerWidth: 9,
            lineCap: 'round',
          });
        } else {
          shape = new Konva.Line({
            points,
            stroke: '#665CE6',
            strokeWidth: 2.5,
            tension: 0.4,
            lineCap: 'round',
            lineJoin: 'round',
          });
        }
        contentLayer.add(shape);
        drawingRef.current = {
          active: true,
          kind: toolRef.current === 'arrow' ? 'arrow' : 'path',
          id,
          points,
          tempLine: shape,
        };
      }
    });

    stage.on('mousemove touchmove', () => {
      const pt = getWorldPoint();
      const now = Date.now();
      if (now - lastCursorEmitRef.current > 65) {
        lastCursorEmitRef.current = now;
        onCursorRef.current(Math.round(pt.x), Math.round(pt.y));
      }

      if (drawingRef.current.active && drawingRef.current.tempLine) {
        if (drawingRef.current.kind === 'arrow') {
          const [sx, sy] = drawingRef.current.points;
          drawingRef.current.points = [sx, sy, Math.round(pt.x), Math.round(pt.y)];
        } else {
          drawingRef.current.points = [...drawingRef.current.points, Math.round(pt.x), Math.round(pt.y)];
        }
        drawingRef.current.tempLine.points(drawingRef.current.points);
        contentLayer.batchDraw();
      }
    });

    stage.on('mouseup touchend', () => {
      if (drawingRef.current.active) {
        const { id, kind, points, tempLine } = drawingRef.current;
        drawingRef.current.active = false;
        tempLine?.destroy();
        drawingRef.current.tempLine = null;
        stage.draggable(toolRef.current === 'select');

        if (points.length >= 4) {
          onUpsertRef.current({
            id,
            kind,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            title: '',
            text: '',
            color: '#665CE6',
            points,
            meta: { authorName: currentUserName },
          });
        }
      }
    });

    stage.on('wheel', (e) => {
      e.evt.preventDefault();
      const oldScale = stage.scaleX();
      const pointer = stage.getPointerPosition();
      if (!pointer) return;
      const scaleBy = 1.07;
      const newScale = Math.min(2.2, Math.max(0.45, e.evt.deltaY > 0 ? oldScale / scaleBy : oldScale * scaleBy));
      const mousePointTo = {
        x: (pointer.x - stage.x()) / oldScale,
        y: (pointer.y - stage.y()) / oldScale,
      };
      stage.scale({ x: newScale, y: newScale });
      stage.position({
        x: pointer.x - mousePointTo.x * newScale,
        y: pointer.y - mousePointTo.y * newScale,
      });
      setScale(newScale);
    });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      stage.width(container.clientWidth || 800);
      stage.height(container.clientHeight || 520);
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      stage.destroy();
      stageRef.current = null;
      contentLayerRef.current = null;
      cursorLayerRef.current = null;
    };
  }, [currentUserName]);

  useEffect(() => {
    if (stageRef.current) {
      stageRef.current.draggable(tool === 'select');
    }
  }, [tool]);

  // Render authoritative whiteboard elements onto Konva content layer
  useEffect(() => {
    const layer = contentLayerRef.current;
    if (!layer) return;
    layer.destroyChildren();

    for (const el of elements) {
      const isSelected = el.id === selectedId;

      if (el.kind === 'arrow' && el.points && el.points.length >= 4) {
        const arrow = new Konva.Arrow({
          id: el.id,
          points: el.points,
          stroke: el.color || '#665CE6',
          fill: el.color || '#665CE6',
          strokeWidth: isSelected ? 3.5 : 2.3,
          pointerLength: 9,
          pointerWidth: 9,
          hitStrokeWidth: 14,
          lineCap: 'round',
        });
        arrow.on('click tap', (e) => {
          e.cancelBubble = true;
          setSelectedId(el.id);
        });
        layer.add(arrow);
        continue;
      }

      if (el.kind === 'path' && el.points && el.points.length >= 4) {
        const line = new Konva.Line({
          id: el.id,
          points: el.points,
          stroke: el.color || '#665CE6',
          strokeWidth: isSelected ? 3.5 : 2.4,
          tension: 0.4,
          hitStrokeWidth: 14,
          lineCap: 'round',
          lineJoin: 'round',
        });
        line.on('click tap', (e) => {
          e.cancelBubble = true;
          setSelectedId(el.id);
        });
        layer.add(line);
        continue;
      }

      // Card / Sticky / AI Snippet / Resource node
      const w = el.width || 240;
      const h = el.height || 145;
      const group = new Konva.Group({
        id: el.id,
        x: el.x,
        y: el.y,
        draggable: tool === 'select',
      });

      const fill = el.color || '#F1EEFF';
      const stroke = isSelected ? '#665CE6' : darkMode ? '#334155' : '#DDE2EC';

      const rect = new Konva.Rect({
        width: w,
        height: h,
        fill,
        stroke,
        strokeWidth: isSelected ? 2.2 : 1,
        cornerRadius: 14,
        shadowColor: 'rgba(32,37,54,0.12)',
        shadowBlur: isSelected ? 16 : 8,
        shadowOffset: { x: 0, y: 4 },
        shadowOpacity: 0.4,
      });
      group.add(rect);

      // Kind / Tag kicker
      const kickerText = el.meta?.tag || (el.kind === 'ai_snippet' ? 'Pinned AI' : el.kind === 'resource' ? 'Resource' : el.kind === 'sticky' ? 'Note' : 'Idea');
      const kicker = new Konva.Text({
        x: 14,
        y: 12,
        width: w - 28,
        text: `${kickerText}${el.meta?.authorName ? ` · ${el.meta.authorName}` : ''}`,
        fontSize: 10.5,
        fontFamily: 'DM Sans, sans-serif',
        fontStyle: '600',
        fill: '#665CE6',
        ellipsis: true,
        wrap: 'none',
      });
      group.add(kicker);

      // Card Title
      const titleNode = new Konva.Text({
        x: 14,
        y: 30,
        width: w - 28,
        text: el.title || 'Untitled Note',
        fontSize: 13.5,
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontStyle: '700',
        fill: '#202536',
        ellipsis: true,
        wrap: 'none',
      });
      group.add(titleNode);

      // Card Body
      const bodyNode = new Konva.Text({
        x: 14,
        y: 52,
        width: w - 28,
        height: h - 64,
        text: el.text || '',
        fontSize: 12,
        lineHeight: 1.45,
        fontFamily: 'DM Sans, sans-serif',
        fill: '#475569',
        ellipsis: true,
      });
      group.add(bodyNode);

      group.on('click tap', (e) => {
        e.cancelBubble = true;
        setSelectedId(el.id);
      });

      group.on('dragend', () => {
        onUpsertRef.current({
          ...el,
          x: Math.round(group.x()),
          y: Math.round(group.y()),
        });
      });

      layer.add(group);
    }

    layer.batchDraw();
  }, [elements, selectedId, tool, darkMode]);

  // Render live multiplayer remote cursors
  useEffect(() => {
    const layer = cursorLayerRef.current;
    if (!layer) return;
    layer.destroyChildren();

    const now = Date.now();
    for (const cur of Object.values(remoteCursors)) {
      if (now - cur.lastSeen > 12000) continue;
      const g = new Konva.Group({ x: cur.x, y: cur.y });
      const pointer = new Konva.Line({
        points: [0, 0, 0, 15, 4.5, 11.5, 11, 11.5],
        closed: true,
        fill: cur.avatarColor || '#665CE6',
        stroke: '#FFFFFF',
        strokeWidth: 1.2,
      });
      const labelBg = new Konva.Rect({
        x: 12,
        y: 12,
        width: Math.max(68, cur.displayName.length * 6.8 + 14),
        height: 20,
        cornerRadius: 6,
        fill: cur.avatarColor || '#665CE6',
      });
      const label = new Konva.Text({
        x: 19,
        y: 16,
        text: cur.displayName,
        fontSize: 11,
        fontFamily: 'DM Sans, sans-serif',
        fontStyle: '600',
        fill: '#FFFFFF',
      });
      g.add(pointer, labelBg, label);
      layer.add(g);
    }

    layer.batchDraw();
  }, [remoteCursors]);

  const addNode = (kind: 'card' | 'sticky', color: string) => {
    const stage = stageRef.current;
    const offset = (elements.length % 6) * 28;
    const worldX = stage ? Math.round((-stage.x() + 140 + offset) / stage.scaleX()) : 140 + offset;
    const worldY = stage ? Math.round((-stage.y() + 110 + offset) / stage.scaleY()) : 110 + offset;

    const newEl: WhiteboardElement = {
      id: `wb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind,
      x: worldX,
      y: worldY,
      width: kind === 'sticky' ? 210 : 250,
      height: kind === 'sticky' ? 135 : 150,
      title: kind === 'sticky' ? 'Studio Sticky' : 'Research Idea Card',
      text: kind === 'sticky' ? 'Add a quick observation or next step…' : 'Capture a concept, quote, or precedent to connect with classmates.',
      color,
      meta: { authorName: currentUserName, tag: kind === 'sticky' ? 'Note' : 'Idea' },
    };
    onUpsertElement(newEl);
    setSelectedId(newEl.id);
    setTool('select');
  };

  const applyZoom = (factor: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const next = Math.min(2.2, Math.max(0.45, stage.scaleX() * factor));
    stage.scale({ x: next, y: next });
    setScale(next);
  };

  const resetView = () => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.scale({ x: 1, y: 1 });
    stage.position({ x: 0, y: 0 });
    setScale(1);
  };

  return (
    <div className="relative h-full w-full flex flex-col bg-[#F8F9FB] dark:bg-[#0E1117] overflow-hidden">
      {/* Whiteboard Toolbar */}
      <div className="px-3 py-2 bg-white dark:bg-[#161B26] border-b border-[#E9ECF1] dark:border-[#262F42] flex flex-wrap items-center justify-between gap-2 z-10">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: 'select', label: 'Select / Pan', icon: MousePointer },
            { id: 'arrow', label: 'Connector', icon: ArrowRight },
            { id: 'pen', label: 'Sketch', icon: Pencil },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id as ToolMode)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap ${
                tool === t.id
                  ? 'bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF]'
                  : 'text-[#697386] dark:text-[#94A3B8] hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          ))}

          <div className="w-px h-5 bg-[#E9ECF1] dark:bg-[#262F42] mx-1" />

          <button
            type="button"
            onClick={() => addNode('card', '#F1EEFF')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#665CE6] text-white text-[12px] font-medium hover:bg-[#554BD4] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Idea Card</span>
          </button>

          <button
            type="button"
            onClick={() => addNode('sticky', '#FFF3E9')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0F4F9] dark:bg-[#1E2536] text-[12px] font-medium text-[#202536] dark:text-[#F1F5F9] hover:opacity-90 whitespace-nowrap"
          >
            <StickyNote className="w-3.5 h-3.5 text-[#F97316]" />
            <span>Sticky</span>
          </button>
        </div>

        <div className="flex items-center gap-1 text-[12px] text-[#697386]">
          <button
            type="button"
            onClick={() => applyZoom(0.85)}
            className="p-1.5 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11.5px] tabular-nums w-11 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => applyZoom(1.15)}
            className="p-1.5 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-1.5 rounded-lg hover:bg-[#F0F4F9] dark:hover:bg-[#1E2536]"
            title="Reset view"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Dot-grid Konva Stage Container */}
      <div
        ref={containerRef}
        className="flex-1 w-full min-h-[380px] cursor-grab active:cursor-grabbing"
        style={{
          backgroundImage: darkMode
            ? 'radial-gradient(rgba(148,163,184,0.16) 1px, transparent 1px)'
            : 'radial-gradient(rgba(105,115,134,0.18) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Selected Element Floating Inspector */}
      {selectedElement && (
        <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:w-80 bg-white dark:bg-[#161B26] rounded-2xl border border-[#E9ECF1] dark:border-[#262F42] shadow-xl p-4 space-y-3 z-20">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#665CE6] capitalize">
              Edit {selectedElement.kind.replace('_', ' ')}
            </span>
            <button
              type="button"
              onClick={() => {
                onDeleteElement(selectedElement.id);
                setSelectedId(null);
              }}
              className="inline-flex items-center gap-1 text-[12px] text-[#DC2626] hover:underline"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>

          {selectedElement.kind !== 'arrow' && selectedElement.kind !== 'path' && (
            <>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                onBlur={() => onUpsertElement({ ...selectedElement, title: editTitle, text: editText })}
                placeholder="Card title"
                className="w-full px-3 py-1.5 rounded-lg bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[13px] font-semibold"
              />
              <textarea
                rows={3}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onBlur={() => onUpsertElement({ ...selectedElement, title: editTitle, text: editText })}
                placeholder="Card content…"
                className="w-full px-3 py-1.5 rounded-lg bg-[#F8F9FB] dark:bg-[#1E2536] border border-[#E9ECF1] dark:border-[#262F42] text-[12.5px]"
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {PASTEL_SWATCHES.map((s) => (
                    <button
                      key={s.hex}
                      type="button"
                      title={s.label}
                      onClick={() => onUpsertElement({ ...selectedElement, title: editTitle, text: editText, color: s.hex })}
                      className={`w-5 h-5 rounded-full border ${
                        selectedElement.color === s.hex ? 'border-[#665CE6] scale-110' : 'border-[#CBD5E1]'
                      }`}
                      style={{ backgroundColor: s.hex }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onUpsertElement({ ...selectedElement, title: editTitle, text: editText })}
                  className="px-2.5 py-1 rounded-lg bg-[#665CE6] text-white text-[12px] font-medium"
                >
                  Apply
                </button>
              </div>

              {onAskAiAboutElement && (
                <button
                  type="button"
                  onClick={() => onAskAiAboutElement({ ...selectedElement, title: editTitle, text: editText })}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-[#F1EEFF] dark:bg-[#221D3D] text-[#665CE6] dark:text-[#A59DFF] text-[12px] font-medium hover:opacity-90"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ask Shared AI about this card</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
