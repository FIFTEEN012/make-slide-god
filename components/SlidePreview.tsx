'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  DndContext, closestCenter, DragEndEvent, PointerSensor, useSensor, useSensors,
} from '@dnd-kit/core';
import {
  SortableContext, useSortable, arrayMove, rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { SlidePreview } from '@/types';

// ─── Inline SVG icons ─────────────────────────────────────────────────────────
function Svg({ children, size = 13, stroke = 1.8 }: { children: React.ReactNode; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
      style={{ display: 'inline-block', flexShrink: 0 }}>
      {children}
    </svg>
  );
}
const IcGrip = ({ size }: { size?: number }) => <Svg size={size}><circle cx="9" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="19" r="1"/></Svg>;
const IcExpand = ({ size }: { size?: number }) => <Svg size={size}><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></Svg>;
const IcEdit = ({ size }: { size?: number }) => <Svg size={size}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></Svg>;
const IcRefresh = ({ size, spin }: { size?: number; spin?: boolean }) => <Svg size={size}><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.51" style={spin ? { animation: 'prs-spin 0.7s linear infinite', transformOrigin: 'center' } : {}}/></Svg>;
const IcX = ({ size }: { size?: number }) => <Svg size={size}><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></Svg>;
const IcChevL = ({ size }: { size?: number }) => <Svg size={size}><polyline points="15 18 9 12 15 6"/></Svg>;
const IcChevR = ({ size }: { size?: number }) => <Svg size={size}><polyline points="9 18 15 12 9 6"/></Svg>;
const IcGrid = ({ size }: { size?: number }) => <Svg size={size}><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></Svg>;
const IcList = ({ size }: { size?: number }) => <Svg size={size}><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></Svg>;
const IcPlus = ({ size }: { size?: number }) => <Svg size={size}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></Svg>;
const IcTrash = ({ size }: { size?: number }) => <Svg size={size}><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></Svg>;
const IcCheck = ({ size }: { size?: number }) => <Svg size={size}><polyline points="20 6 9 17 4 12"/></Svg>;
const IcWand = ({ size }: { size?: number }) => <Svg size={size}><path d="M15 4V2"/><path d="M15 16v-2"/><path d="M8 9h2"/><path d="M20 9h2"/><path d="M17.8 11.8 19 13"/><path d="M15 9h0"/><path d="M17.8 6.2 19 5"/><path d="M3 21l9-9"/><path d="M12.2 6.2 11 5"/></Svg>;
const IcAlert = ({ size }: { size?: number }) => <Svg size={size}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></Svg>;
const IcDrag = ({ size }: { size?: number }) => <Svg size={size}><circle cx="9" cy="5" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="19" r="1"/></Svg>;
const IcVolume = ({ size }: { size?: number }) => <Svg size={size}><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></Svg>;
const IcStop = ({ size }: { size?: number }) => <Svg size={size}><rect x="6" y="6" width="12" height="12"/></Svg>;

// ─── Slide type metadata ─────────────────────────────────────────────────────

const TYPE_LABEL: Record<string, string> = {
  cover: 'Cover', section: 'Section', content: 'Content', quote: 'Quote',
  statistic: 'Stat', steps: 'Steps', comparison: 'Compare', visual: 'Visual', summary: 'Summary',
  quiz: 'Quiz',
};
const TYPE_COLOR: Record<string, string> = {
  cover: 'var(--primary)', section: 'var(--coral)', content: 'var(--sub)',
  quote: 'var(--mint)', statistic: 'var(--amber, #D98A1F)', steps: 'var(--primary)',
  comparison: 'var(--coral)', visual: 'var(--mint)', summary: 'var(--ink)',
  quiz: 'var(--berry, #B8377C)',
};

/** Render slide body content differently per slideType */
function SlideBody({ slide, maxItems = 3 }: { slide: SlidePreview; maxItems?: number }) {
  const type = slide.slideType;
  const bullets = slide.bulletPoints ?? [];

  if (type === 'cover' || type === 'section' || type === 'visual') {
    if (!bullets[0]) return null;
    return (
      <p style={{ fontSize: 12, color: 'var(--sub)', fontStyle: type === 'cover' ? 'italic' : 'normal', lineHeight: 1.5, marginTop: 4 }}>
        {bullets[0]}
      </p>
    );
  }
  if (type === 'quote') {
    return (
      <p style={{ fontSize: 12, color: 'var(--ink)', fontStyle: 'italic', lineHeight: 1.55, marginTop: 6, borderLeft: '2px solid var(--mint)', paddingLeft: 8 }}>
        {bullets[0] ?? ''}
      </p>
    );
  }
  if (type === 'statistic') {
    return (
      <div style={{ marginTop: 4 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--amber, #D98A1F)', lineHeight: 1, letterSpacing: '-0.02em' }}>
          {bullets[0] ?? ''}
        </div>
        {bullets[1] && <div style={{ fontSize: 11, color: 'var(--sub)', marginTop: 3, lineHeight: 1.4 }}>{bullets[1]}</div>}
      </div>
    );
  }
  if (type === 'quiz') {
    const [question, ...options] = bullets;
    return (
      <div style={{ marginTop: 4 }}>
        {question && (
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink)', marginBottom: 4, lineHeight: 1.4 }}>{question}</div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
          {options.slice(0, 4).map((opt, i) => (
            <div key={i} style={{
              fontSize: 10.5, padding: '2px 5px', borderRadius: 4,
              background: ['#E6EBFD', '#D4F5EB', '#FEF3CD', '#FFE8E3'][i],
              color: ['var(--primary)', 'var(--mint, #1B9E75)', 'var(--amber, #D98A1F)', 'var(--coral)'][i],
              fontWeight: 500,
            }}>
              {opt}
            </div>
          ))}
        </div>
      </div>
    );
  }
  // content, steps, comparison, summary — bullet list
  const shown = bullets.slice(0, maxItems);
  const rest = bullets.length - shown.length;
  return (
    <ul className="prs-list-bullets" style={{ marginTop: 4 }}>
      {shown.map((b, i) => (
        <li key={i}><span className="prs-list-bullet-dot" />{b}</li>
      ))}
      {rest > 0 && <li style={{ color: 'var(--sub)', fontSize: 11 }}>+{rest} รายการ</li>}
    </ul>
  );
}

// ─── Sortable grid card ───────────────────────────────────────────────────────

interface CardActions {
  onOpenFullscreen: (slideNumber: number) => void;
  onOpenEdit?: (slide: SlidePreview) => void;
  onRegenerate?: (slide: SlidePreview) => void;
  isRegenerating: boolean;
}

function SortableGridCard({
  slide, onOpenFullscreen, onOpenEdit, onRegenerate, isRegenerating,
}: { slide: SlidePreview } & CardActions) {
  const [hovered, setHovered] = useState(false);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: slide.slideNumber });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
    zIndex: isDragging ? 50 : undefined,
    position: 'relative',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="prs-slide-card"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="prs-slide-thumb-wrap">
        {/* Slide image */}
        <div className="prs-slide-thumb">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`data:image/png;base64,${slide.imageBase64}`}
            alt={`สไลด์ ${slide.slideNumber}: ${slide.title}`}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
            draggable={false}
          />
        </div>

        {/* Drag handle — top-left */}
        <div
          {...attributes}
          {...listeners}
          className={`prs-thumb-btn prs-thumb-btn-tl ${hovered ? 'show' : ''}`}
          title="ลากเพื่อเรียงลำดับ"
        >
          <IcGrip size={13} />
        </div>

        {/* Fullscreen — top-right */}
        <button
          type="button"
          onClick={() => onOpenFullscreen(slide.slideNumber)}
          className={`prs-thumb-btn prs-thumb-btn-tr ${hovered ? 'show' : ''}`}
        >
          <IcExpand size={11} />
          <span>เต็มจอ</span>
        </button>

        {/* Slide number — bottom-left */}
        <span className="prs-slide-number">{String(slide.slideNumber).padStart(2, '0')}</span>

        {/* Action buttons — bottom-right */}
        <div className={`prs-thumb-actions ${hovered ? 'show' : ''}`}>
          {onOpenEdit && (
            <button type="button" className="prs-thumb-action-btn" onClick={() => onOpenEdit(slide)} title="แก้ไข">
              <IcEdit size={12} />
            </button>
          )}
          {onRegenerate && (
            <button type="button" className="prs-thumb-action-btn" onClick={() => onRegenerate(slide)} disabled={isRegenerating} title="Regen">
              <IcRefresh size={12} spin={isRegenerating} />
            </button>
          )}
        </div>

        {/* Regenerating overlay */}
        {isRegenerating && (
          <div className="prs-thumb-regen-overlay">
            <span className="prs-spinner" />
            <span>กำลังสร้างภาพใหม่...</span>
          </div>
        )}
      </div>

      <div className="prs-slide-meta">
        {slide.slideType && (
          <span className="prs-slide-kind-tag" style={{ color: TYPE_COLOR[slide.slideType] }}>
            {TYPE_LABEL[slide.slideType] ?? slide.slideType}
          </span>
        )}
        <div className="prs-slide-title">{slide.title}</div>
      </div>
    </div>
  );
}

// ─── List card ────────────────────────────────────────────────────────────────

function ListCard({
  slide, onOpenFullscreen, onOpenEdit, onRegenerate, isRegenerating,
}: { slide: SlidePreview } & CardActions) {
  const [ttsState, setTtsState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handleTTS = useCallback(async () => {
    if (ttsState === 'loading') return;
    if (ttsState === 'playing') {
      audioRef.current?.pause();
      setTtsState('idle');
      return;
    }
    if (!slide.speakerNotes?.trim()) return;
    setTtsState('loading');
    try {
      const res = await fetch('/api/text-to-speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: slide.speakerNotes }),
      });
      if (!res.ok) { setTtsState('idle'); return; }
      const { audioBase64 } = await res.json();
      const audio = new Audio(`data:audio/mp3;base64,${audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setTtsState('idle');
      audio.onerror = () => setTtsState('idle');
      audio.play();
      setTtsState('playing');
    } catch {
      setTtsState('idle');
    }
  }, [ttsState, slide.speakerNotes]);

  return (
    <div className="prs-list-slide-card">
      <span className="prs-list-slide-num">{String(slide.slideNumber).padStart(2, '0')}</span>

      {/* Thumbnail */}
      <div className="prs-list-slide-thumb" style={{ position: 'relative' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`data:image/png;base64,${slide.imageBase64}`}
          alt={`สไลด์ ${slide.slideNumber}: ${slide.title}`}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          draggable={false}
        />
      </div>

      {/* Content */}
      <div className="prs-list-slide-content">
        <div className="prs-row" style={{ gap: 6, alignItems: 'center', marginBottom: 2 }}>
          {slide.slideType && (
            <span className="prs-slide-kind-tag" style={{ color: TYPE_COLOR[slide.slideType] }}>
              {TYPE_LABEL[slide.slideType] ?? slide.slideType}
            </span>
          )}
        </div>
        <div className="prs-list-slide-title">{slide.title}</div>
        <SlideBody slide={slide} maxItems={3} />
      </div>

      {/* Actions */}
      <div className="prs-list-slide-actions">
        <button type="button" className="prs-btn prs-btn-soft prs-btn-sm" onClick={() => onOpenFullscreen(slide.slideNumber)}>
          <IcExpand size={12} /> เต็มจอ
        </button>
        {onOpenEdit && (
          <button type="button" className="prs-btn prs-btn-ghost prs-btn-sm" onClick={() => onOpenEdit(slide)}>
            <IcEdit size={12} /> แก้ไข
          </button>
        )}
        {onRegenerate && (
          <button type="button" className="prs-btn prs-btn-ghost prs-btn-sm" onClick={() => onRegenerate(slide)} disabled={isRegenerating}>
            <IcRefresh size={12} spin={isRegenerating} /> Regen
          </button>
        )}
        {slide.speakerNotes?.trim() && (
          <button
            type="button"
            className="prs-btn prs-btn-ghost prs-btn-sm"
            onClick={handleTTS}
            title={ttsState === 'playing' ? 'หยุดเสียง' : 'ฟัง speaker notes'}
          >
            {ttsState === 'loading' ? (
              <span className="prs-spinner" />
            ) : ttsState === 'playing' ? (
              <IcStop size={12} />
            ) : (
              <IcVolume size={12} />
            )}
          </button>
        )}
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface SlidePreviewGridProps {
  slides: SlidePreview[];
  isGenerating?: boolean;
  onRegenerateSlide?: (slide: SlidePreview) => void;
  regeneratingSlideNumbers?: number[];
  onSaveSlide?: (slide: SlidePreview) => Promise<void>;
  onRepromptSlide?: (slide: SlidePreview, newImagePrompt: string) => Promise<string>;
  onReorder?: (newSlides: SlidePreview[]) => Promise<void>;
  presentationTitle?: string;
  visualStyle?: string;
  onRegenerateAll?: () => void;
  isRegeneratingAll?: boolean;
}

export function SlidePreviewGrid({
  slides,
  isGenerating,
  onRegenerateSlide,
  regeneratingSlideNumbers = [],
  onSaveSlide,
  onRepromptSlide,
  onReorder,
  presentationTitle,
  visualStyle,
  onRegenerateAll,
  isRegeneratingAll,
}: SlidePreviewGridProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Fullscreen state
  const [fullscreenIndex, setFullscreenIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef(1);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const panStartRef = useRef({ x: 0, y: 0 });
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const viewStateBySlideRef = useRef<Record<number, { zoom: number; pan: { x: number; y: number } }>>({});

  // Edit modal state
  const [editingSlide, setEditingSlide] = useState<SlidePreview | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBullets, setEditBullets] = useState<string[]>([]);
  const [editNotes, setEditNotes] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [liveImageBase64, setLiveImageBase64] = useState('');
  const [editImagePrompt, setEditImagePrompt] = useState('');
  const [isRegeneratingImage, setIsRegeneratingImage] = useState(false);
  const [repromptError, setRepromptError] = useState('');
  const [editTab, setEditTab] = useState<'content' | 'image' | 'notes'>('content');

  const imageUploadInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      if (base64) {
        setLiveImageBase64(base64);
      }
    };
    reader.readAsDataURL(file);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
  );

  const fullscreenSlide = fullscreenIndex !== null ? slides[fullscreenIndex] : null;

  const closeFullscreen = useCallback(() => {
    setFullscreenIndex(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
  }, []);

  const openEdit = (slide: SlidePreview) => {
    setEditingSlide(slide);
    setEditTitle(slide.title);
    setEditBullets([...slide.bulletPoints]);
    setEditNotes(slide.speakerNotes ?? '');
    setLiveImageBase64(slide.imageBase64);
    setEditImagePrompt(slide.imagePrompt);
    setRepromptError('');
    setEditTab('content');
  };

  const closeEdit = () => {
    if (isSavingEdit || isRegeneratingImage) return;
    setEditingSlide(null);
  };

  const handleSaveEdit = async () => {
    if (!editingSlide || !onSaveSlide) return;
    setIsSavingEdit(true);
    try {
      await onSaveSlide({
        ...editingSlide,
        title: editTitle.trim(),
        bulletPoints: editBullets.map((b) => b.trim()).filter(Boolean),
        imageBase64: liveImageBase64,
        imagePrompt: editImagePrompt,
        speakerNotes: editNotes.trim() || undefined,
      });
      setEditingSlide(null);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleRepromptImage = async () => {
    if (!editingSlide || !onRepromptSlide || !editImagePrompt.trim()) return;
    setIsRegeneratingImage(true);
    setRepromptError('');
    try {
      const newB64 = await onRepromptSlide(
        { ...editingSlide, imageBase64: liveImageBase64, imagePrompt: editImagePrompt },
        editImagePrompt.trim(),
      );
      setLiveImageBase64(newB64);
    } catch (err) {
      setRepromptError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสร้างภาพ');
    } finally {
      setIsRegeneratingImage(false);
    }
  };

  const saveViewState = (slideNumber: number, nextZoom: number, nextPan: { x: number; y: number }) => {
    viewStateBySlideRef.current[slideNumber] = { zoom: nextZoom, pan: nextPan };
  };
  const clampZoom = (value: number) => Math.min(4, Math.max(1, value));
  const clampPan = useCallback((nextPan: { x: number; y: number }, nextZoom = zoom) => {
    const viewport = viewportRef.current;
    if (!viewport || nextZoom <= 1) return { x: 0, y: 0 };
    const maxX = ((nextZoom - 1) * viewport.clientWidth) / 2;
    const maxY = ((nextZoom - 1) * viewport.clientHeight) / 2;
    return { x: Math.max(-maxX, Math.min(maxX, nextPan.x)), y: Math.max(-maxY, Math.min(maxY, nextPan.y)) };
  }, [zoom]);

  const resetView = useCallback(() => {
    if (fullscreenSlide) saveViewState(fullscreenSlide.slideNumber, 1, { x: 0, y: 0 });
    setZoom(1); setPan({ x: 0, y: 0 }); setIsDragging(false); pinchStartDistanceRef.current = null;
  }, [fullscreenSlide]);

  const navigateFullscreen = useCallback((direction: -1 | 1) => {
    setFullscreenIndex((prev) => {
      if (prev === null) return prev;
      const next = prev + direction;
      if (next < 0 || next >= slides.length) return prev;
      return next;
    });
  }, [slides.length]);

  const getTouchDistance = (touches: { length: number; [index: number]: { clientX: number; clientY: number } }) => {
    if (touches.length < 2) return 0;
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { if (editingSlide) { closeEdit(); return; } closeFullscreen(); return; }
      if (fullscreenSlide && event.key === 'ArrowLeft') { navigateFullscreen(-1); return; }
      if (fullscreenSlide && event.key === 'ArrowRight') { navigateFullscreen(1); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenSlide, navigateFullscreen, editingSlide, closeFullscreen]);

  useEffect(() => {
    if (!fullscreenSlide) return;
    const saved = viewStateBySlideRef.current[fullscreenSlide.slideNumber];
    if (saved) { setZoom(saved.zoom); setPan(saved.pan); return; }
    setZoom(1); setPan({ x: 0, y: 0 });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullscreenSlide?.slideNumber]);

  useEffect(() => { setPan((prev) => clampPan(prev, zoom)); }, [zoom, clampPan]);
  useEffect(() => {
    if (!fullscreenSlide) return;
    saveViewState(fullscreenSlide.slideNumber, zoom, pan);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullscreenSlide?.slideNumber, zoom, pan]);

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = slides.findIndex((s) => s.slideNumber === active.id);
    const newIndex = slides.findIndex((s) => s.slideNumber === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(slides, oldIndex, newIndex);
    await onReorder?.(reordered);
  }, [slides, onReorder]);

  const handleOpenFullscreen = useCallback((slideNumber: number) => {
    const index = slides.findIndex((s) => s.slideNumber === slideNumber);
    if (index >= 0) setFullscreenIndex(index);
  }, [slides]);

  if (slides.length === 0) return null;

  return (
    <div className="prs-card prs-slide-grid-card prs-slide-up">
      {/* Header */}
      <div className="prs-slide-grid-header">
        <div className="prs-col" style={{ gap: 4 }}>
          <div className="prs-row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="prs-grid-title">
              {presentationTitle || 'สไลด์ที่สร้าง'}
            </span>
            <span className="prs-chip prs-chip-mint">
              <IcCheck size={11} /> เสร็จแล้ว
            </span>
          </div>
          <div className="prs-row" style={{ gap: 6, color: 'var(--sub)', fontSize: 12, flexWrap: 'wrap' }}>
            <span>{slides.length} สไลด์</span>
            <span>·</span>
            <span>~{Math.ceil(slides.length * 1.5)} นาทีในการนำเสนอ</span>
            {visualStyle && (
              <><span>·</span><span>สไตล์: {visualStyle.slice(0, 36)}{visualStyle.length > 36 ? '…' : ''}</span></>
            )}
          </div>
        </div>

        {/* Actions row */}
        <div className="prs-row" style={{ gap: 8, flexShrink: 0 }}>
          {/* Regen All button */}
          {onRegenerateAll && (
            <button
              type="button"
              className="prs-btn prs-btn-ghost prs-btn-sm"
              onClick={onRegenerateAll}
              disabled={isRegeneratingAll || isGenerating}
              title="สร้างภาพทุกสไลด์ใหม่พร้อมกัน"
            >
              {isRegeneratingAll ? (
                <><span className="prs-spinner" /> กำลัง Regen...</>
              ) : (
                <><IcRefresh size={13} /> Regen ทั้งหมด</>
              )}
            </button>
          )}

          {/* View toggle */}
          <div className="prs-view-toggle">
            <button
              type="button"
              className={viewMode === 'grid' ? 'on' : ''}
              onClick={() => setViewMode('grid')}
              title="Grid view"
            >
              <IcGrid size={14} />
            </button>
            <button
              type="button"
              className={viewMode === 'list' ? 'on' : ''}
              onClick={() => setViewMode('list')}
              title="List view"
            >
              <IcList size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Tip strip */}
      <div className="prs-tip-strip">
        <IcDrag size={14} />
        <span>ลากการ์ดเพื่อจัดเรียงใหม่ · คลิก <span style={{ borderBottom: '1px solid currentColor' }}>แก้ไข</span> เพื่อปรับเนื้อหา · <span style={{ borderBottom: '1px solid currentColor' }}>regen</span> เพื่อสร้างภาพใหม่</span>
      </div>

      {/* ── Grid view ─────────────────────────────────────────────────────── */}
      {viewMode === 'grid' && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={slides.map((s) => s.slideNumber)} strategy={rectSortingStrategy}>
            <div className="prs-slides-grid">
              {slides.map((slide) => (
                <SortableGridCard
                  key={slide.slideNumber}
                  slide={slide}
                  isRegenerating={regeneratingSlideNumbers.includes(slide.slideNumber)}
                  onOpenFullscreen={handleOpenFullscreen}
                  onOpenEdit={onSaveSlide ? openEdit : undefined}
                  onRegenerate={onRegenerateSlide}
                />
              ))}
              {isGenerating && Array.from({ length: 2 }).map((_, i) => (
                <div key={`sk-${i}`} className="prs-slide-card-skeleton">
                  <div className="prs-slide-thumb prs-skeleton" />
                  <div className="prs-slide-meta" style={{ flexDirection: 'column', gap: 6 }}>
                    <div className="prs-skeleton" style={{ height: 10, width: '70%' }} />
                    <div className="prs-skeleton" style={{ height: 8, width: '40%' }} />
                  </div>
                </div>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* ── List view ─────────────────────────────────────────────────────── */}
      {viewMode === 'list' && (
        <div className="prs-slides-list">
          {slides.map((slide) => (
            <ListCard
              key={slide.slideNumber}
              slide={slide}
              isRegenerating={regeneratingSlideNumbers.includes(slide.slideNumber)}
              onOpenFullscreen={handleOpenFullscreen}
              onOpenEdit={onSaveSlide ? openEdit : undefined}
              onRegenerate={onRegenerateSlide}
            />
          ))}
          {isGenerating && (
            <div className="prs-list-slide-card">
              <div className="prs-skeleton" style={{ width: 110, height: 62, borderRadius: 6 }} />
              <div className="prs-col" style={{ flex: 1, gap: 6 }}>
                <div className="prs-skeleton" style={{ height: 14, width: '50%' }} />
                <div className="prs-skeleton" style={{ height: 10, width: '70%' }} />
                <div className="prs-skeleton" style={{ height: 10, width: '60%' }} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Edit Modal ─────────────────────────────────────────────────────── */}
      {editingSlide && (
        <>
          <div className="prs-scrim" onClick={closeEdit} />
          <div className="prs-modal" role="dialog" aria-modal="true">
            {/* Header */}
            <div className="prs-modal-header">
              <div className="prs-row" style={{ gap: 10 }}>
                <span className="stamp" style={{ borderStyle: 'solid' }}>
                  <IcEdit size={11} /> EDIT MODE
                </span>
                <div className="prs-col" style={{ gap: 2 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>แก้ไขสไลด์ที่ {editingSlide.slideNumber}</div>
                  <div className="kicker">Esc เพื่อปิด · บันทึกอัตโนมัติเมื่อกดเสร็จ</div>
                </div>
              </div>
              <button type="button" className="prs-icon-btn" onClick={closeEdit}>
                <IcX size={16} />
              </button>
            </div>

            {/* Body: preview left, form right */}
            <div className="prs-modal-body">
              {/* Preview */}
              <div className="prs-edit-preview">
                <div className="prs-slide-thumb" style={{ borderRadius: 10, overflow: 'hidden', aspectRatio: '16/9', position: 'relative' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`data:image/png;base64,${liveImageBase64}`}
                    alt={`สไลด์ ${editingSlide.slideNumber}`}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                    draggable={false}
                  />
                  {isRegeneratingImage && (
                    <div className="prs-thumb-regen-overlay">
                      <span className="prs-spinner" />
                      <span>กำลังสร้างภาพใหม่...</span>
                    </div>
                  )}
                </div>
                <div className="prs-edit-preview-meta">
                  <span className="prs-chip prs-chip-soft" style={{ fontSize: 10.5 }}>สไลด์</span>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--sub)' }}>
                    SLIDE_{String(editingSlide.slideNumber).padStart(2, '0')}
                  </span>
                </div>
              </div>

              {/* Form */}
              <div className="prs-edit-form">
                {/* Tabs */}
                <div className="prs-edit-tabs">
                  {(['content', 'image', 'notes'] as const).map((t) => (
                    <button key={t} type="button" className={editTab === t ? 'on' : ''} onClick={() => setEditTab(t)}>
                      {t === 'content' && <><IcEdit size={13} /> เนื้อหา</>}
                      {t === 'image' && <>🖼 ภาพ</>}
                      {t === 'notes' && <>📝 Notes</>}
                    </button>
                  ))}
                </div>

                {/* Content tab */}
                {editTab === 'content' && (
                  <div className="prs-col" style={{ gap: 14 }}>
                    <label className="prs-field">
                      <span className="prs-label">หัวข้อสไลด์</span>
                      <input
                        className="prs-input"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        disabled={isSavingEdit}
                      />
                    </label>

                    <div>
                      <div className="prs-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                        <span className="prs-label" style={{ display: 'inline-block' }}>Bullet Points</span>
                        <span style={{ fontSize: 11, color: 'var(--muted)' }}>{editBullets.length} / 8</span>
                      </div>
                      <div className="prs-col" style={{ gap: 6 }}>
                        {editBullets.map((b, i) => (
                          <div key={i} className="prs-bullet-row">
                            <span className="prs-bullet-num">{i + 1}</span>
                            <input
                              className="prs-input"
                              style={{ padding: '8px 11px', fontSize: 13.5, flex: 1 }}
                              value={b}
                              onChange={(e) => {
                                const next = [...editBullets];
                                next[i] = e.target.value;
                                setEditBullets(next);
                              }}
                              placeholder={`Bullet ${i + 1}`}
                              disabled={isSavingEdit}
                            />
                            <button
                              type="button"
                              className="prs-icon-btn"
                              onClick={() => setEditBullets(editBullets.filter((_, idx) => idx !== i))}
                              disabled={isSavingEdit}
                            >
                              <IcTrash size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="prs-btn prs-btn-ghost prs-btn-sm"
                        style={{ marginTop: 8, borderStyle: 'dashed' }}
                        onClick={() => setEditBullets([...editBullets, ''])}
                        disabled={isSavingEdit || editBullets.length >= 8}
                      >
                        <IcPlus size={12} /> เพิ่ม bullet
                      </button>
                    </div>
                  </div>
                )}

                {/* Image tab */}
                {editTab === 'image' && (
                  <div className="prs-col" style={{ gap: 12 }}>
                    {/* Live preview of the current slide image */}
                    {liveImageBase64 && (
                      <div style={{ position: 'relative', width: '100%', height: 160, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--line)' }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`data:image/png;base64,${liveImageBase64}`}
                          alt="Slide preview"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      </div>
                    )}

                    <div className="prs-row" style={{ gap: 8 }}>
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        ref={imageUploadInputRef}
                        onChange={handleImageUpload}
                      />
                      <button
                        type="button"
                        className="prs-btn prs-btn-soft"
                        style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 13.5, height: 38 }}
                        onClick={() => imageUploadInputRef.current?.click()}
                        disabled={isRegeneratingImage || isSavingEdit}
                      >
                        <IcPlus size={12} /> อัพโหลดรูปภาพของตัวเอง
                      </button>
                    </div>

                    <div style={{ height: 1, background: 'var(--line-soft)', margin: '4px 0' }} />

                    <label className="prs-field">
                      <span className="prs-label">หรือ อธิบายภาพที่ต้องการเพื่อสั่ง AI สร้างใหม่</span>
                      <textarea
                        className="prs-textarea"
                        rows={3}
                        value={editImagePrompt}
                        onChange={(e) => setEditImagePrompt(e.target.value)}
                        placeholder="เช่น ไดอะแกรมวงจรไฟฟ้า พร้อมป้ายชื่อ สไตล์วิทยาศาสตร์"
                        disabled={isRegeneratingImage || isSavingEdit}
                      />
                      <span className="prs-hint">ภาษาอังกฤษทำงานดีกว่า แต่จะใส่ภาษาไทยก็ได้</span>
                    </label>
                    <button
                      type="button"
                      className="prs-btn prs-btn-coral"
                      onClick={handleRepromptImage}
                      disabled={isRegeneratingImage || !editImagePrompt.trim()}
                    >
                      {isRegeneratingImage ? (
                        <><span className="prs-spinner" /> กำลังสร้าง...</>
                      ) : (
                        <><IcWand size={14} /> สั่ง AI สร้างภาพใหม่</>
                      )}
                    </button>
                    {repromptError && (
                      <div className="prs-info-block" style={{ color: 'var(--coral)' }}>
                        <IcAlert size={13} /> {repromptError}
                      </div>
                    )}
                    <div className="prs-info-block">
                      <span>การ regen แต่ละครั้งใช้เวลาประมาณ 10–20 วินาที · ใช้ credits ~5 บาท/ครั้ง</span>
                    </div>
                  </div>
                )}

                {/* Notes tab */}
                {editTab === 'notes' && (
                  <div className="prs-col" style={{ gap: 12 }}>
                    <label className="prs-field">
                      <span className="prs-label">Speaker Notes (โน้ตสำหรับผู้นำเสนอ)</span>
                      <textarea
                        className="prs-textarea"
                        rows={8}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="โน้ตที่จะแสดงเฉพาะผู้นำเสนอใน Presenter View"
                        disabled={isSavingEdit}
                      />
                      <span className="prs-hint">โน้ตจะถูกบันทึกใน PowerPoint และแสดงใต้สไลด์เวลานำเสนอ</span>
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="prs-modal-footer">
              <button type="button" className="prs-btn prs-btn-ghost" onClick={closeEdit} disabled={isSavingEdit}>
                ยกเลิก
              </button>
              <button
                type="button"
                className="prs-btn prs-btn-primary"
                onClick={handleSaveEdit}
                disabled={isSavingEdit || !editTitle.trim()}
              >
                {isSavingEdit ? (
                  <><span className="prs-spinner" /> กำลังบันทึก...</>
                ) : (
                  <><IcCheck size={14} /> บันทึก</>
                )}
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── Fullscreen Modal ────────────────────────────────────────────────── */}
      {fullscreenSlide && (
        <>
          <div className="prs-scrim prs-scrim-dark" onClick={closeFullscreen} />
          <div className="prs-fullscreen">
            <div className="prs-fullscreen-header">
              <div className="prs-row" style={{ gap: 12 }}>
                <span className="prs-chip" style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.2)', color: 'white' }}>
                  สไลด์ {(fullscreenIndex ?? 0) + 1} / {slides.length}
                </span>
                <span style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14 }}>{fullscreenSlide.title}</span>
              </div>
              <div className="prs-row" style={{ gap: 8 }}>
                {/* Zoom controls */}
                <div className="prs-row" style={{ gap: 4, background: 'rgba(255,255,255,0.1)', borderRadius: 8, padding: '4px 8px', fontSize: 12, color: 'white' }}>
                  <button type="button" onClick={() => setZoom((z) => { const nz = clampZoom(z - 0.2); if (nz <= 1) setPan({ x: 0, y: 0 }); return nz; })} style={{ color: 'white', background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px', fontSize: 16 }}>−</button>
                  <span className="mono">{Math.round(zoom * 100)}%</span>
                  <button type="button" onClick={() => setZoom((z) => clampZoom(z + 0.2))} style={{ color: 'white', background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px', fontSize: 16 }}>+</button>
                  <button type="button" onClick={resetView} style={{ color: 'rgba(255,255,255,0.6)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 11 }}>Reset</button>
                </div>
                <span style={{ color: 'rgba(255,255,255,0.55)', fontSize: 11 }} className="mono">← → · Esc</span>
                <button type="button" className="prs-fs-close-btn" onClick={closeFullscreen}>
                  <IcX size={16} /> ปิด
                </button>
              </div>
            </div>

            <div className="prs-fullscreen-stage">
              <button type="button" className="prs-fs-nav" onClick={() => navigateFullscreen(-1)} disabled={fullscreenIndex === 0}>
                <IcChevL size={22} />
              </button>
              <div
                ref={viewportRef}
                className="prs-fs-slide"
                style={{ touchAction: 'none', overflow: 'hidden', cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default' }}
                onWheel={(e) => {
                  e.preventDefault();
                  const delta = e.deltaY < 0 ? 0.1 : -0.1;
                  setZoom((z) => { const nz = clampZoom(z + delta); if (nz <= 1) setPan({ x: 0, y: 0 }); return nz; });
                }}
                onDoubleClick={() => {
                  if (!fullscreenSlide) return;
                  if (zoom > 1) { const rp = { x: 0, y: 0 }; setZoom(1); setPan(rp); saveViewState(fullscreenSlide.slideNumber, 1, rp); return; }
                  const nz = 2; const np = clampPan(pan, nz); setZoom(nz); setPan(np); saveViewState(fullscreenSlide.slideNumber, nz, np);
                }}
                onMouseDown={(e) => { if (zoom <= 1) return; setIsDragging(true); dragStartRef.current = { x: e.clientX, y: e.clientY }; panStartRef.current = pan; }}
                onMouseMove={(e) => { if (!isDragging || !dragStartRef.current) return; const dx = e.clientX - dragStartRef.current.x; const dy = e.clientY - dragStartRef.current.y; setPan(clampPan({ x: panStartRef.current.x + dx, y: panStartRef.current.y + dy })); }}
                onMouseUp={() => { setIsDragging(false); dragStartRef.current = null; }}
                onMouseLeave={() => { setIsDragging(false); dragStartRef.current = null; }}
                onTouchStart={(e) => {
                  if (e.touches.length === 2) { pinchStartDistanceRef.current = getTouchDistance(e.touches); pinchStartZoomRef.current = zoom; setIsDragging(false); return; }
                  if (e.touches.length === 1 && zoom > 1) { setIsDragging(true); dragStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; panStartRef.current = pan; }
                }}
                onTouchMove={(e) => {
                  if (e.touches.length === 2 && pinchStartDistanceRef.current) { e.preventDefault(); const cd = getTouchDistance(e.touches); const ratio = cd / pinchStartDistanceRef.current; const nz = clampZoom(pinchStartZoomRef.current * ratio); setZoom(nz); if (nz <= 1) setPan({ x: 0, y: 0 }); return; }
                  if (e.touches.length === 1 && isDragging && dragStartRef.current) { e.preventDefault(); const dx = e.touches[0].clientX - dragStartRef.current.x; const dy = e.touches[0].clientY - dragStartRef.current.y; setPan(clampPan({ x: panStartRef.current.x + dx, y: panStartRef.current.y + dy })); }
                }}
                onTouchEnd={(e) => { if (e.touches.length < 2) { pinchStartDistanceRef.current = null; pinchStartZoomRef.current = zoom; } if (e.touches.length === 0) { setIsDragging(false); dragStartRef.current = null; } }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`data:image/png;base64,${fullscreenSlide.imageBase64}`}
                  alt={`สไลด์ ${fullscreenSlide.slideNumber}: ${fullscreenSlide.title}`}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', userSelect: 'none', transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center center' }}
                  draggable={false}
                />
              </div>
              <button type="button" className="prs-fs-nav" onClick={() => navigateFullscreen(1)} disabled={fullscreenIndex === slides.length - 1}>
                <IcChevR size={22} />
              </button>
            </div>

            {/* Strip */}
            <div className="prs-fs-strip">
              {slides.map((s, i) => (
                <button key={s.slideNumber} type="button" className={`prs-fs-strip-thumb ${i === fullscreenIndex ? 'on' : ''}`} onClick={() => setFullscreenIndex(i)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`data:image/png;base64,${s.imageBase64}`} alt={s.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} draggable={false} />
                  <span className="prs-fs-strip-num">{i + 1}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
