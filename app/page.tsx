'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { PromptForm } from '@/components/PromptForm';
import { ProgressTracker } from '@/components/ProgressTracker';
import { SlidePreviewGrid } from '@/components/SlidePreview';
import { DownloadCard } from '@/components/DownloadCard';
import { PresentationHistory } from '@/components/PresentationHistory';
import { PlanReview } from '@/components/PlanReview';
import type { SSEEvent, SlidePreview, ProgressStep, ImageQuality, RetryLevel, SlideCount, PresentationPlan, PendingImageParams } from '@/types';
import { addRecord, listRecords, recordToBlob } from '@/lib/history';
import { IMAGE_QUALITIES } from '@/lib/models';
import { useSession, signIn, signOut } from 'next-auth/react';

type AppStatus = 'idle' | 'generating' | 'reviewing' | 'complete' | 'error';

const INITIAL_STEPS: ProgressStep[] = [
  { id: 'researching', label: 'Researching', thaiLabel: 'ค้นหาข้อมูล', status: 'pending' },
  { id: 'planning', label: 'Planning', thaiLabel: 'วางแผนสไลด์', status: 'pending' },
  { id: 'images', label: 'Generating Images', thaiLabel: 'สร้างภาพประกอบ', status: 'pending' },
  { id: 'building', label: 'Building PPTX', thaiLabel: 'สร้างไฟล์ PowerPoint', status: 'pending' },
  { id: 'complete', label: 'Complete', thaiLabel: 'เสร็จสมบูรณ์', status: 'pending' },
];

const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

function base64ToBlobUrl(b64: string): { url: string; size: string; blob: Blob } {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes.buffer], { type: PPTX_MIME });
  const url = URL.createObjectURL(blob);
  const size =
    bytes.length < 1024 * 1024
      ? `${(bytes.length / 1024).toFixed(1)} KB`
      : `${(bytes.length / (1024 * 1024)).toFixed(1)} MB`;
  return { url, size, blob };
}

function mapStepIdToSteps(stepId: string, detail: string): ProgressStep[] {
  const order = ['researching', 'planning', 'images', 'building', 'complete'];
  const currentIdx = order.indexOf(stepId);
  return INITIAL_STEPS.map((step) => {
    const stepIdx = order.indexOf(step.id);
    if (stepIdx < currentIdx) return { ...step, status: 'done' as const };
    if (stepIdx === currentIdx) return { ...step, status: 'active' as const, detail };
    return { ...step, status: 'pending' as const };
  });
}

// ─── TopBar ───────────────────────────────────────────────────────────────────
function TopBar({
  onReset,
  onMenuToggle,
  isLoggedIn,
  isDesktopClosed,
}: {
  onReset?: () => void;
  onMenuToggle?: () => void;
  isLoggedIn?: boolean;
  isDesktopClosed?: boolean;
}) {
  const { data: session } = useSession();
  const user = session?.user
    ? { name: session.user.name ?? session.user.email ?? '', avatar: session.user.image ?? '' }
    : null;

  const handleLogin = () => signIn('google', { callbackUrl: window.location.origin });
  const handleLogout = () => signOut({ callbackUrl: '/' });

  return (
    <header className="prs-topbar">
      <div
        className="prs-container"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '100%' }}
      >
        <div className="prs-row" style={{ gap: 12 }}>
          {isLoggedIn && onMenuToggle && (
            <button
              type="button"
              className="prs-hamburger desktop-hidden"
              onClick={onMenuToggle}
              aria-label="Toggle Sidebar"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
          )}

          {/* Logo */}
          <button
            type="button"
            className="prs-row"
            style={{ gap: 10, background: 'none', border: 'none', cursor: onReset ? 'pointer' : 'default', padding: 0 }}
            onClick={onReset}
          >
            <div className="prs-logo-mark">
              <svg width="18" height="18" viewBox="0 0 14 14" fill="none">
                <rect x="1" y="1" width="5" height="5" rx="1" fill="currentColor" opacity=".9" />
                <rect x="8" y="1" width="5" height="5" rx="1" fill="currentColor" opacity=".6" />
                <rect x="1" y="8" width="5" height="5" rx="1" fill="currentColor" opacity=".6" />
                <rect x="8" y="8" width="5" height="5" rx="1" fill="currentColor" opacity=".3" />
              </svg>
            </div>
            <span style={{ fontWeight: 700, fontSize: 18, letterSpacing: '-0.02em', color: 'var(--ink)' }}>
              PRS Slide
            </span>
          </button>
        </div>

        {/* Right Actions */}
        <nav className="prs-row" style={{ gap: 12 }}>
          {user ? (
            <>
              {user.avatar && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.avatar}
                  alt={user.name}
                  title={user.name}
                  style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                />
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="prs-btn prs-btn-ghost prs-btn-sm"
              >
                ออกจากระบบ
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleLogin}
                className="prs-btn prs-btn-soft prs-btn-sm"
                style={{ background: '#F3F4F6', color: '#111827', fontWeight: 600 }}
              >
                เข้าสู่ระบบ
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

// ─── Hero ─────────────────────────────────────────────────────────────────────
function Hero() {
  return (
    <section className="prs-hero prs-container" style={{ paddingBottom: 40 }}>
      <h1 className="prs-hero-headline">
        สร้างสไลด์ระดับมืออาชีพ ด้วย AI ภายในไม่กี่นาที
      </h1>
      <p className="prs-hero-sub" style={{ marginBottom: 0 }}>
        เปลี่ยนหัวข้อให้เป็นสไลด์พร้อมใช้งาน พร้อมภาพประกอบและดีไซน์ระดับพรีเมียม รองรับภาษาไทย 100% เหมาะสำหรับทุกทีมงาน
      </p>
    </section>
  );
}

// ─── Footer ───────────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer className="prs-footer" style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'center', lineHeight: 1.6, padding: '24px 16px', alignItems: 'center' }}>
      <span style={{ fontWeight: 600 }}>PRS Slide</span>
      <span style={{ fontSize: 13, color: 'var(--sub)', maxWidth: 650 }}>
        ระบบสร้างสไลด์ระดับมืออาชีพ ด้วย AI ภายในไม่กี่นาที เป็นผลงานของคุณครู ชินวัตร บุญโลก ตำแหน่งครูผู้ช่วย โรงเรียนประชารัฐพัฒนศึกษา สังกัด สำนักงานเขตพื้นที่การศึกษามัธยมศึกษากาฬสินธุ์
      </span>
    </footer>
  );
}

// ─── Error Card ───────────────────────────────────────────────────────────────
function ErrorCard({ message, onReset }: { message: string; onReset: () => void }) {
  return (
    <div
      className="prs-card prs-pop-in"
      style={{
        borderColor: 'color-mix(in srgb, var(--coral) 40%, transparent)',
        background: 'color-mix(in srgb, var(--coral) 6%, var(--surface))',
      }}
    >
      <div className="prs-row" style={{ gap: 12, alignItems: 'flex-start' }}>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--coral)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ flexShrink: 0, marginTop: 2 }}
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, color: 'var(--coral)', marginBottom: 4, fontSize: 14 }}>
            เกิดข้อผิดพลาด
          </div>
          <div style={{ fontSize: 13, color: 'var(--sub)', wordBreak: 'break-word', lineHeight: 1.6 }}>
            {message}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={onReset}
        className="prs-btn prs-btn-ghost"
        style={{ marginTop: 16, color: 'var(--coral)' }}
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="1 4 1 10 7 10" />
          <path d="M3.51 15a9 9 0 1 0 .49-4.51" />
        </svg>
        ลองใหม่อีกครั้ง
      </button>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function Home() {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDesktopClosed, setIsDesktopClosed] = useState(false);

  const [status, setStatus] = useState<AppStatus>('idle');
  const [steps, setSteps] = useState<ProgressStep[]>(INITIAL_STEPS);
  const [percent, setPercent] = useState(0);
  const [detail, setDetail] = useState('');
  const [slides, setSlides] = useState<SlidePreview[]>([]);
  const [pptxBlobUrl, setPptxBlobUrl] = useState('');
  const [pptxFileSize, setPptxFileSize] = useState('');
  const [fileName, setFileName] = useState('');
  const [presentationTitle, setPresentationTitle] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [regeneratingSlideNumbers, setRegeneratingSlideNumbers] = useState<number[]>([]);
  const [lastImageModel, setLastImageModel] = useState('gpt-image-2');
  const [visualStyle, setVisualStyle] = useState('');
  const [totalSlidesExpected, setTotalSlidesExpected] = useState(10);
  const [planDraft, setPlanDraft] = useState<PresentationPlan | null>(null);
  const [pendingImageParams, setPendingImageParams] = useState<PendingImageParams | null>(null);
  const [actualCostThb, setActualCostThb] = useState<string | null>(null);
  const [isRegeneratingAll, setIsRegeneratingAll] = useState(false);
  const [cloudPresentationId, setCloudPresentationId] = useState<string | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  // Keep a ref to current slides for use in async callbacks without stale closure
  const slidesRef = useRef<SlidePreview[]>([]);
  useEffect(() => { slidesRef.current = slides; }, [slides]);

  const replacePptxBlob = useCallback((nextBase64: string | null): Blob | null => {
    if (!nextBase64) {
      setPptxBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
      setPptxFileSize('');
      return null;
    }

    const { url, size, blob } = base64ToBlobUrl(nextBase64);
    setPptxBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    setPptxFileSize(size);
    return blob;
  }, []);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      setPptxBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
    };
  }, []);

  const syncPresentationChanges = useCallback(async (nextSlides: SlidePreview[]) => {
    if (!cloudPresentationId) return;
    try {
      await fetch(`/api/presentation/${cloudPresentationId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: presentationTitle,
          slides: nextSlides.map((s) => ({
            slideNumber: s.slideNumber,
            slideType: s.slideType,
            title: s.title,
            bulletPoints: s.bulletPoints,
            imageBase64: s.imageBase64,
            speakerNotes: s.speakerNotes,
          })),
        }),
      });
    } catch {
      // ignore sync errors
    }
  }, [cloudPresentationId, presentationTitle]);

  const handleSelectRecord = useCallback(async (id: string, isCloud: boolean) => {
    setErrorMessage('');
    if (!isCloud) {
      // Local record
      try {
        const records = await listRecords();
        const record = records.find((r) => r.id === id);
        if (!record) throw new Error('ไม่พบข้อมูลประวัติในอุปกรณ์เครื่องนี้');
        
        setPresentationTitle(record.title);
        setVisualStyle(record.visualStyle || '');
        setSlides(record.slides.map((s) => ({
          slideNumber: s.slideNumber,
          slideType: (s.slideType as any) || 'content',
          title: s.title,
          bulletPoints: s.bulletPoints,
          imagePrompt: s.title || '',
          imageBase64: s.imageBase64,
          speakerNotes: s.speakerNotes,
        })));
        setCloudPresentationId(null);
        
        // Convert ArrayBuffer to Blob URL
        const blob = new Blob([record.pptxBuffer], {
          type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        });
        const url = URL.createObjectURL(blob);
        setPptxBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        setPptxFileSize(
          blob.size < 1024 * 1024
            ? `${(blob.size / 1024).toFixed(1)} KB`
            : `${(blob.size / (1024 * 1024)).toFixed(1)} MB`
        );
        setFileName(`${record.title}.pptx`);
        setStatus('complete');
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการโหลดประวัติ');
        setStatus('error');
      }
    } else {
      // Cloud record
      setStatus('generating');
      setSteps([
        { id: 'loading', label: 'Loading Session', thaiLabel: 'กำลังโหลดข้อมูลเซสชัน...', status: 'active' }
      ]);
      setPercent(30);
      try {
        const res = await fetch(`/api/presentation/${id}`);
        if (!res.ok) throw new Error('ไม่สามารถเข้าถึงประวัติบน Cloud ได้');
        const data = await res.json();
        
        const meta = data.meta;
        const slidesData = data.slides;
        
        setPresentationTitle(meta.title);
        setVisualStyle(meta.visual_style || '');
        setCloudPresentationId(meta.id);
        
        const previewSlides = slidesData.map((s: any) => ({
          slideNumber: s.slide_number,
          slideType: s.slide_type || 'content',
          title: s.title || '',
          bulletPoints: Array.isArray(s.bullet_points) ? s.bullet_points : (typeof s.bullet_points === 'string' ? JSON.parse(s.bullet_points) : []),
          imagePrompt: s.image_prompt || s.title || '',
          imageBase64: s.image_base64 || '',
          speakerNotes: s.speaker_notes || undefined,
        }));
        
        setSlides(previewSlides);
        
        setPercent(70);
        const rebuildRes = await fetch('/api/rebuild-pptx', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            presentationTitle: meta.title,
            slides: previewSlides.map((s: any) => ({
              slideNumber: s.slideNumber,
              title: s.title,
              bulletPoints: s.bulletPoints,
              imageBase64: s.imageBase64,
              speakerNotes: s.speakerNotes,
            })),
          }),
        });
        
        const rebuildData = await rebuildRes.json();
        if (!rebuildRes.ok) throw new Error(rebuildData?.error || 'Rebuild failed');
        
        setPptxBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          const bin = atob(rebuildData.pptxBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const blob = new Blob([bytes.buffer], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
          const url = URL.createObjectURL(blob);
          setPptxFileSize(
            bytes.length < 1024 * 1024
              ? `${(bytes.length / 1024).toFixed(1)} KB`
              : `${(bytes.length / (1024 * 1024)).toFixed(1)} MB`
          );
          return url;
        });
        setFileName(rebuildData.fileName);
        setStatus('complete');
        setPercent(100);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการโหลดประวัติ Cloud');
        setStatus('error');
      }
    }
  }, [replacePptxBlob]);

  const handleGenerate = useCallback(async (
    prompt: string,
    languageModel: string,
    documentContext?: string,
  ) => {
    setStatus('generating');
    setSlides([]);
    replacePptxBlob(null);
    setFileName('');
    setPresentationTitle('');
    setErrorMessage('');
    setPercent(0);
    setDetail('');
    setSteps(INITIAL_STEPS);
    setPlanDraft(null);
    setPendingImageParams(null);
    setActualCostThb(null);
    setLastImageModel('gpt-image-2');
    setVisualStyle('');
    setTotalSlidesExpected(10);

    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt,
          languageModel,
          ...(documentContext ? { documentContext } : {}),
        }),
      });

      if (!response.body) throw new Error('No response stream');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;
          const jsonStr = trimmed.slice(6).trim();
          if (!jsonStr) continue;

          let event: SSEEvent;
          try {
            event = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          if (event.type === 'progress') {
            setPercent(event.percent);
            setDetail(event.detail);
            setSteps(mapStepIdToSteps(event.step, event.detail));
          } else if (event.type === 'plan_ready') {
            setPlanDraft(event.plan);
            setPendingImageParams({ imageModel: 'gpt-image-2' });
            setStatus('reviewing');
          } else if (event.type === 'error') {
            setErrorMessage(event.message);
            setStatus('error');
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเชื่อมต่อ';
      setErrorMessage(msg);
      setStatus('error');
    }
  }, [replacePptxBlob]);

  // ── Confirm plan → start image generation ─────────────────────────────────
  const handleConfirmPlan = useCallback(async (editedPlan: PresentationPlan) => {
    if (!pendingImageParams) return;

    setStatus('generating');
    setPlanDraft(null);
    setSlides([]);
    setTotalSlidesExpected(editedPlan.slides.length);
    setPercent(0);
    setDetail('');
    setSteps(INITIAL_STEPS);
    setErrorMessage('');

    const accumulatedSlides: SlidePreview[] = [];

    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;

    try {
      const response = await fetch('/api/generate-images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          plan: editedPlan,
          imageModel: pendingImageParams.imageModel,
        }),
      });

      if (!response.body) throw new Error('No response stream');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;
          const jsonStr = trimmed.slice(6).trim();
          if (!jsonStr) continue;

          let event: SSEEvent;
          try {
            event = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          if (event.type === 'progress') {
            setPercent(event.percent);
            setDetail(event.detail);
            setSteps(mapStepIdToSteps(event.step, event.detail));
          } else if (event.type === 'slide_ready') {
            const slideObj: SlidePreview = {
              slideNumber: event.slideNumber,
              slideType: event.slideType,
              title: event.title,
              bulletPoints: event.bulletPoints,
              imagePrompt: event.imagePrompt,
              imageBase64: event.imageBase64,
              speakerNotes: event.speakerNotes,
            };
            accumulatedSlides.push(slideObj);
            setSlides((prev) => {
              const next = [
                ...prev,
                slideObj,
              ];
              return next.sort((a, b) => a.slideNumber - b.slideNumber);
            });
          } else if (event.type === 'complete') {
            const pptxBlob = replacePptxBlob(event.pptxBase64);
            setFileName(event.fileName);
            setPresentationTitle(event.presentationTitle);
            setVisualStyle(event.visualStyle ?? '');
            setStatus('complete');
            setPercent(100);
            setSteps(INITIAL_STEPS.map((s) => ({ ...s, status: 'done' as const })));

            // Compute actual cost
            const qualityMeta = IMAGE_QUALITIES.find((q) => q.id === event.imageQualityId);
            if (qualityMeta && event.actualSlideCount) {
              const cost = qualityMeta.priceUsd * event.actualSlideCount * 35;
              setActualCostThb(cost < 1 ? '< 1' : `~${Math.ceil(cost)}`);
            }

            // Save to history (non-blocking — failures are silently swallowed)
            if (pptxBlob) {
              const sortedSlides = [...accumulatedSlides].sort((a, b) => a.slideNumber - b.slideNumber);
              addRecord({
                id: crypto.randomUUID(),
                createdAt: Date.now(),
                title: event.presentationTitle,
                slideCount: sortedSlides.length,
                visualStyle: event.visualStyle ?? '',
                pptxBlob,
                slides: sortedSlides.map((s) => ({
                  slideNumber: s.slideNumber,
                  slideType: s.slideType,
                  title: s.title,
                  bulletPoints: s.bulletPoints,
                  imageBase64: s.imageBase64,
                  speakerNotes: s.speakerNotes,
                })),
              }, (cloudId) => {
                setCloudPresentationId(cloudId);
                setHistoryVersion((v) => v + 1);
              }).then(() => {
                setHistoryVersion((v) => v + 1);
              }).catch(() => { /* history errors are non-fatal */ });
            }
          } else if (event.type === 'error') {
            setErrorMessage(event.message);
            setStatus('error');
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเชื่อมต่อ';
      setErrorMessage(msg);
      setStatus('error');
    }
  }, [pendingImageParams, replacePptxBlob]);

  const handleReset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus('idle');
    setSlides([]);
    replacePptxBlob(null);
    setFileName('');
    setPresentationTitle('');
    setErrorMessage('');
    setPercent(0);
    setDetail('');
    setSteps(INITIAL_STEPS);
    setRegeneratingSlideNumbers([]);
    setVisualStyle('');
    setPlanDraft(null);
    setPendingImageParams(null);
    setActualCostThb(null);
    setIsRegeneratingAll(false);
    setCloudPresentationId(null);
  }, [replacePptxBlob]);

  const handleSaveSlide = useCallback(
    async (updatedSlide: SlidePreview) => {
      const nextSlides = slides.map((s) =>
        s.slideNumber === updatedSlide.slideNumber ? updatedSlide : s,
      );
      setSlides(nextSlides);
      setErrorMessage('');

      try {
        const response = await fetch('/api/rebuild-pptx', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            presentationTitle,
            slides: nextSlides.map((s) => ({
              slideNumber: s.slideNumber,
              title: s.title,
              bulletPoints: s.bulletPoints,
              imageBase64: s.imageBase64,
              speakerNotes: s.speakerNotes,
            })),
          }),
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data?.error || 'Rebuild failed');

        replacePptxBlob(data.pptxBase64 as string);
        setFileName(data.fileName as string);
        syncPresentationChanges(nextSlides);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึก';
        setErrorMessage(msg);
      }
    },
    [slides, presentationTitle, replacePptxBlob, syncPresentationChanges],
  );

  const handleRepromptSlide = useCallback(
    async (slide: SlidePreview, newImagePrompt: string): Promise<string> => {
      if (!presentationTitle || slides.length === 0) throw new Error('No presentation loaded');

      const response = await fetch('/api/regenerate-slide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slideNumber: slide.slideNumber,
          imagePrompt: newImagePrompt,
          imageModel: lastImageModel,
          visualStyle,
          presentationTitle,
          slides: slides.map((s) => ({
            slideNumber: s.slideNumber,
            slideType: s.slideType,
            title: s.title,
            bulletPoints: s.bulletPoints,
            imageBase64: s.imageBase64,
            speakerNotes: s.speakerNotes,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Regenerate failed');

      const newImageBase64 = data.imageBase64 as string;

      setSlides((prev) => {
        const next = prev.map((s) =>
          s.slideNumber === slide.slideNumber
            ? { ...s, imageBase64: newImageBase64, imagePrompt: newImagePrompt }
            : s,
        );
        syncPresentationChanges(next);
        return next;
      });
      replacePptxBlob(data.pptxBase64 as string);
      setFileName(data.fileName as string);

      return newImageBase64;
    },
    [lastImageModel, visualStyle, presentationTitle, slides, replacePptxBlob, syncPresentationChanges],
  );

  const handleRegenerateSlide = useCallback(
    async (slide: SlidePreview) => {
      if (!presentationTitle || slides.length === 0) return;

      setRegeneratingSlideNumbers((prev) => [...prev, slide.slideNumber]);
      setErrorMessage('');

      try {
        const response = await fetch('/api/regenerate-slide', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slideNumber: slide.slideNumber,
            imagePrompt: slide.imagePrompt,
            imageModel: lastImageModel,
            visualStyle,
            presentationTitle,
            slides: slides.map((s) => ({
              slideNumber: s.slideNumber,
              slideType: s.slideType,
              title: s.title,
              bulletPoints: s.bulletPoints,
              imageBase64: s.imageBase64,
              speakerNotes: s.speakerNotes,
            })),
          }),
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data?.error || 'Regenerate failed');

        setSlides((prev) => {
          const next = prev.map((s) =>
            s.slideNumber === data.slideNumber ? { ...s, imageBase64: data.imageBase64 as string } : s,
          );
          syncPresentationChanges(next);
          return next;
        });
        replacePptxBlob(data.pptxBase64 as string);
        setFileName(data.fileName as string);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการ regenerate สไลด์';
        setErrorMessage(msg);
        setStatus('error');
      } finally {
        setRegeneratingSlideNumbers((prev) => prev.filter((n) => n !== slide.slideNumber));
      }
    },
    [lastImageModel, visualStyle, presentationTitle, slides, replacePptxBlob, syncPresentationChanges],
  );

  const handleRegenerateAll = useCallback(async () => {
    if (slides.length === 0 || isRegeneratingAll) return;
    setIsRegeneratingAll(true);
    setErrorMessage('');

    try {
      const response = await fetch('/api/regenerate-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slides: slides.map((s) => ({
            slideNumber: s.slideNumber,
            imagePrompt: s.imagePrompt,
            speakerNotes: s.speakerNotes,
          })),
          imageModel: lastImageModel,
          visualStyle,
          presentationTitle,
        }),
      });

      if (!response.body) throw new Error('No response stream');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data: ')) continue;
          const jsonStr = trimmed.slice(6).trim();
          if (!jsonStr) continue;

          let event: SSEEvent;
          try {
            event = JSON.parse(jsonStr);
          } catch {
            continue;
          }

          if (event.type === 'slide_ready') {
            // Only update imageBase64 — keep existing slideType, title, bulletPoints
            setSlides((prev) =>
              prev.map((s) =>
                s.slideNumber === event.slideNumber
                  ? { ...s, imageBase64: event.imageBase64, imagePrompt: event.imagePrompt }
                  : s,
              ),
            );
          } else if (event.type === 'complete') {
            replacePptxBlob(event.pptxBase64);
            setFileName(event.fileName);
          } else if (event.type === 'error') {
            setErrorMessage(event.message);
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการ regenerate';
      setErrorMessage(msg);
    } finally {
      setIsRegeneratingAll(false);
    }
  }, [slides, isRegeneratingAll, lastImageModel, visualStyle, presentationTitle, replacePptxBlob]);

  const handleReorder = useCallback(
    async (newSlides: SlidePreview[]) => {
      setSlides(newSlides);
      setErrorMessage('');

      try {
        const response = await fetch('/api/rebuild-pptx', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            presentationTitle,
            slides: newSlides.map((s) => ({
              slideNumber: s.slideNumber,
              title: s.title,
              bulletPoints: s.bulletPoints,
              imageBase64: s.imageBase64,
              speakerNotes: s.speakerNotes,
            })),
          }),
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data?.error || 'Rebuild failed');

        replacePptxBlob(data.pptxBase64 as string);
        setFileName(data.fileName as string);
        syncPresentationChanges(newSlides);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเรียงลำดับ';
        setErrorMessage(msg);
      }
    },
    [presentationTitle, replacePptxBlob, syncPresentationChanges],
  );

  return (
    <div className="paper-bg prs-app" style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <TopBar
        onReset={status !== 'idle' ? handleReset : undefined}
        onMenuToggle={isLoggedIn ? () => {
          if (typeof window !== 'undefined' && window.innerWidth <= 768) {
            setIsSidebarOpen((v) => !v);
          } else {
            setIsDesktopClosed((v) => !v);
          }
        } : undefined}
        isLoggedIn={isLoggedIn}
        isDesktopClosed={isDesktopClosed}
      />

      <div className="prs-app-layout">
        <PresentationHistory
          activeId={cloudPresentationId}
          onSelect={handleSelectRecord}
          onNewSession={handleReset}
          isOpen={isSidebarOpen}
          isDesktopClosed={isDesktopClosed}
          onDesktopToggle={() => setIsDesktopClosed(v => !v)}
          onClose={() => setIsSidebarOpen(false)}
          historyVersion={historyVersion}
        />

        <main className="prs-container prs-main-stack" style={{ flex: 1, minWidth: 0, paddingBottom: 48 }}>
          {/* Hero — shown only on idle */}
          {status === 'idle' && <Hero />}

          {/* Prompt form */}
          <div 
            className={`prs-card prs-prompt-card${status === 'generating' || status === 'reviewing' ? ' is-collapsed' : ''}`}
            style={{ position: 'relative' }}
          >
            <PromptForm onSubmit={handleGenerate} isLoading={status === 'generating' || status === 'reviewing'} />
            {!isLoggedIn && (
              <div
                onClick={() => setIsLoginModalOpen(true)}
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 5,
                  cursor: 'pointer',
                  borderRadius: 'inherit'
                }}
                title="เข้าสู่ระบบเพื่อใช้งาน"
              />
            )}
          </div>

          {/* Plan review */}
          {status === 'reviewing' && planDraft && (
            <PlanReview
              plan={planDraft}
              onConfirm={handleConfirmPlan}
              onCancel={handleReset}
            />
          )}

          {/* Progress */}
          {status === 'generating' && (
            <ProgressTracker
              steps={steps}
              percent={percent}
              detail={detail}
              slideStreamCount={slides.length}
              totalSlides={totalSlidesExpected}
              onCancel={handleReset}
            />
          )}

          {/* Download card */}
          {status === 'complete' && pptxBlobUrl && (
            <DownloadCard
              blobUrl={pptxBlobUrl}
              fileName={fileName}
              fileSize={pptxFileSize}
              slideCount={slides.length}
              slides={slides}
              presentationTitle={presentationTitle}
              onReset={handleReset}
              actualCostThb={actualCostThb ?? undefined}
              cloudPresentationId={cloudPresentationId ?? undefined}
            />
          )}

          {/* Slide grid */}
          {slides.length > 0 && (
            <SlidePreviewGrid
              slides={slides}
              isGenerating={status === 'generating'}
              onRegenerateSlide={handleRegenerateSlide}
              regeneratingSlideNumbers={regeneratingSlideNumbers}
              onSaveSlide={handleSaveSlide}
              onRepromptSlide={handleRepromptSlide}
              onReorder={handleReorder}
              presentationTitle={presentationTitle}
              visualStyle={visualStyle}
              onRegenerateAll={status === 'complete' ? handleRegenerateAll : undefined}
              isRegeneratingAll={isRegeneratingAll}
            />
          )}

          {/* Error */}
          {status === 'error' && (
            <ErrorCard message={errorMessage} onReset={handleReset} />
          )}

          <Footer />
        </main>
      </div>

      {isLoginModalOpen && (
        <div className="prs-modal-overlay" onClick={() => setIsLoginModalOpen(false)}>
          <div className="prs-modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="prs-modal-close"
              onClick={() => setIsLoginModalOpen(false)}
              aria-label="ปิด"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
            <div className="prs-modal-icon">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <polyline points="10 17 15 12 10 7" />
                <line x1="15" y1="12" x2="3" y2="12" />
              </svg>
            </div>
            <h3 className="prs-modal-title">เข้าสู่ระบบเพื่อใช้งาน</h3>
            <p className="prs-modal-desc">
              กรุณาเข้าสู่ระบบด้วยบัญชี Google เพื่อใช้งานระบบสร้างสไลด์ระดับมืออาชีพและเข้าถึงฟีเจอร์ทั้งหมด
            </p>
            <button
              type="button"
              className="prs-google-btn"
              onClick={() => signIn('google', { callbackUrl: window.location.origin })}
            >
              <svg width="18" height="18" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v3.92h6.69a5.74 5.74 0 0 1-2.48 3.77v3.08h3.99c2.34-2.15 3.68-5.32 3.68-8.7z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.99-3.08c-1.11.75-2.53 1.19-3.94 1.19-3.07 0-5.67-2.08-6.6-4.88H1.31v3.19A12.014 12.014 0 0 0 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.4 14.32a7.22 7.22 0 0 1 0-4.64V6.49H1.31a12.014 12.014 0 0 0 0 11.02l4.09-3.19z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.43-3.43A11.96 11.96 0 0 0 12 0 12.014 12.014 0 0 0 1.31 6.49l4.09 3.19c.93-2.8 3.53-4.93 6.6-4.93z"
                />
              </svg>
              เข้าสู่ระบบด้วย Google
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
