'use client';

import { useState } from 'react';
import type { SlidePreview } from '@/types';
import { AppDialog } from '@/components/ui/dialog';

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
  const safeName = title.replace(/[^\wก-๙\s-]/g, '').trim() || 'presentation';
  pdf.save(`${safeName}.pdf`);
}

export function DownloadCard({
  blobUrl,
  fileName,
  fileSize,
  slideCount,
  presentationTitle,
  slides,
  onReset,
  actualCostThb,
  cloudPresentationId,
}: DownloadCardProps) {
  const [downloaded, setDownloaded] = useState(false);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState('');

  const handleDownload = () => {
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);
  };

  const handleExportPDF = async () => {
    if (!slides?.length || isExportingPDF) return;
    setIsExportingPDF(true);
    setActionError('');
    try {
      const title = (presentationTitle ?? fileName).replace(/\.pptx$/i, '');
      await exportPDF(slides, title);
    } catch {
      setActionError('ส่งออก PDF ไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handleShare = async () => {
    if (!cloudPresentationId || isSharing) return;
    setIsSharing(true);
    setActionError('');
    try {
      const res = await fetch(`/api/presentation/${cloudPresentationId}/share-token`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json() as { shareToken: string; shareUrl: string };
        const fullUrl = `${window.location.origin}${data.shareUrl}`;
        setShareUrl(fullUrl);
        setShowShareModal(true);
      } else {
        setActionError('สร้างลิงก์แชร์ไม่สำเร็จ กรุณาลองอีกครั้ง');
      }
    } catch {
      setActionError('เชื่อมต่อเพื่อสร้างลิงก์แชร์ไม่ได้');
    } finally {
      setIsSharing(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError('คัดลอกอัตโนมัติไม่ได้ กรุณาเลือกข้อความในช่องลิงก์');
    }
  };

  const displayTitle = presentationTitle?.trim() || fileName.replace(/\.pptx$/i, '') || 'งานนำเสนอของคุณ';
  const stats = [
    { label: 'จำนวนสไลด์', value: `${slideCount} สไลด์` },
    { label: 'ขนาดไฟล์', value: fileSize || 'กำลังเตรียมไฟล์' },
    ...(actualCostThb ? [{ label: 'ค่าใช้จ่ายโดยประมาณ', value: `${actualCostThb} บาท` }] : []),
  ];

  return (
    <>
      <section className="prs-download-card prs-download-success prs-pop-in" aria-labelledby="download-success-title">
        <div className="prs-download-success-mark" aria-hidden="true">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6L9 17l-5-5" />
          </svg>
        </div>

        <div className="prs-download-success-copy">
          <span className="prs-download-kicker">สร้างไฟล์สำเร็จ</span>
          <h2 id="download-success-title">สไลด์ PowerPoint พร้อมใช้งานแล้ว</h2>
          <p>
            PRS Slide จัดทำไฟล์สำหรับ “{displayTitle}” เรียบร้อยแล้ว ดาวน์โหลดไฟล์
            PowerPoint หรือแชร์พรีวิวให้ผู้อื่นตรวจดูได้ทันที
          </p>
        </div>

        <div className="prs-download-stats" aria-label="รายละเอียดไฟล์">
          {stats.map((item) => (
            <div className="prs-download-stat" key={item.label}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
            </div>
          ))}
        </div>

        <div className="prs-download-file">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
          <span className="mono">{fileName || 'presentation.pptx'}</span>
          <span className="prs-chip prs-chip-mint">.pptx พร้อมดาวน์โหลด</span>
        </div>

        <div className="prs-download-actions">
          <div className="prs-download-secondary-actions">
            {onReset && (
              <button type="button" onClick={onReset} className="prs-btn prs-btn-ghost">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="1 4 1 10 7 10" />
                  <path d="M3.51 15a9 9 0 1 0 .49-4.51" />
                </svg>
                สร้างใหม่
              </button>
            )}

            {cloudPresentationId && (
              <button
                type="button"
                onClick={handleShare}
                disabled={isSharing}
                className="prs-btn prs-btn-ghost"
              >
                {isSharing ? (
                  <><span className="prs-spinner" />กำลังสร้างลิงก์...</>
                ) : (
                  <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
                      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                    </svg>
                    แชร์ลิงก์
                  </>
                )}
              </button>
            )}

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
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                    Export PDF
                  </>
                )}
              </button>
            )}
          </div>

          {blobUrl ? (
            <a
              href={blobUrl}
              download={fileName}
              onClick={handleDownload}
              className={`prs-btn prs-btn-lg prs-download-primary ${downloaded ? 'prs-btn-soft' : 'prs-btn-primary'}`}
            >
              {downloaded ? (
                <>
                  <svg width="15" height="15" viewBox="0 0 13 13" fill="none">
                    <path d="M2.5 6.5L5.5 9.5L10.5 3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  ดาวน์โหลดแล้ว
                </>
              ) : (
                <>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  ดาวน์โหลด PowerPoint
                </>
              )}
            </a>
          ) : (
            <button
              type="button"
              className="prs-btn prs-btn-lg prs-btn-soft prs-download-primary"
              disabled
            >
              <span className="prs-spinner" />
              กำลังเตรียม PowerPoint...
            </button>
          )}
        </div>

        <p className="prs-download-helper">
          แนะนำให้เปิดตรวจไฟล์ PowerPoint อีกครั้งก่อนนำไปใช้สอนหรือแชร์ให้ผู้เรียน
        </p>
        {actionError && <p className="prs-action-error" role="alert">{actionError}</p>}
      </section>

      {shareUrl && (
        <AppDialog
          open={showShareModal}
          onOpenChange={setShowShareModal}
          title="แชร์งานนำเสนอ"
          description="ทุกคนที่มีลิงก์นี้จะเปิดดูงานนำเสนอได้แบบอ่านอย่างเดียว"
        >
          <div className="prs-share-link-row">
            <input
              readOnly
              value={shareUrl}
              className="prs-input prs-share-link-input"
              aria-label="ลิงก์แชร์งานนำเสนอ"
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              onClick={handleCopy}
              className={`prs-btn prs-share-copy-btn ${copied ? 'prs-btn-soft' : 'prs-btn-primary'}`}
            >
              {copied ? 'คัดลอกแล้ว' : 'คัดลอกลิงก์'}
            </button>
          </div>

          <div className="prs-share-footer">
            <a href={shareUrl} target="_blank" rel="noopener noreferrer">
              เปิดตัวอย่างในแท็บใหม่
            </a>
          </div>
          {actionError && <p className="prs-action-error" role="alert">{actionError}</p>}
        </AppDialog>
      )}
    </>
  );
}
