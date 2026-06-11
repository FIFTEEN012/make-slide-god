'use client';

import { useState, useCallback } from 'react';
import type { PresentationPlan, SlideData, SlideType } from '@/types';

const SLIDE_TYPES: SlideType[] = [
  'cover', 'section', 'content', 'quote', 'statistic', 'steps', 'comparison', 'visual', 'summary', 'quiz',
];

const TYPE_LABEL: Record<SlideType, string> = {
  cover: 'Cover', section: 'Section', content: 'Content', quote: 'Quote',
  statistic: 'Stat', steps: 'Steps', comparison: 'Compare', visual: 'Visual', summary: 'Summary',
  quiz: 'Quiz',
};

const TYPE_COLOR: Record<SlideType, string> = {
  cover: 'var(--primary)', section: 'var(--coral)', content: 'var(--sub)',
  quote: 'var(--mint)', statistic: 'var(--amber, #D98A1F)', steps: 'var(--primary)',
  comparison: 'var(--coral)', visual: 'var(--mint)', summary: 'var(--ink)',
  quiz: 'var(--berry, #B8377C)',
};

interface PlanReviewProps {
  plan: PresentationPlan;
  onConfirm: (editedPlan: PresentationPlan) => void;
  onCancel: () => void;
}

// ─── Small inline SVGs ────────────────────────────────────────────────────────
function IcUp() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="18 15 12 9 6 15" />
    </svg>
  );
}
function IcDown() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}
function IcTrash() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
      <path d="M9 6V4h6v2" />
    </svg>
  );
}
function IcCopy() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}
function IcPlus() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}
function IcSparkle() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5z" />
    </svg>
  );
}

export function PlanReview({ plan, onConfirm, onCancel }: PlanReviewProps) {
  const [title, setTitle] = useState(plan.presentationTitle);
  const [slides, setSlides] = useState<SlideData[]>(() =>
    plan.slides.map((s, i) => ({ ...s, slideNumber: i + 1 })),
  );

  // ── Slide mutations ────────────────────────────────────────────────────────
  const updateTitle = useCallback((idx: number, val: string) => {
    setSlides((prev) => prev.map((s, i) => i === idx ? { ...s, title: val } : s));
  }, []);

  const updateType = useCallback((idx: number, val: SlideType) => {
    setSlides((prev) => prev.map((s, i) => i === idx ? { ...s, slideType: val } : s));
  }, []);

  const moveUp = useCallback((idx: number) => {
    if (idx === 0) return;
    setSlides((prev) => {
      const next = [...prev];
      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
      return next.map((s, i) => ({ ...s, slideNumber: i + 1 }));
    });
  }, []);

  const moveDown = useCallback((idx: number) => {
    setSlides((prev) => {
      if (idx >= prev.length - 1) return prev;
      const next = [...prev];
      [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
      return next.map((s, i) => ({ ...s, slideNumber: i + 1 }));
    });
  }, []);

  const deleteSlide = useCallback((idx: number) => {
    setSlides((prev) =>
      prev.filter((_, i) => i !== idx).map((s, i) => ({ ...s, slideNumber: i + 1 })),
    );
  }, []);

  const duplicateSlide = useCallback((idx: number) => {
    setSlides((prev) => {
      const copy = { ...prev[idx] };
      const next = [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)];
      return next.map((s, i) => ({ ...s, slideNumber: i + 1 }));
    });
  }, []);

  const addBlankSlide = useCallback(() => {
    setSlides((prev) => {
      const blank: SlideData = {
        slideNumber: prev.length + 1,
        slideType: 'content',
        title: 'สไลด์ใหม่',
        bulletPoints: [],
        speakerNotes: '',
        imagePrompt: '',
      };
      return [...prev, blank];
    });
  }, []);

  // ── Confirm ────────────────────────────────────────────────────────────────
  const handleConfirm = () => {
    onConfirm({
      ...plan,
      presentationTitle: title.trim() || plan.presentationTitle,
      slides,
    });
  };

  return (
    <div className="prs-card prs-pop-in" style={{ padding: 0, overflow: 'hidden' }}>
      {/* Header */}
      <div style={{
        padding: '18px 22px 14px',
        borderBottom: '1px solid var(--line)',
        background: 'var(--surface)',
      }}>
        <div className="prs-row" style={{ gap: 10, marginBottom: 12 }}>
          <span className="prs-chip prs-chip-primary" style={{ fontSize: 11 }}>
            <IcSparkle /> แผนสไลด์พร้อมแล้ว
          </span>
          <span className="eyebrow" style={{ fontSize: 11, color: 'var(--sub)' }}>
            ตรวจสอบและแก้ไขก่อนสร้างภาพ
          </span>
        </div>

        {/* Editable presentation title */}
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="prs-input"
          style={{ fontSize: 17, fontWeight: 700, width: '100%' }}
          placeholder="ชื่อ Presentation"
          aria-label="ชื่อ Presentation"
        />

        {/* Visual style badge */}
        {plan.theme.visualStyle && (
          <div className="prs-row" style={{ gap: 6, marginTop: 10 }}>
            <span style={{ fontSize: 11, color: 'var(--sub)' }}>Visual Style:</span>
            <span className="prs-chip prs-chip-soft" style={{ fontSize: 11, maxWidth: 340, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {plan.theme.visualStyle}
            </span>
          </div>
        )}
      </div>

      {/* Slide list */}
      <div style={{ maxHeight: 420, overflowY: 'auto', padding: '8px 0' }}>
        {slides.map((slide, idx) => (
          <div
            key={slide.slideNumber}
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto auto 1fr auto',
              alignItems: 'center',
              gap: 10,
              padding: '9px 22px',
              borderBottom: '1px solid var(--line)',
              background: 'var(--paper)',
              transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--surface)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--paper)')}
          >
            {/* Slide number */}
            <span className="mono" style={{ fontSize: 11, color: 'var(--sub)', width: 22, textAlign: 'right', flexShrink: 0 }}>
              {String(slide.slideNumber).padStart(2, '0')}
            </span>

            {/* Type selector */}
            <select
              value={slide.slideType}
              onChange={(e) => updateType(idx, e.target.value as SlideType)}
              className="prs-select"
              style={{
                fontSize: 11,
                padding: '3px 6px',
                color: TYPE_COLOR[slide.slideType] ?? 'var(--sub)',
                fontWeight: 600,
                minWidth: 84,
              }}
              aria-label={`ประเภทสไลด์ ${slide.slideNumber}`}
            >
              {SLIDE_TYPES.map((t) => (
                <option key={t} value={t}>{TYPE_LABEL[t]}</option>
              ))}
            </select>

            {/* Editable title */}
            <input
              type="text"
              value={slide.title}
              onChange={(e) => updateTitle(idx, e.target.value)}
              className="prs-input"
              style={{ fontSize: 13, padding: '4px 8px', minWidth: 0 }}
              aria-label={`ชื่อสไลด์ ${slide.slideNumber}`}
            />

            {/* Actions */}
            <div className="prs-row" style={{ gap: 2, flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => moveUp(idx)}
                disabled={idx === 0}
                className="prs-btn prs-btn-ghost prs-btn-sm"
                title="เลื่อนขึ้น"
                style={{ opacity: idx === 0 ? 0.3 : 1 }}
              >
                <IcUp />
              </button>
              <button
                type="button"
                onClick={() => moveDown(idx)}
                disabled={idx === slides.length - 1}
                className="prs-btn prs-btn-ghost prs-btn-sm"
                title="เลื่อนลง"
                style={{ opacity: idx === slides.length - 1 ? 0.3 : 1 }}
              >
                <IcDown />
              </button>
              <button
                type="button"
                onClick={() => duplicateSlide(idx)}
                className="prs-btn prs-btn-ghost prs-btn-sm"
                title="ทำสำเนา"
              >
                <IcCopy />
              </button>
              <button
                type="button"
                onClick={() => deleteSlide(idx)}
                disabled={slides.length <= 2}
                className="prs-btn prs-btn-ghost prs-btn-sm"
                title="ลบสไลด์"
                style={{ color: 'var(--coral)', opacity: slides.length <= 2 ? 0.3 : 1 }}
              >
                <IcTrash />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Footer actions */}
      <div className="prs-row" style={{
        gap: 10,
        padding: '14px 22px',
        borderTop: '1px solid var(--line)',
        background: 'var(--surface)',
        justifyContent: 'space-between',
      }}>
        <div className="prs-row" style={{ gap: 6 }}>
          <span className="mono" style={{ fontSize: 12, color: 'var(--sub)' }}>
            {slides.length} สไลด์
          </span>
          <span style={{ color: 'var(--line)' }}>·</span>
          <button
            type="button"
            onClick={addBlankSlide}
            className="prs-btn prs-btn-ghost prs-btn-sm"
            style={{ fontSize: 12 }}
          >
            <IcPlus /> เพิ่มสไลด์
          </button>
        </div>
        <div className="prs-row" style={{ gap: 8 }}>
          <button type="button" onClick={onCancel} className="prs-btn prs-btn-ghost">
            ยกเลิก
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={slides.length === 0}
            className="prs-btn prs-btn-coral"
            style={{ gap: 8 }}
          >
            <IcSparkle />
            สร้างภาพ {slides.length} สไลด์ →
          </button>
        </div>
      </div>
    </div>
  );
}
