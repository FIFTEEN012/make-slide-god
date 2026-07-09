'use client';

import { Check, ImageIcon, Info, Layers, LoaderCircle, X } from 'lucide-react';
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
  researching: 'Researching',
  planning: 'Planning',
  images: 'Generating Images',
  building: 'Building PPTX',
  complete: 'Complete',
};

export function ProgressTracker({ steps, percent, detail, slideStreamCount = 0, totalSlides = 10, onCancel }: ProgressTrackerProps) {
  const activeStep = steps.find((s) => s.status === 'active');
  const safePercent = Math.min(100, Math.max(0, Math.round(Number.isFinite(percent) ? percent : 0)));
  const displayTotalSlides = Math.max(0, Math.round(Number.isFinite(totalSlides) ? totalSlides : 0));
  const displaySlideCount = Math.min(displayTotalSlides, Math.max(0, Math.round(Number.isFinite(slideStreamCount) ? slideStreamCount : 0)));
  const currentDetail = detail.trim() || activeStep?.detail?.trim() || 'กำลังประมวลผลข้อมูล...';
  const activeStepLabel = activeStep?.thaiLabel ?? 'กำลังทำงาน';

  return (
    <section className="prs-card prs-progress-card prs-pop-in" aria-labelledby="generation-progress-title">
      <div className="prs-progress-intro">
        <div className="prs-progress-badge" aria-label="AI กำลังทำงาน">
          <span className="prs-progress-badge-dot" />
          AI Is Working
        </div>
        <div className="prs-progress-header">
          <h2 id="generation-progress-title" className="prs-progress-title">กำลังสร้างสไลด์ของคุณ</h2>
          <p className="prs-progress-description">
            PRS Slide กำลังช่วยวางโครงเรื่อง สร้างภาพประกอบ และจัดทำไฟล์ PowerPoint ให้พร้อมใช้งาน
          </p>
        </div>
      </div>

      <div className="prs-progress-meter">
        <div className="prs-progress-meter-row">
          <div className="prs-progress-percent" aria-label={`ความคืบหน้า ${safePercent} เปอร์เซ็นต์`}>
            <span className="prs-percent-number display">{safePercent}</span>
            <span className="prs-progress-percent-unit">%</span>
          </div>
          <span className="prs-progress-caption">
            {safePercent >= 100 ? 'เสร็จสมบูรณ์' : safePercent >= 70 ? 'ใกล้เสร็จแล้ว...' : 'กำลังดำเนินการ...'}
          </span>
        </div>

        <div
          className="prs-progress-bar"
          role="progressbar"
          aria-label="ความคืบหน้าการสร้างสไลด์"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={safePercent}
        >
          <div className="prs-progress-bar-fill" style={{ width: `${safePercent}%` }}>
            <span className="prs-progress-shimmer" />
          </div>
        </div>
      </div>

      <div className="prs-progress-stats">
        <div className="prs-progress-stat-card" role="status" aria-live="polite">
          <div className="prs-progress-stat-icon detail" aria-hidden="true">
            <ImageIcon size={24} strokeWidth={2.1} />
          </div>
          <div>
            <div className="prs-progress-stat-kicker">สถานะปัจจุบัน</div>
            <div className="prs-progress-stat-value">{currentDetail}</div>
          </div>
        </div>

        {displayTotalSlides > 0 && (
          <div className="prs-progress-stat-card">
            <div className="prs-progress-stat-icon" aria-hidden="true">
              <Layers size={24} strokeWidth={2.1} />
            </div>
            <div>
              <div className="prs-progress-stat-kicker">ความคืบหน้า</div>
              <div className="prs-progress-stat-value">
                สร้างแล้ว {displaySlideCount} จาก {displayTotalSlides} สไลด์
              </div>
            </div>
          </div>
        )}
      </div>

      {displayTotalSlides > 0 && (
        <div className="prs-slide-stream-meter prs-fade-in">
          <div className="prs-slide-stream-header">
            <span className="eyebrow">สไลด์ที่สร้างเสร็จแล้ว</span>
            <span className="mono">{displaySlideCount} / {displayTotalSlides}</span>
          </div>
          <div className="prs-stream-dots">
            {Array.from({ length: displayTotalSlides }).map((_, i) => (
              <span
                key={i}
                className={`prs-stream-dot ${i < displaySlideCount ? 'done' : i === displaySlideCount ? 'active' : ''}`}
              />
            ))}
          </div>
        </div>
      )}

      <div className="prs-progress-timeline-wrap">
        <div className="prs-progress-timeline-heading">
          <span>ขั้นตอนการทำงาน</span>
          <span>{activeStepLabel}</span>
        </div>
        <ol className="prs-progress-steps">
          {steps.map((step) => {
            const status = step.status;
            return (
              <li key={step.id} className={`prs-progress-step ${status}`}>
                <div className="prs-step-marker" aria-hidden="true">
                  {status === 'done' ? (
                    <Check size={18} strokeWidth={2.8} />
                  ) : status === 'active' ? (
                    <LoaderCircle className="prs-step-loader" size={18} strokeWidth={2.6} />
                  ) : (
                    <span className="prs-step-dot" />
                  )}
                </div>
                <div className="prs-step-content">
                  <div className="prs-step-label">{step.thaiLabel}</div>
                  <div className="prs-step-english">{STEP_ENGLISH[step.id] ?? step.label}</div>
                </div>
                {status === 'active' && step.detail && (
                  <div className="prs-step-detail-tag" title={step.detail}>
                    <span className="prs-typing-dots" aria-hidden="true"><span /><span /><span /></span>
                    <span>{step.detail}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="prs-progress-actions">
        <p className="prs-progress-helper">
          <Info size={17} strokeWidth={2} aria-hidden="true" />
          ขั้นตอนนี้อาจใช้เวลาสักครู่ โดยเฉพาะเมื่อมีการสร้างภาพประกอบหลายสไลด์
        </p>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="prs-stop-btn"
            title="ยกเลิกการสร้างสไลด์และย้อนกลับ"
          >
            <X className="prs-progress-cancel-icon" size={16} strokeWidth={2.5} aria-hidden="true" />
            ยกเลิกการสร้าง
          </button>
        )}
      </div>
    </section>
  );
}
