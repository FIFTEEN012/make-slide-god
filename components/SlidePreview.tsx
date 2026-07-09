'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  DndContext, closestCenter, DragEndEvent, PointerSensor, useSensor, useSensors,
} from '@dnd-kit/core';
import {
  SortableContext, useSortable, arrayMove, rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { SlidePreview } from '@/types';
import { ContextualInsertComposer } from '@/components/ContextualInsertComposer';
import { SlideCandidatePreview } from '@/components/SlideCandidatePreview';
import { AppDialog } from '@/components/ui/dialog';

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
  isInteractionLocked?: boolean;
}

function SortableGridCard({
  slide, onOpenFullscreen, onOpenEdit, onRegenerate, isRegenerating, isInteractionLocked,
}: { slide: SlidePreview } & CardActions) {
  const [hovered, setHovered] = useState(false);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: slide.slideNumber, disabled: isInteractionLocked });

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
          aria-disabled={isInteractionLocked}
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
  slide, onOpenFullscreen, onOpenEdit, onRegenerate, isRegenerating, isInteractionLocked,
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
          <button type="button" className="prs-btn prs-btn-ghost prs-btn-sm" onClick={() => onOpenEdit(slide)} disabled={isInteractionLocked}>
            <IcEdit size={12} /> แก้ไข
          </button>
        )}
        {onRegenerate && (
          <button type="button" className="prs-btn prs-btn-ghost prs-btn-sm" onClick={() => onRegenerate(slide)} disabled={isRegenerating || isInteractionLocked}>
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
  isInteractionLocked?: boolean;
  canInsert?: boolean;
  activeInsertAfterSlideNumber?: number | null;
  insertPhase?: 'idle' | 'composing' | 'generating' | 'preview' | 'committing';
  insertPrompt?: string;
  insertError?: string;
  insertCandidate?: SlidePreview | null;
  onOpenInsert?: (insertAfterSlideNumber: number) => void;
  onSubmitInsert?: (prompt: string) => void;
  onRetryInsert?: () => void;
  onConfirmInsert?: () => void;
  onCancelInsert?: () => void;
  syncStatus?: 'synced' | 'saving' | 'unsynced';
  onRetrySave?: () => void;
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
  isInteractionLocked = false,
  canInsert = false,
  activeInsertAfterSlideNumber = null,
  insertPhase = 'idle',
  insertPrompt = '',
  insertError,
  insertCandidate,
  onOpenInsert,
  onSubmitInsert,
  onRetryInsert,
  onConfirmInsert,
  onCancelInsert,
  syncStatus = 'synced',
  onRetrySave,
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

  // Fullscreen edit states
  const [fsEditTitle, setFsEditTitle] = useState('');
  const [fsEditBullets, setFsEditBullets] = useState<string[]>([]);
  const [fsEditNotes, setFsEditNotes] = useState('');
  const [fsEditImagePrompt, setFsEditImagePrompt] = useState('');
  const [fsLiveImageBase64, setFsLiveImageBase64] = useState('');
  const [fsIsEditingNotes, setFsIsEditingNotes] = useState(false);
  const [fsIsEditingPrompt, setFsIsEditingPrompt] = useState(false);
  const [fsIsSaving, setFsIsSaving] = useState(false);
  const [fsIsRegeneratingImage, setFsIsRegeneratingImage] = useState(false);
  const [fsError, setFsError] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Sync fullscreen editing state when switching slides
  useEffect(() => {
    if (fullscreenIndex !== null && slides[fullscreenIndex]) {
      const s = slides[fullscreenIndex];
      setFsEditTitle(s.title);
      setFsEditBullets([...s.bulletPoints]);
      setFsEditNotes(s.speakerNotes ?? '');
      setFsEditImagePrompt(s.imagePrompt);
      setFsLiveImageBase64(s.imageBase64);
      setFsIsEditingNotes(false);
      setFsIsEditingPrompt(false);
      setFsError('');
    }
  }, [fullscreenIndex, slides]);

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

  const closeEdit = useCallback(() => {
    if (isSavingEdit || isRegeneratingImage) return;
    setEditingSlide(null);
  }, [isSavingEdit, isRegeneratingImage]);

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
    } catch (error) {
      setRepromptError(error instanceof Error ? error.message : 'บันทึกสไลด์ไม่สำเร็จ');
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

  const handleFsSaveSlide = async () => {
    if (fullscreenIndex === null || !onSaveSlide) return;
    setFsIsSaving(true);
    setFsError('');
    try {
      const s = slides[fullscreenIndex];
      await onSaveSlide({
        ...s,
        title: fsEditTitle.trim(),
        bulletPoints: fsEditBullets.map((b) => b.trim()).filter(Boolean),
        imageBase64: fsLiveImageBase64,
        imagePrompt: fsEditImagePrompt.trim(),
        speakerNotes: fsEditNotes.trim() || undefined,
      });
      setFsIsEditingNotes(false);
      setFsIsEditingPrompt(false);
    } catch (err) {
      setFsError(err instanceof Error ? err.message : 'บันทึกสไลด์ไม่สำเร็จ');
    } finally {
      setFsIsSaving(false);
    }
  };

  const handleFsRepromptImage = async () => {
    if (fullscreenIndex === null || !onRepromptSlide || !fsEditImagePrompt.trim()) return;
    setFsIsRegeneratingImage(true);
    setFsError('');
    try {
      const s = slides[fullscreenIndex];
      const newB64 = await onRepromptSlide(
        { ...s, imageBase64: fsLiveImageBase64, imagePrompt: fsEditImagePrompt },
        fsEditImagePrompt.trim(),
      );
      setFsLiveImageBase64(newB64);
      if (onSaveSlide) {
        await onSaveSlide({
          ...s,
          imageBase64: newB64,
          imagePrompt: fsEditImagePrompt.trim(),
        });
      }
    } catch (err) {
      setFsError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสร้างภาพ');
    } finally {
      setFsIsRegeneratingImage(false);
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

  const setFullscreenViewport = useCallback((slideNumber: number, nextZoom: number, nextPan: { x: number; y: number }) => {
    const normalizedZoom = clampZoom(nextZoom);
    const normalizedPan = normalizedZoom <= 1 ? { x: 0, y: 0 } : clampPan(nextPan, normalizedZoom);
    setZoom(normalizedZoom);
    setPan(normalizedPan);
    saveViewState(slideNumber, normalizedZoom, normalizedPan);
  }, [clampPan]);

  const restoreViewState = useCallback((slide: SlidePreview) => {
    const saved = viewStateBySlideRef.current[slide.slideNumber];
    if (saved) {
      setZoom(saved.zoom);
      setPan(saved.pan);
      return;
    }
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const resetView = useCallback(() => {
    if (fullscreenSlide) setFullscreenViewport(fullscreenSlide.slideNumber, 1, { x: 0, y: 0 });
    setIsDragging(false);
    pinchStartDistanceRef.current = null;
  }, [fullscreenSlide, setFullscreenViewport]);

  const navigateFullscreen = useCallback((direction: -1 | 1) => {
    setFullscreenIndex((prev) => {
      if (prev === null) return prev;
      const next = prev + direction;
      if (next < 0 || next >= slides.length) return prev;
      restoreViewState(slides[next]);
      return next;
    });
  }, [slides, restoreViewState]);

  const getTouchDistance = (touches: { length: number; [index: number]: { clientX: number; clientY: number } }) => {
    if (touches.length < 2) return 0;
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const activeEl = document.activeElement;
      const isTyping = activeEl && (
        activeEl.tagName === 'INPUT' || 
        activeEl.tagName === 'TEXTAREA' || 
        activeEl.getAttribute('contenteditable') === 'true'
      );

      if (event.key === 'Escape') {
        if (isTyping) {
          (activeEl as HTMLElement).blur();
          return;
        }
        if (editingSlide) { closeEdit(); return; }
        closeFullscreen();
        return;
      }
      if (isTyping) return;
      if (fullscreenSlide && event.key === 'ArrowLeft') { navigateFullscreen(-1); return; }
      if (fullscreenSlide && event.key === 'ArrowRight') { navigateFullscreen(1); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenSlide, navigateFullscreen, editingSlide, closeFullscreen, closeEdit]);

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    if (isInteractionLocked) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = slides.findIndex((s) => s.slideNumber === active.id);
    const newIndex = slides.findIndex((s) => s.slideNumber === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(slides, oldIndex, newIndex);
    await onReorder?.(reordered);
  }, [slides, onReorder, isInteractionLocked]);

  const handleOpenFullscreen = useCallback((slideNumber: number) => {
    const index = slides.findIndex((s) => s.slideNumber === slideNumber);
    if (index >= 0) {
      restoreViewState(slides[index]);
      setFullscreenIndex(index);
    }
  }, [slides, restoreViewState]);

  const renderInsertSlot = (insertAfterSlideNumber: number) => {
    if (!canInsert || !onOpenInsert || !onSubmitInsert || !onCancelInsert) return null;
    const isActive = activeInsertAfterSlideNumber === insertAfterSlideNumber;
    const label = insertAfterSlideNumber === 0
      ? 'แทรกก่อนสไลด์ 1'
      : `แทรกหลังสไลด์ ${insertAfterSlideNumber}`;

    return (
      <div className={`prs-insert-slot ${isActive ? 'is-active' : ''}`}>
        <div className="prs-insert-slot-line" />
        <button
          type="button"
          className="prs-insert-slot-button"
          aria-label={label}
          title={label}
          disabled={isInteractionLocked}
          onClick={() => onOpenInsert(insertAfterSlideNumber)}
        >
          <IcPlus size={13} />
        </button>
        <div className="prs-insert-slot-line" />
        {isActive && !insertCandidate && (insertPhase === 'composing' || insertPhase === 'generating') && (
          <ContextualInsertComposer
            insertAfterSlideNumber={insertAfterSlideNumber}
            initialPrompt={insertPrompt}
            isGenerating={insertPhase === 'generating'}
            error={insertError}
            onSubmit={onSubmitInsert}
            onCancel={onCancelInsert}
          />
        )}
      </div>
    );
  };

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
              disabled={isRegeneratingAll || isGenerating || isInteractionLocked}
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
              aria-label="มุมมองแบบตาราง"
              aria-pressed={viewMode === 'grid'}
            >
              <IcGrid size={14} />
            </button>
            <button
              type="button"
              className={viewMode === 'list' ? 'on' : ''}
              onClick={() => setViewMode('list')}
              title="List view"
              aria-label="มุมมองแบบรายการ"
              aria-pressed={viewMode === 'list'}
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

      {syncStatus !== 'synced' && (
        <div className={`prs-sync-banner ${syncStatus === 'unsynced' ? 'is-unsynced' : ''}`} role="status">
          <span>{syncStatus === 'saving' ? 'กำลังบันทึกการเปลี่ยนแปลง...' : 'งานอยู่ในหน้านี้แล้ว แต่ยังไม่ซิงก์'}</span>
          {syncStatus === 'unsynced' && onRetrySave && (
            <button type="button" className="prs-btn prs-btn-soft prs-btn-sm" onClick={onRetrySave}>ลองบันทึกอีกครั้ง</button>
          )}
        </div>
      )}

      {renderInsertSlot(0)}

      {/* ── Grid view ─────────────────────────────────────────────────────── */}
      {viewMode === 'grid' && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={slides.map((s) => s.slideNumber)} strategy={rectSortingStrategy}>
            <div className="prs-slides-grid">
              {slides.map((slide) => (
                <div className="prs-slide-sequence-item" key={slide.slideNumber}>
                  <SortableGridCard
                    slide={slide}
                    isRegenerating={regeneratingSlideNumbers.includes(slide.slideNumber)}
                    isInteractionLocked={isInteractionLocked}
                    onOpenFullscreen={handleOpenFullscreen}
                    onOpenEdit={onSaveSlide && !isInteractionLocked ? openEdit : undefined}
                    onRegenerate={!isInteractionLocked ? onRegenerateSlide : undefined}
                  />
                  {renderInsertSlot(slide.slideNumber)}
                </div>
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
            <div className="prs-list-sequence-item" key={slide.slideNumber}>
              <ListCard
                slide={slide}
                isRegenerating={regeneratingSlideNumbers.includes(slide.slideNumber)}
                isInteractionLocked={isInteractionLocked}
                onOpenFullscreen={handleOpenFullscreen}
                onOpenEdit={onSaveSlide && !isInteractionLocked ? openEdit : undefined}
                onRegenerate={!isInteractionLocked ? onRegenerateSlide : undefined}
              />
              {renderInsertSlot(slide.slideNumber)}
            </div>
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

      {insertCandidate && onRetryInsert && onConfirmInsert && onCancelInsert && (
        <SlideCandidatePreview
          candidate={insertCandidate}
          isRetrying={insertPhase === 'generating'}
          isCommitting={insertPhase === 'committing'}
          error={insertError}
          onRetry={onRetryInsert}
          onConfirm={onConfirmInsert}
          onCancel={onCancelInsert}
        />
      )}

      {/* ── Edit Modal ─────────────────────────────────────────────────────── */}
      {editingSlide && (
          <AppDialog
            open
            onOpenChange={(open) => { if (!open && !isSavingEdit) closeEdit(); }}
            title={`แก้ไขสไลด์ที่ ${editingSlide.slideNumber}`}
            description="ปรับเนื้อหา ภาพ และ speaker notes แล้วกดบันทึก"
            className="prs-edit-dialog"
          >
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
                              aria-label={`ลบ bullet ${i + 1}`}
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
                      <span>การ regen แต่ละครั้งใช้เวลาประมาณ 10–20 วินาที</span>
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
          </AppDialog>
      )}

      {/* ── Fullscreen Modal ────────────────────────────────────────────────── */}
      {fullscreenSlide && mounted && typeof window !== 'undefined' && createPortal(
        <>
          <div className="prs-fs-backdrop" onClick={closeFullscreen} />
          <div className="prs-fs-popup" role="dialog" aria-modal="true" aria-label={`ดูสไลด์ ${fullscreenSlide.slideNumber} แบบเต็มจอ`}>
            {/* Header */}
            <header className="prs-fs-header">
              <div className="prs-fs-header-nav">
                <button
                  type="button"
                  className="prs-fs-nav-btn"
                  onClick={() => navigateFullscreen(-1)}
                  disabled={fullscreenIndex === 0}
                  aria-label="สไลด์ก่อนหน้า"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">arrow_back</span>
                  <span>ก่อนหน้า</span>
                </button>
                <div className="prs-fs-header-divider" />
                <button
                  type="button"
                  className="prs-fs-nav-btn"
                  onClick={() => navigateFullscreen(1)}
                  disabled={fullscreenIndex === slides.length - 1}
                  aria-label="สไลด์ถัดไป"
                >
                  <span>ถัดไป</span>
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">arrow_forward</span>
                </button>
              </div>

              <div className="prs-fs-header-title">
                <h1>ตรวจดูสไลด์ก่อนนำไปใช้จริง</h1>
                <p>แนะนำให้ตรวจข้อความและภาพประกอบก่อนดาวน์โหลดไฟล์สุดท้าย</p>
              </div>

              <button
                type="button"
                className="prs-fs-close-btn"
                onClick={closeFullscreen}
                aria-label="ปิดโหมดเต็มจอ"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }} aria-hidden="true">close</span>
              </button>
            </header>

            {/* Split Workspace */}
            <div className="prs-fs-workspace">
              {/* Left Column: Slide Preview */}
              <main className="prs-fs-stage">
                <div
                  ref={viewportRef}
                  className="prs-fs-slide-wrap"
                  style={{ touchAction: 'none', cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default' }}
                  onWheel={(e) => {
                    e.preventDefault();
                    const delta = e.deltaY < 0 ? 0.1 : -0.1;
                    setFullscreenViewport(fullscreenSlide.slideNumber, zoom + delta, pan);
                  }}
                  onDoubleClick={() => {
                    if (zoom > 1) {
                      setFullscreenViewport(fullscreenSlide.slideNumber, 1, { x: 0, y: 0 });
                      return;
                    }
                    setFullscreenViewport(fullscreenSlide.slideNumber, 2, pan);
                  }}
                  onMouseDown={(e) => { if (zoom <= 1) return; setIsDragging(true); dragStartRef.current = { x: e.clientX, y: e.clientY }; panStartRef.current = pan; }}
                  onMouseMove={(e) => {
                    if (!isDragging || !dragStartRef.current) return;
                    const dx = e.clientX - dragStartRef.current.x;
                    const dy = e.clientY - dragStartRef.current.y;
                    setFullscreenViewport(fullscreenSlide.slideNumber, zoom, {
                      x: panStartRef.current.x + dx,
                      y: panStartRef.current.y + dy,
                    });
                  }}
                  onMouseUp={() => { setIsDragging(false); dragStartRef.current = null; }}
                  onMouseLeave={() => { setIsDragging(false); dragStartRef.current = null; }}
                  onTouchStart={(e) => {
                    if (e.touches.length === 2) { pinchStartDistanceRef.current = getTouchDistance(e.touches); pinchStartZoomRef.current = zoom; setIsDragging(false); return; }
                    if (e.touches.length === 1 && zoom > 1) { setIsDragging(true); dragStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; panStartRef.current = pan; }
                  }}
                  onTouchMove={(e) => {
                    if (e.touches.length === 2 && pinchStartDistanceRef.current) {
                      e.preventDefault();
                      const cd = getTouchDistance(e.touches);
                      const ratio = cd / pinchStartDistanceRef.current;
                      setFullscreenViewport(fullscreenSlide.slideNumber, pinchStartZoomRef.current * ratio, pan);
                      return;
                    }
                    if (e.touches.length === 1 && isDragging && dragStartRef.current) {
                      e.preventDefault();
                      const dx = e.touches[0].clientX - dragStartRef.current.x;
                      const dy = e.touches[0].clientY - dragStartRef.current.y;
                      setFullscreenViewport(fullscreenSlide.slideNumber, zoom, {
                        x: panStartRef.current.x + dx,
                        y: panStartRef.current.y + dy,
                      });
                    }
                  }}
                  onTouchEnd={(e) => { if (e.touches.length < 2) { pinchStartDistanceRef.current = null; pinchStartZoomRef.current = zoom; } if (e.touches.length === 0) { setIsDragging(false); dragStartRef.current = null; } }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`data:image/png;base64,${fsLiveImageBase64 || fullscreenSlide.imageBase64}`}
                    alt={`สไลด์ ${fullscreenSlide.slideNumber}: ${fullscreenSlide.title}`}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', userSelect: 'none', transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: 'center center' }}
                    draggable={false}
                  />

                  {/* Regenerating overlay */}
                  {fsIsRegeneratingImage && (
                    <div className="prs-thumb-regen-overlay" style={{ background: 'rgba(0,0,0,0.65)' }}>
                      <span className="prs-spinner" />
                      <span style={{ color: 'white', fontWeight: 'bold' }}>กำลังสร้างภาพใหม่...</span>
                    </div>
                  )}
                </div>

                <div className="prs-fs-slide-zoom-hint">
                  <span className="material-symbols-outlined" style={{ fontSize: 18 }} aria-hidden="true">zoom_in</span>
                  <span>คลิกสองครั้งเพื่อขยาย หรือหมุนลูกกลิ้งเม้าส์เพื่อซูม</span>
                </div>
              </main>

              {/* Right Column: Details Side Panel */}
              <aside className="prs-fs-details">
                <div className="prs-fs-details-scroll custom-scrollbar">
                  {/* Slide Identity Header */}
                  <div className="prs-fs-meta-row">
                    <span className="prs-fs-slide-num">สไลด์ {String(fullscreenSlide.slideNumber).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}</span>
                    <span className="prs-fs-type-tag">
                      <span className="material-symbols-outlined" style={{ fontSize: 14 }} aria-hidden="true">article</span>
                      <span>{TYPE_LABEL[fullscreenSlide.slideType] || fullscreenSlide.slideType}</span>
                    </span>
                  </div>

                  {/* Slide Title */}
                  <h2 className="prs-fs-title">{fullscreenSlide.title}</h2>

                  {/* Bullet Points */}
                  <section className="prs-fs-section">
                    <div className="prs-fs-section-header">
                      <div className="prs-fs-section-title">
                        <span className="material-symbols-outlined" aria-hidden="true">format_list_bulleted</span>
                        <span>เนื้อหาหลัก</span>
                      </div>
                    </div>
                    <ul className="prs-fs-bullets">
                      {fullscreenSlide.bulletPoints.map((bullet, idx) => (
                        <li key={idx} className="prs-fs-bullet-item">
                          <span className="prs-fs-bullet-dot" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  {/* Speaker Notes */}
                  <section className="prs-fs-section">
                    <div className="prs-fs-section-header">
                      <div className="prs-fs-section-title">
                        <span className="material-symbols-outlined" aria-hidden="true">record_voice_over</span>
                        <span>บันทึกผู้บรรยาย</span>
                      </div>
                      <button
                        type="button"
                        className="prs-fs-section-btn"
                        onClick={() => setFsIsEditingNotes(!fsIsEditingNotes)}
                        disabled={fsIsSaving}
                      >
                        {fsIsEditingNotes ? 'ยกเลิก' : 'แก้ไข'}
                      </button>
                    </div>

                    {fsIsEditingNotes ? (
                      <textarea
                        className="prs-fs-notes-textarea"
                        rows={4}
                        value={fsEditNotes}
                        onChange={(e) => setFsEditNotes(e.target.value)}
                        placeholder="เพิ่มบันทึกคำอธิบายสำหรับผู้บรรยาย..."
                        disabled={fsIsSaving}
                      />
                    ) : (
                      <div className="prs-fs-notes-card">
                        {fsEditNotes ? `"${fsEditNotes}"` : '(ไม่มีบันทึกผู้บรรยาย)'}
                      </div>
                    )}
                  </section>

                  {/* Image Prompt */}
                  <section className="prs-fs-section">
                    <div className="prs-fs-section-header">
                      <div className="prs-fs-section-title">
                        <span className="material-symbols-outlined" aria-hidden="true">image_search</span>
                        <span>คำสั่งสร้างภาพประกอบ</span>
                      </div>
                      <button
                        type="button"
                        className="prs-fs-section-btn"
                        onClick={() => setFsIsEditingPrompt(!fsIsEditingPrompt)}
                        disabled={fsIsRegeneratingImage || fsIsSaving}
                      >
                        {fsIsEditingPrompt ? 'ยกเลิก' : 'Edit'}
                      </button>
                    </div>

                    {fsIsEditingPrompt ? (
                      <textarea
                        className="prs-fs-prompt-textarea"
                        rows={3}
                        value={fsEditImagePrompt}
                        onChange={(e) => setFsEditImagePrompt(e.target.value)}
                        placeholder="อธิบายภาพที่ต้องการ เช่น high resolution photograph of..."
                        disabled={fsIsRegeneratingImage || fsIsSaving}
                      />
                    ) : (
                      <div className="prs-fs-prompt-card">
                        <span style={{ opacity: 0.6 }}>/imagine prompt:</span> {fsEditImagePrompt}
                        <button
                          type="button"
                          className="prs-fs-prompt-copy-btn"
                          title="คัดลอกพรออมต์"
                          onClick={() => {
                            navigator.clipboard.writeText(fsEditImagePrompt);
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }} aria-hidden="true">content_copy</span>
                        </button>
                      </div>
                    )}
                  </section>

                  {fsError && (
                    <div className="prs-info-block" style={{ color: 'var(--coral)', marginBottom: 20 }}>
                      <IcAlert size={13} /> <span>{fsError}</span>
                    </div>
                  )}
                </div>

                {/* Desktop Actions Footer */}
                <div className="prs-fs-actions-footer">
                  <button
                    type="button"
                    className="prs-fs-btn-primary"
                    onClick={handleFsRepromptImage}
                    disabled={fsIsRegeneratingImage || !fsEditImagePrompt.trim() || fsIsSaving}
                  >
                    {fsIsRegeneratingImage ? (
                      <>
                        <span className="prs-spinner" />
                        <span>กำลังสร้าง...</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">auto_fix_high</span>
                        <span>สร้างภาพใหม่</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className="prs-fs-btn-secondary"
                    onClick={handleFsSaveSlide}
                    disabled={fsIsSaving || fsIsRegeneratingImage}
                  >
                    {fsIsSaving ? (
                      <>
                        <span className="prs-spinner" style={{ borderColor: 'var(--prs-primary) transparent var(--prs-primary) transparent' }} />
                        <span>กำลังบันทึก...</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined" aria-hidden="true">check</span>
                        <span>บันทึกสไลด์นี้</span>
                      </>
                    )}
                  </button>
                </div>
              </aside>
            </div>

            {/* Mobile Navigation bar */}
            <div className="prs-fs-mobile-nav">
              <button
                type="button"
                className="prs-fs-mobile-nav-btn"
                onClick={() => navigateFullscreen(-1)}
                disabled={fullscreenIndex === 0}
              >
                <span className="material-symbols-outlined" aria-hidden="true">arrow_back</span>
                <span>ก่อนหน้า</span>
              </button>
              <button
                type="button"
                className="prs-fs-mobile-save-btn"
                onClick={handleFsSaveSlide}
                disabled={fsIsSaving}
                aria-label="บันทึกสไลด์"
              >
                <span className="material-symbols-outlined" aria-hidden="true">save</span>
              </button>
              <button
                type="button"
                className="prs-fs-mobile-nav-btn"
                onClick={() => navigateFullscreen(1)}
                disabled={fullscreenIndex === slides.length - 1}
              >
                <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                <span>ถัดไป</span>
              </button>
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  );
}
