'use client';

import { useState } from 'react';
import type { SlidePreview } from '@/types';

interface DownloadCardProps {
  blobUrl: string;
  fileName: string;
  fileSize: string;
  slideCount: number;
  presentationTitle?: string;
  slides?: SlidePreview[];
  onReset?: () => void;
  actualCostThb?: string;
  cloudPresentationId?: string;
}

async function exportPDF(slides: SlidePreview[], title: string): Promise<void> {
  const { default: jsPDF } = await import('jspdf');
  const W = 792;
  const H = Math.round((W * 9) / 16);
  const pdf = new jsPDF({ unit: 'pt', format: [W, H] });
  for (let i = 0; i < slides.length; i++) {
    if (i > 0) pdf.addPage([W, H]);
    const { imageBase64 } = slides[i];
    if (imageBase64) pdf.addImage(`data:image/png;base64,${imageBase64}`, 'PNG', 0, 0, W, H);
  }
  const safeName = title.replace(/[^\w฀-๿\s-]/g, '').trim() || 'presentation';
  pdf.save(`${safeName}.pdf`);
}

export function DownloadCard({ blobUrl, fileName, fileSize, slideCount, presentationTitle, slides, onReset, actualCostThb, cloudPresentationId }: DownloadCardProps) {
  const [downloaded, setDownloaded] = useState(false);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleDownload = () => {
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);
  };

  const handleExportPDF = async () => {
    if (!slides?.length || isExportingPDF) return;
    setIsExportingPDF(true);
    try {
      const title = (presentationTitle ?? fileName).replace(/\.pptx$/i, '');
      await exportPDF(slides, title);
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handleShare = async () => {
    if (!cloudPresentationId || isSharing) return;
    setIsSharing(true);
    try {
      const res = await fetch(`/api/presentation/${cloudPresentationId}/share-token`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json() as { shareToken: string; shareUrl: string };
        const fullUrl = `${window.location.origin}${data.shareUrl}`;
        setShareUrl(fullUrl);
        setShowShareModal(true);
      }
    } finally {
      setIsSharing(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <div className="prs-download-card prs-pop-in">
        {/* Confetti background */}
        <div className="prs-dl-bg">
          <span className="confetti">✦</span>
          <span className="confetti">●</span>
          <span className="confetti">▲</span>
          <span className="confetti">◆</span>
          <span className="confetti">+</span>
          <span className="confetti">✦</span>
        </div>

        <div className="prs-dl-content">
          {/* File icon */}
          <div className="prs-dl-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
              <line x1="16" y1="13" x2="8" y2="13"/>
              <line x1="16" y1="17" x2="8" y2="17"/>
              <polyline points="10 9 9 9 8 9"/>
            </svg>
            <span className="prs-dl-icon-badge">
              <svg width="11" height="11" viewBox="0 0 13 13" fill="none">
                <path d="M2.5 6.5L5.5 9.5L10.5 3.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </span>
          </div>

          {/* Title + meta */}
          <div className="prs-col" style={{ gap: 6, flex: 1, minWidth: 0 }}>
            <div className="prs-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="prs-dl-headline">เสร็จแล้ว!</span>
              <span className="prs-chip prs-chip-mint">
                <svg width="11" height="11" viewBox="0 0 13 13" fill="none">
                  <path d="M2.5 6.5L5.5 9.5L10.5 3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                .pptx พร้อมดาวน์โหลด
              </span>
            </div>
            <div className="prs-dl-meta">
              <span className="mono">{fileName}</span>
              <span className="dot-faint" />
              <span>{slideCount} สไลด์</span>
              <span className="dot-faint" />
              <span>{fileSize}</span>
              {actualCostThb && (
                <>
                  <span className="dot-faint" />
                  <span className="mono" style={{ color: 'var(--sub)' }}>ใช้จ่าย {actualCostThb} บาท</span>
                </>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="prs-dl-actions">
            {onReset && (
              <button type="button" onClick={onReset} className="prs-btn prs-btn-ghost">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="1 4 1 10 7 10"/>
                  <path d="M3.51 15a9 9 0 1 0 .49-4.51"/>
                </svg>
                สร้างใหม่
              </button>
            )}

            {/* Share link (only available when saved to cloud) */}
            {cloudPresentationId && (
              <button
                type="button"
                onClick={handleShare}
                disabled={isSharing}
                className="prs-btn prs-btn-ghost"
              >
                {isSharing ? (
                  <><span className="prs-spinner" />กำลังสร้าง...</>
                ) : (
                  <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
                      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
                    </svg>
                    แชร์ลิงค์
                  </>
                )}
              </button>
            )}

            {/* PDF export */}
            {slides && slides.length > 0 && (
              <button
                type="button"
                onClick={handleExportPDF}
                disabled={isExportingPDF}
                className="prs-btn prs-btn-ghost"
              >
                {isExportingPDF ? (
                  <><span className="prs-spinner" />PDF...</>
                ) : (
                  <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                      <polyline points="14 2 14 8 20 8"/>
                    </svg>
                    Export PDF
                  </>
                )}
              </button>
            )}

            {/* PPTX download */}
            <a
              href={blobUrl || '#'}
              download={fileName}
              onClick={handleDownload}
              className={`prs-btn prs-btn-lg ${downloaded ? 'prs-btn-soft' : 'prs-btn-coral'}`}
              style={{ textDecoration: 'none' }}
            >
              {downloaded ? (
                <>
                  <svg width="15" height="15" viewBox="0 0 13 13" fill="none">
                    <path d="M2.5 6.5L5.5 9.5L10.5 3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  ดาวน์โหลดแล้ว
                </>
              ) : (
                <>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="7 10 12 15 17 10"/>
                    <line x1="12" y1="15" x2="12" y2="3"/>
                  </svg>
                  ดาวน์โหลด PowerPoint
                </>
              )}
            </a>
          </div>
        </div>
      </div>

      {/* Share modal */}
      {showShareModal && shareUrl && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 16,
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowShareModal(false); }}
        >
          <div className="prs-card prs-pop-in" style={{ width: '100%', maxWidth: 480, padding: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <span style={{ fontWeight: 700, fontSize: 16 }}>🔗 แชร์ Presentation</span>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="prs-btn prs-btn-ghost prs-btn-sm"
                style={{ padding: '2px 8px' }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: 13, color: 'var(--sub)', marginBottom: 14, lineHeight: 1.6 }}>
              ใครก็ตามที่มีลิงค์นี้สามารถดู presentation ได้ (อ่านอย่างเดียว)
            </p>

            <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
              <input
                readOnly
                value={shareUrl}
                className="prs-input"
                style={{ flex: 1, fontSize: 12, fontFamily: 'monospace', cursor: 'text' }}
                onFocus={(e) => e.target.select()}
              />
              <button
                type="button"
                onClick={handleCopy}
                className={`prs-btn ${copied ? 'prs-btn-soft' : 'prs-btn-primary'}`}
                style={{ flexShrink: 0 }}
              >
                {copied ? '✓ คัดลอกแล้ว' : '⎘ คัดลอก'}
              </button>
            </div>

            <div style={{ marginTop: 16, fontSize: 12, color: 'var(--sub)' }}>
              หรือดูได้ที่:{' '}
              <a href={shareUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)' }}>
                เปิดในหน้าต่างใหม่ →
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
