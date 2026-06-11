'use client';

import type { ProgressStep } from '@/types';

interface ProgressTrackerProps {
  steps: ProgressStep[];
  percent: number;
  detail: string;
  slideStreamCount?: number;
  totalSlides?: number;
  onCancel?: () => void;
}

const STEP_ENGLISH: Record<string, string> = {
  planning: 'Planning',
  writing: 'Writing',
  images: 'Generating Images',
  building: 'Building PPTX',
  complete: 'Complete',
};

export function ProgressTracker({ steps, percent, detail, slideStreamCount = 0, totalSlides = 10, onCancel }: ProgressTrackerProps) {
  const activeStep = steps.find((s) => s.status === 'active');
  const activeStepId = activeStep?.id ?? 'planning';

  return (
    <div className="prs-card prs-progress-card prs-pop-in">
      {/* Header */}
      <div className="prs-progress-header">
        <div className="prs-row" style={{ gap: 12 }}>
          <div className="prs-progress-pulse">
            <span className="prs-pulse-ring" />
            <span className="prs-pulse-dot" />
          </div>
          <div>
            <div className="prs-progress-title">กำลังเตรียมสไลด์ของคุณ</div>
            <div className="prs-progress-sub mono">{detail || 'Starting up...'}</div>
          </div>
        </div>
        <div className="prs-progress-percent">
          <span className="prs-percent-number display">{Math.round(percent)}</span>
          <span style={{ fontSize: 18, color: 'var(--sub)', marginLeft: 2 }}>%</span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="prs-progress-bar">
        <div className="prs-progress-bar-fill" style={{ width: `${percent}%` }}>
          <span className="prs-progress-shimmer" />
        </div>
      </div>

      {/* Steps */}
      <ol className="prs-progress-steps">
        {steps.map((step) => {
          const status = step.status; // 'done' | 'active' | 'pending'
          return (
            <li key={step.id} className={`prs-progress-step ${status}`}>
              <div className="prs-step-marker">
                {status === 'done' ? (
                  <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
                    <path d="M2.5 6.5L5.5 9.5L10.5 3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                ) : status === 'active' ? (
                  <span className="prs-step-loader" />
                ) : (
                  <span className="prs-step-dot" />
                )}
              </div>
              <div className="prs-step-content">
                <div className="prs-step-label">{step.thaiLabel}</div>
                <div className="prs-step-english">{STEP_ENGLISH[step.id] ?? step.label}</div>
              </div>
              {status === 'active' && step.detail && (
                <div className="prs-step-detail-tag">
                  <span className="prs-typing-dots"><span /><span /><span /></span>
                  <span style={{ fontSize: 11 }}>{step.detail.slice(0, 42)}</span>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {/* Slide stream meter — shown when on images step */}
      {activeStepId === 'images' && slideStreamCount > 0 && (
        <div className="prs-slide-stream-meter prs-fade-in">
          <div className="prs-row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="eyebrow">สไลด์ที่สร้างเสร็จแล้ว</span>
            <span className="mono" style={{ fontSize: 12, fontWeight: 600 }}>
              {slideStreamCount} / {totalSlides}
            </span>
          </div>
          <div className="prs-stream-dots">
            {Array.from({ length: totalSlides }).map((_, i) => (
              <span
                key={i}
                className={`prs-stream-dot ${i < slideStreamCount ? 'done' : i === slideStreamCount ? 'active' : ''}`}
              />
            ))}
          </div>
        </div>
      )}

      {/* Fun fact */}
      <div className="prs-fun-fact" style={{ marginBottom: onCancel ? 16 : 0 }}>
        <svg width="13" height="13" viewBox="0 0 13 13" fill="none" style={{ color: 'var(--primary)', flexShrink: 0 }}>
          <circle cx="6.5" cy="6.5" r="5.5" stroke="currentColor" strokeWidth="1.4"/>
          <path d="M6.5 5.5V9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
          <circle cx="6.5" cy="3.5" r="0.6" fill="currentColor"/>
        </svg>
        <span>
          <strong>เคล็ดลับ:</strong> คุณสามารถแก้ไขสไลด์ทีละสไลด์หรือสั่ง regen ภาพได้หลังจากสร้างเสร็จ
        </span>
      </div>

      {/* Cancel button */}
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="prs-stop-btn"
          title="หยุดการสร้างสไลด์และย้อนกลับ"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          </svg>
          หยุดสร้างสไลด์ทันที
        </button>
      )}
    </div>
  );
}
