'use client';

import type { SlidePreview } from '@/types';
import { AppDialog } from '@/components/ui/dialog';

interface SlideCandidatePreviewProps {
  candidate: SlidePreview;
  isRetrying?: boolean;
  isCommitting?: boolean;
  error?: string;
  onConfirm: () => void;
  onRetry: () => void;
  onCancel: () => void;
}

export function SlideCandidatePreview({
  candidate,
  isRetrying = false,
  isCommitting = false,
  error,
  onConfirm,
  onRetry,
  onCancel,
}: SlideCandidatePreviewProps) {
  const isBusy = isRetrying || isCommitting;

  return (
    <AppDialog
      open
      onOpenChange={(open) => { if (!open && !isBusy) onCancel(); }}
      title="ตัวอย่างสไลด์ใหม่"
      description="ตรวจสอบเนื้อหาและภาพก่อนแทรกลงในงานนำเสนอ"
      className="prs-candidate-dialog"
    >
        <div className="prs-candidate-title-row">
          <div>
            <div className="prs-candidate-eyebrow">AI CANDIDATE · {candidate.slideType}</div>
            <h2>{candidate.title}</h2>
          </div>
          <span className="prs-chip prs-chip-mint">Preview</span>
        </div>

        <div className="prs-candidate-body">
          <div className="prs-candidate-image-wrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`data:image/png;base64,${candidate.imageBase64}`} alt={candidate.title} />
            {isBusy && (
              <div className="prs-candidate-busy" role="status">
                <span className="prs-spinner" />
                {isRetrying ? 'กำลังลองออกแบบใหม่' : 'กำลังสร้างไฟล์ PowerPoint'}
              </div>
            )}
          </div>
          <div className="prs-candidate-details">
            <div>
              <span className="prs-candidate-label">เนื้อหา</span>
              {candidate.bulletPoints.length > 0 ? (
                <ul>{candidate.bulletPoints.map((bullet, index) => <li key={`${index}-${bullet}`}>{bullet}</li>)}</ul>
              ) : <p className="prs-candidate-empty">ไม่มี bullet points</p>}
            </div>
            <div>
              <span className="prs-candidate-label">Speaker notes</span>
              <p>{candidate.speakerNotes || 'ไม่มี speaker notes'}</p>
            </div>
            {error && <div className="prs-insert-error" role="alert">{error}</div>}
          </div>
        </div>

        <footer className="prs-candidate-actions">
          <button type="button" className="prs-btn prs-btn-ghost" onClick={onCancel} disabled={isBusy}>ยกเลิก</button>
          <button type="button" className="prs-btn prs-btn-soft" onClick={onRetry} disabled={isBusy}>ลองใหม่</button>
          <button type="button" className="prs-btn prs-btn-primary" onClick={onConfirm} disabled={isBusy}>แทรกสไลด์</button>
        </footer>
    </AppDialog>
  );
}
