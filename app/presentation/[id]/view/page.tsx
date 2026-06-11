'use client';

import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { use } from 'react';
import { useSession } from 'next-auth/react';

interface Slide {
  id: string;
  slide_number: number;
  slide_type: string;
  title: string;
  bullet_points: string[];
  image_base64: string | null;
  speaker_notes: string | null;
}

interface Comment {
  id: string;
  slide_number: number;
  user_name: string;
  user_avatar: string | null;
  content: string;
  created_at: string;
}

interface PresentationMeta {
  id: string;
  title: string;
  slide_count: number;
  visual_style: string;
  share_token: string | null;
}

interface QuizAnswerResult {
  answer: string;       // user's chosen answer A/B/C/D
  isCorrect: boolean;
  correctAnswer: string | null;
}

const QUIZ_COLORS = {
  A: { bg: '#E6EBFD', color: 'var(--primary)' },
  B: { bg: '#D4F5EB', color: 'var(--mint, #1B9E75)' },
  C: { bg: '#FEF3CD', color: 'var(--amber, #D98A1F)' },
  D: { bg: '#FFE8E3', color: 'var(--coral)' },
} as const;

function relativeTime(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'เมื่อสักครู่';
  if (m < 60) return `${m} นาที`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ชม.`;
  return `${Math.floor(h / 24)} วัน`;
}

export default function PresentationViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { id: presentationId } = use(params);
  const { token } = use(searchParams);
  const { data: session } = useSession();

  const [meta, setMeta] = useState<PresentationMeta | null>(null);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isOwner, setIsOwner] = useState(false);

  // Polling + visibility
  const [commentsVisible, setCommentsVisible] = useState(true);

  // Fullscreen presenter
  const [isPresenting, setIsPresenting] = useState(false);

  // QR code
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);

  // Delete
  const [isDeleting, setIsDeleting] = useState(false);

  // Quiz state per slide_number
  const [quizAnswers, setQuizAnswers] = useState<Record<number, QuizAnswerResult>>({});

  // Bookmark
  const [bookmarkedSlides, setBookmarkedSlides] = useState<Set<number>>(new Set());
  const [bookmarkFilter, setBookmarkFilter] = useState(false);

  const commentsEndRef = useRef<HTMLDivElement | null>(null);

  const isLoggedIn = !!session?.user;

  const displayedSlides = useMemo(
    () => (bookmarkFilter ? slides.filter((s) => bookmarkedSlides.has(s.slide_number)) : slides),
    [slides, bookmarkFilter, bookmarkedSlides],
  );
  const currentSlide = slides[currentIndex] ?? null;

  const loadComments = useCallback(async (slideNum?: number) => {
    const num = slideNum ?? (currentSlide?.slide_number ?? 1);
    const url = `/api/presentation/${presentationId}/comments?slideNumber=${num}${token ? `&token=${token}` : ''}`;
    const res = await fetch(url);
    if (res.ok) setComments(await res.json());
  }, [presentationId, token, currentSlide?.slide_number]);

  // Load presentation meta + slides
  useEffect(() => {
    async function init() {
      setIsLoading(true);
      const url = `/api/presentation/${presentationId}${token ? `?token=${token}` : ''}`;
      const res = await fetch(url);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? 'ไม่พบ Presentation');
        setIsLoading(false);
        return;
      }
      const { meta: m, slides: s, isOwner: o } = await res.json();
      setMeta(m);
      setSlides(s ?? []);
      setIsOwner(!!o);
      setIsLoading(false);
    }
    init();
  }, [presentationId, token]);

  // Load bookmarks once user is known and presentation is loaded
  useEffect(() => {
    if (!isLoggedIn || isLoading) return;
    fetch(`/api/presentation/${presentationId}/bookmarks`)
      .then((r) => (r.ok ? r.json() : { bookmarkedSlides: [] }))
      .then((data: { bookmarkedSlides: number[] }) => setBookmarkedSlides(new Set(data.bookmarkedSlides)))
      .catch(() => { /* non-fatal */ });
  }, [isLoggedIn, isLoading, presentationId]);

  // Load comments when slide changes
  useEffect(() => {
    if (!isLoading && currentSlide) loadComments(currentSlide.slide_number);
  }, [currentIndex, isLoading, currentSlide, loadComments]);

  // Poll for new comments every 8s — gated by commentsVisible
  useEffect(() => {
    if (isLoading || !currentSlide || !commentsVisible) return;
    const id = setInterval(() => loadComments(currentSlide.slide_number), 8000);
    return () => clearInterval(id);
  }, [isLoading, currentSlide, loadComments, commentsVisible]);

  // Scroll to bottom of comments
  useEffect(() => {
    commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [comments]);

  // Sync presenter mode with comments visibility — no polling during presentation
  useEffect(() => {
    setCommentsVisible(!isPresenting);
  }, [isPresenting]);

  // Keyboard navigation + presenter toggles
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('textarea, input')) return;
      if (e.key === 'ArrowLeft') setCurrentIndex((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setCurrentIndex((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === 'Escape') setIsPresenting(false);
      if (e.key === 'f' || e.key === 'F' || e.key === 'p' || e.key === 'P') {
        setIsPresenting((v) => !v);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [slides.length]);

  const handleSubmitComment = async () => {
    if (!newComment.trim() || isSubmitting || !currentSlide) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/presentation/${presentationId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slideNumber: currentSlide.slide_number, content: newComment.trim() }),
      });
      if (res.ok) {
        setNewComment('');
        loadComments(currentSlide.slide_number);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (isDeleting || !isOwner) return;
    if (!window.confirm('ลบ presentation นี้ถาวร? สไลด์ คอมเมนต์ ผลควิซ และ bookmarks ทั้งหมดจะหายไป')) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/presentation/${presentationId}`, { method: 'DELETE' });
      if (res.ok) {
        window.location.href = '/';
      } else {
        setIsDeleting(false);
        alert('ลบไม่สำเร็จ');
      }
    } catch {
      setIsDeleting(false);
    }
  };

  const handleShowQR = async () => {
    if (qrLoading) return;
    setQrLoading(true);
    try {
      const res = await fetch(`/api/presentation/${presentationId}/share-token`, { method: 'POST' });
      if (!res.ok) return;
      const { shareUrl } = await res.json() as { shareToken: string; shareUrl: string };
      const fullUrl = `${window.location.origin}${shareUrl}`;
      const QRCode = (await import('qrcode')).default;
      const dataUrl = await QRCode.toDataURL(fullUrl, { width: 256, margin: 2 });
      setQrDataUrl(dataUrl);
    } finally {
      setQrLoading(false);
    }
  };

  const handleQuizAnswer = async (answer: 'A' | 'B' | 'C' | 'D') => {
    if (!currentSlide || quizAnswers[currentSlide.slide_number]) return;
    // Optimistic — but we need the API response to know correctness
    try {
      const res = await fetch(`/api/presentation/${presentationId}/quiz-response`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slideNumber: currentSlide.slide_number, answer }),
      });
      if (res.ok) {
        const data = await res.json() as { isCorrect: boolean; correctAnswer: string | null };
        setQuizAnswers((prev) => ({
          ...prev,
          [currentSlide.slide_number]: { answer, isCorrect: data.isCorrect, correctAnswer: data.correctAnswer },
        }));
      }
    } catch { /* non-fatal */ }
  };

  const handleToggleBookmark = async (slideNumber: number) => {
    if (!isLoggedIn) return;
    // Optimistic
    const wasBookmarked = bookmarkedSlides.has(slideNumber);
    setBookmarkedSlides((prev) => {
      const next = new Set(prev);
      if (wasBookmarked) next.delete(slideNumber); else next.add(slideNumber);
      return next;
    });
    try {
      const res = await fetch(`/api/presentation/${presentationId}/bookmarks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slideNumber }),
      });
      if (!res.ok) {
        // revert
        setBookmarkedSlides((prev) => {
          const next = new Set(prev);
          if (wasBookmarked) next.add(slideNumber); else next.delete(slideNumber);
          return next;
        });
      }
    } catch {
      setBookmarkedSlides((prev) => {
        const next = new Set(prev);
        if (wasBookmarked) next.add(slideNumber); else next.delete(slideNumber);
        return next;
      });
    }
  };

  if (isLoading) {
    return (
      <div className="paper-bg prs-app" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ textAlign: 'center', color: 'var(--sub)' }}>
          <span className="prs-spinner" style={{ width: 24, height: 24 }} />
          <div style={{ marginTop: 12 }}>กำลังโหลด...</div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="paper-bg prs-app" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8, color: 'var(--coral)' }}>{error}</div>
          <a href="/" className="prs-btn prs-btn-ghost">← กลับหน้าหลัก</a>
        </div>
      </div>
    );
  }

  const currentQuizAnswer = currentSlide ? quizAnswers[currentSlide.slide_number] : undefined;
  const isQuizSlide = currentSlide?.slide_type === 'quiz';
  const quizOptions: ReadonlyArray<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: 'var(--paper)', overflow: 'hidden' }}>
        {/* Header */}
        <header style={{ height: 48, borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', padding: '0 16px', gap: 12, flexShrink: 0, background: 'var(--surface)' }}>
          <a href="/" style={{ fontSize: 13, color: 'var(--sub)', textDecoration: 'none' }}>← PRS Slide</a>
          <span style={{ color: 'var(--line)' }}>|</span>
          <span style={{ fontWeight: 600, fontSize: 14, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{meta?.title}</span>
          <span style={{ fontSize: 12, color: 'var(--sub)' }}>{currentIndex + 1} / {slides.length}</span>

          {/* Presenter button — everyone */}
          <button type="button" onClick={() => setIsPresenting(true)} className="prs-btn prs-btn-ghost prs-btn-sm" title="โหมดนำเสนอ (กด F)">
            ▶ นำเสนอ
          </button>

          {/* QR code — owner only */}
          {isOwner && (
            <button type="button" onClick={handleShowQR} disabled={qrLoading} className="prs-btn prs-btn-ghost prs-btn-sm" title="QR Code">
              {qrLoading ? <span className="prs-spinner" /> : '📱 QR'}
            </button>
          )}

          {/* Delete — owner only */}
          {isOwner && (
            <button type="button" onClick={handleDelete} disabled={isDeleting} className="prs-btn prs-btn-ghost prs-btn-sm" title="ลบ" style={{ color: 'var(--coral)' }}>
              {isDeleting ? <span className="prs-spinner" /> : '🗑 ลบ'}
            </button>
          )}
        </header>

        {/* Body: strip | slide | comments */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {/* Strip (slide thumbnails) */}
          <div style={{ width: 88, borderRight: '1px solid var(--line)', overflowY: 'auto', flexShrink: 0, background: 'var(--surface)', display: 'flex', flexDirection: 'column' }}>
            {/* Bookmark filter toggle */}
            {isLoggedIn && (
              <button
                type="button"
                onClick={() => setBookmarkFilter((v) => !v)}
                style={{
                  fontSize: 10, padding: '6px 4px', border: 'none', background: 'transparent', cursor: 'pointer',
                  color: bookmarkFilter ? 'var(--amber, #D98A1F)' : 'var(--sub)', borderBottom: '1px solid var(--line)',
                }}
                title="กรองเฉพาะ bookmark"
              >
                {bookmarkFilter ? '📌 บุ๊กมาร์ก' : '📌 ทั้งหมด'}
              </button>
            )}

            <div style={{ padding: '8px 6px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {displayedSlides.length === 0 ? (
                <div style={{ fontSize: 10, color: 'var(--sub)', textAlign: 'center', padding: 12 }}>
                  ยังไม่มี bookmark
                </div>
              ) : displayedSlides.map((slide) => {
                const i = slides.findIndex((s) => s.id === slide.id);
                const isBookmarked = bookmarkedSlides.has(slide.slide_number);
                return (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setCurrentIndex(i)}
                    style={{
                      display: 'block', width: '100%', aspectRatio: '16/9', borderRadius: 4, overflow: 'hidden', border: '2px solid',
                      borderColor: i === currentIndex ? 'var(--primary)' : 'transparent',
                      cursor: 'pointer', padding: 0, position: 'relative', background: 'var(--paper)',
                    }}
                  >
                    {slide.image_base64 ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={`data:image/png;base64,${slide.image_base64}`} alt={slide.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} draggable={false} />
                    ) : (
                      <div style={{ width: '100%', height: '100%', background: 'var(--surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, color: 'var(--sub)' }}>
                        {slide.slide_number}
                      </div>
                    )}
                    <span style={{ position: 'absolute', bottom: 2, left: 2, fontSize: 9, color: 'white', background: 'rgba(0,0,0,0.5)', borderRadius: 2, padding: '0 3px' }}>
                      {slide.slide_number}
                    </span>
                    {/* Bookmark icon overlay (logged in only) */}
                    {isLoggedIn && (
                      <span
                        onClick={(e) => { e.stopPropagation(); handleToggleBookmark(slide.slide_number); }}
                        style={{
                          position: 'absolute', top: 2, right: 2, fontSize: 11, cursor: 'pointer',
                          color: isBookmarked ? 'var(--amber, #D98A1F)' : 'rgba(255,255,255,0.5)',
                          textShadow: '0 0 2px rgba(0,0,0,0.6)', lineHeight: 1,
                        }}
                        title={isBookmarked ? 'ลบ bookmark' : 'เพิ่ม bookmark'}
                      >
                        📌
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main slide view */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, overflow: 'hidden', gap: 16 }}>
            {currentSlide?.image_base64 ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={`data:image/png;base64,${currentSlide.image_base64}`}
                alt={currentSlide.title}
                style={{ maxWidth: '100%', maxHeight: isQuizSlide ? 'calc(100vh - 320px)' : 'calc(100vh - 200px)', objectFit: 'contain', borderRadius: 8, boxShadow: '0 8px 32px rgba(0,0,0,0.12)' }}
                draggable={false}
              />
            ) : (
              <div style={{ width: '100%', aspectRatio: '16/9', maxHeight: 'calc(100vh - 200px)', background: 'var(--surface)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--sub)' }}>
                {currentSlide?.title ?? 'ไม่มีภาพ'}
              </div>
            )}

            {/* Quiz interactive answer buttons */}
            {isQuizSlide && !isPresenting && (
              <div style={{ width: '100%', maxWidth: 600 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {quizOptions.map((opt) => {
                    const color = QUIZ_COLORS[opt];
                    const isMyAnswer = currentQuizAnswer?.answer === opt;
                    const isCorrectAnswer = currentQuizAnswer?.correctAnswer === opt;
                    const answered = !!currentQuizAnswer;
                    let bg: string = color.bg;
                    let border: string = 'transparent';
                    if (answered) {
                      if (isCorrectAnswer) { bg = '#D4F5EB'; border = 'var(--mint, #1B9E75)'; }
                      else if (isMyAnswer) { bg = '#FFE0DC'; border = 'var(--coral)'; }
                      else { bg = 'var(--surface)'; }
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={answered}
                        onClick={() => handleQuizAnswer(opt)}
                        style={{
                          padding: '12px 16px', borderRadius: 8, border: `2px solid ${border}`,
                          background: bg, color: answered && !isCorrectAnswer && !isMyAnswer ? 'var(--sub)' : color.color,
                          fontWeight: 600, fontSize: 14, cursor: answered ? 'default' : 'pointer',
                          textAlign: 'left', display: 'flex', alignItems: 'center', gap: 8,
                        }}
                      >
                        <span style={{ fontSize: 16, fontWeight: 700 }}>{opt}</span>
                        {answered && isCorrectAnswer && <span style={{ marginLeft: 'auto', color: 'var(--mint, #1B9E75)' }}>✓</span>}
                        {answered && isMyAnswer && !isCorrectAnswer && <span style={{ marginLeft: 'auto', color: 'var(--coral)' }}>✗</span>}
                      </button>
                    );
                  })}
                </div>
                {currentQuizAnswer && (
                  <div style={{ marginTop: 10, textAlign: 'center', fontSize: 13, fontWeight: 600,
                    color: currentQuizAnswer.isCorrect ? 'var(--mint, #1B9E75)' : 'var(--coral)' }}>
                    {currentQuizAnswer.isCorrect
                      ? '✓ ถูกต้อง!'
                      : `✗ ผิด — เฉลย: ${currentQuizAnswer.correctAnswer ?? '?'}`}
                  </div>
                )}
              </div>
            )}

            {/* Nav buttons */}
            <div className="prs-row" style={{ gap: 12 }}>
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={currentIndex === 0}
                className="prs-btn prs-btn-ghost"
              >
                ← ก่อนหน้า
              </button>
              <span style={{ fontSize: 13, color: 'var(--sub)', alignSelf: 'center' }}>
                {currentIndex + 1} / {slides.length}
              </span>
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.min(slides.length - 1, i + 1))}
                disabled={currentIndex === slides.length - 1}
                className="prs-btn prs-btn-ghost"
              >
                ถัดไป →
              </button>
            </div>
          </div>

          {/* Comments panel */}
          <div style={{ width: 280, borderLeft: '1px solid var(--line)', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
            <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)', fontWeight: 600, fontSize: 13, background: 'var(--surface)' }}>
              💬 คอมเมนต์สไลด์ {currentSlide?.slide_number ?? '-'}
              <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--sub)', fontWeight: 400 }}>{comments.length} ความเห็น</span>
            </div>

            {/* Comments list */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '8px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {comments.length === 0 ? (
                <div style={{ color: 'var(--sub)', fontSize: 12, textAlign: 'center', marginTop: 20 }}>
                  ยังไม่มีความเห็น
                </div>
              ) : (
                comments.map((c) => (
                  <div key={c.id} style={{ fontSize: 13 }}>
                    <div className="prs-row" style={{ gap: 6, alignItems: 'center', marginBottom: 2 }}>
                      {c.user_avatar ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={c.user_avatar} alt={c.user_name} style={{ width: 18, height: 18, borderRadius: '50%', objectFit: 'cover' }} />
                      ) : (
                        <span style={{ width: 18, height: 18, borderRadius: '50%', background: 'var(--surface)', display: 'inline-block', textAlign: 'center', fontSize: 10, lineHeight: '18px' }}>👤</span>
                      )}
                      <span style={{ fontWeight: 600, fontSize: 12 }}>{c.user_name}</span>
                      <span style={{ color: 'var(--sub)', fontSize: 11, marginLeft: 'auto' }}>{relativeTime(c.created_at)}</span>
                    </div>
                    <div style={{ paddingLeft: 24, color: 'var(--ink)', lineHeight: 1.5 }}>{c.content}</div>
                  </div>
                ))
              )}
              <div ref={commentsEndRef} />
            </div>

            {/* Comment input */}
            {isLoggedIn ? (
              <div style={{ padding: 12, borderTop: '1px solid var(--line)', background: 'var(--surface)' }}>
                <textarea
                  className="prs-textarea"
                  rows={3}
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="พิมพ์ความเห็น..."
                  style={{ fontSize: 12, resize: 'none', marginBottom: 8 }}
                  onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSubmitComment(); }}
                />
                <button
                  type="button"
                  onClick={handleSubmitComment}
                  disabled={isSubmitting || !newComment.trim()}
                  className="prs-btn prs-btn-coral"
                  style={{ width: '100%' }}
                >
                  {isSubmitting ? <span className="prs-spinner" /> : 'ส่งความเห็น'}
                </button>
                <div style={{ fontSize: 10, color: 'var(--sub)', textAlign: 'center', marginTop: 4 }}>Ctrl+Enter เพื่อส่ง</div>
              </div>
            ) : (
              <div style={{ padding: 12, borderTop: '1px solid var(--line)', textAlign: 'center', fontSize: 12, color: 'var(--sub)' }}>
                <a href="/?login=required" style={{ color: 'var(--primary)' }}>เข้าสู่ระบบ</a> เพื่อแสดงความเห็น
              </div>
            )}
          </div>
        </div>
      </div>

      {/* QR modal */}
      {qrDataUrl && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setQrDataUrl(null); }}
          style={{
            position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
          }}
        >
          <div className="prs-card prs-pop-in" style={{ width: '100%', maxWidth: 380, padding: 24, textAlign: 'center' }}>
            <div className="prs-row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontWeight: 700, fontSize: 15 }}>📱 สแกน QR เพื่อเปิด</span>
              <button type="button" onClick={() => setQrDataUrl(null)} className="prs-btn prs-btn-ghost prs-btn-sm" style={{ padding: '2px 8px' }}>✕</button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrDataUrl} alt="QR Code" style={{ width: 256, height: 256, marginInline: 'auto', display: 'block' }} />
            <p style={{ fontSize: 12, color: 'var(--sub)', marginTop: 12 }}>
              ใครก็ตามที่สแกน QR นี้สามารถดู presentation ได้
            </p>
          </div>
        </div>
      )}

      {/* Fullscreen Presenter overlay */}
      {isPresenting && currentSlide && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 9999, background: '#000',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          }}
        >
          {currentSlide.image_base64 ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={`data:image/png;base64,${currentSlide.image_base64}`}
              alt={currentSlide.title}
              style={{ maxWidth: '95vw', maxHeight: '78vh', objectFit: 'contain' }}
              draggable={false}
            />
          ) : (
            <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 20 }}>{currentSlide.title}</div>
          )}

          {/* Bottom speaker notes overlay */}
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0, minHeight: 100, maxHeight: 160,
            background: 'rgba(0,0,0,0.85)', padding: '12px 24px', color: 'white',
            display: 'flex', alignItems: 'center', gap: 16, overflow: 'auto',
          }}>
            <button
              type="button"
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              disabled={currentIndex === 0}
              style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.3)', color: 'white', padding: '8px 12px', borderRadius: 4, cursor: currentIndex === 0 ? 'default' : 'pointer', flexShrink: 0 }}
            >
              ←
            </button>
            <div style={{ flex: 1, fontSize: 14, lineHeight: 1.5 }}>
              {currentSlide.speaker_notes
                ? currentSlide.speaker_notes.replace(/^เฉลย:\s*[A-D]\s*[—\-:]?\s*/i, '')
                : <span style={{ color: 'rgba(255,255,255,0.4)' }}>ไม่มี speaker notes</span>}
            </div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.6)', flexShrink: 0 }}>
              {currentIndex + 1} / {slides.length}
            </div>
            <button
              type="button"
              onClick={() => setCurrentIndex((i) => Math.min(slides.length - 1, i + 1))}
              disabled={currentIndex === slides.length - 1}
              style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.3)', color: 'white', padding: '8px 12px', borderRadius: 4, cursor: currentIndex === slides.length - 1 ? 'default' : 'pointer', flexShrink: 0 }}
            >
              →
            </button>
          </div>

          <div style={{ position: 'absolute', top: 12, right: 16, color: 'rgba(255,255,255,0.4)', fontSize: 12 }}>
            กด ESC เพื่อออก
          </div>
        </div>
      )}
    </>
  );
}
