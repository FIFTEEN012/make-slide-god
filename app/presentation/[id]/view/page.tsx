'use client';

import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { use } from 'react';
import { useSession } from 'next-auth/react';
import { Bookmark, ChevronLeft, ChevronRight, MessageSquare, PanelLeft, Play, QrCode, Trash2, UserRound } from 'lucide-react';
import { AppDialog } from '@/components/ui/dialog';
import { ThemeToggle } from '@/components/ThemeToggle';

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
  const [mobilePanel, setMobilePanel] = useState<'slides' | 'comments' | null>(null);
  const [actionError, setActionError] = useState('');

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
  const commentsVisible = !isPresenting;
  const commentEndpoint = token
    ? `/api/presentation/${presentationId}/comments?token=${encodeURIComponent(token)}`
    : `/api/presentation/${presentationId}/comments`;
  const quizEndpoint = token
    ? `/api/presentation/${presentationId}/quiz-response?token=${encodeURIComponent(token)}`
    : `/api/presentation/${presentationId}/quiz-response`;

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
      try {
        const url = `/api/presentation/${presentationId}${token ? `?token=${token}` : ''}`;
        const res = await fetch(url);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.error ?? 'ไม่พบงานนำเสนอ');
          return;
        }
        const { meta: m, slides: s, isOwner: o } = await res.json();
        setMeta(m);
        setSlides(s ?? []);
        setIsOwner(!!o);
      } catch {
        setError('เชื่อมต่อเพื่อเปิดงานนำเสนอไม่ได้');
      } finally {
        setIsLoading(false);
      }
    }
    void init();
  }, [presentationId, token]);

  // Load bookmarks once user is known and presentation is loaded
  useEffect(() => {
    if (!isLoggedIn || !isOwner || isLoading) return;
    fetch(`/api/presentation/${presentationId}/bookmarks`)
      .then((r) => (r.ok ? r.json() : { bookmarkedSlides: [] }))
      .then((data: { bookmarkedSlides: number[] }) => setBookmarkedSlides(new Set(data.bookmarkedSlides)))
      .catch(() => { /* non-fatal */ });
  }, [isLoggedIn, isOwner, isLoading, presentationId]);

  // Load comments when slide changes
  useEffect(() => {
    if (isLoading || !currentSlide) return;

    let cancelled = false;

    async function run() {
      const url = `/api/presentation/${presentationId}/comments?slideNumber=${currentSlide.slide_number}${token ? `&token=${token}` : ''}`;
      const res = await fetch(url);
      if (res.ok && !cancelled) {
        setComments(await res.json());
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [isLoading, currentSlide, presentationId, token]);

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
    setActionError('');
    try {
      const res = await fetch(commentEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slideNumber: currentSlide.slide_number, content: newComment.trim() }),
      });
      if (res.ok) {
        setNewComment('');
        void loadComments(currentSlide.slide_number);
      } else {
        setActionError('ส่งความคิดเห็นไม่สำเร็จ กรุณาลองอีกครั้ง');
      }
    } catch {
      setActionError('เชื่อมต่อเพื่อส่งความคิดเห็นไม่ได้');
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
    setActionError('');
    try {
      const res = await fetch(`/api/presentation/${presentationId}/share-token`, { method: 'POST' });
      if (!res.ok) {
        setActionError('สร้าง QR code ไม่สำเร็จ กรุณาลองอีกครั้ง');
        return;
      }
      const { shareUrl } = await res.json() as { shareUrl: string };
      const fullUrl = `${window.location.origin}${shareUrl}`;
      const QRCode = (await import('qrcode')).default;
      const dataUrl = await QRCode.toDataURL(fullUrl, { width: 256, margin: 2 });
      setQrDataUrl(dataUrl);
    } catch {
      setActionError('เชื่อมต่อเพื่อสร้าง QR code ไม่ได้');
    } finally {
      setQrLoading(false);
    }
  };

  const handleQuizAnswer = async (answer: 'A' | 'B' | 'C' | 'D') => {
    if (!currentSlide || quizAnswers[currentSlide.slide_number]) return;
    // Optimistic — but we need the API response to know correctness
    try {
      const res = await fetch(quizEndpoint, {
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
      } else {
        setActionError('บันทึกคำตอบไม่สำเร็จ กรุณาลองอีกครั้ง');
      }
    } catch {
      setActionError('เชื่อมต่อเพื่อบันทึกคำตอบไม่ได้');
    }
  };

  const handleToggleBookmark = async (slideNumber: number) => {
    if (!isLoggedIn || !isOwner) return;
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

  const currentQuizAnswer = currentSlide ? quizAnswers[currentSlide.slide_number] : undefined;
  const isQuizSlide = currentSlide?.slide_type === 'quiz';
  const quizOptions: ReadonlyArray<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

  const renderSlideRail = () => (
    <div className="prs-viewer-rail-content">
      {isLoggedIn && isOwner && (
        <button
          type="button"
          onClick={() => setBookmarkFilter((value) => !value)}
          className={`prs-viewer-filter ${bookmarkFilter ? 'is-active' : ''}`}
          aria-pressed={bookmarkFilter}
        >
          <Bookmark aria-hidden="true" />
          {bookmarkFilter ? 'เฉพาะบุ๊กมาร์ก' : 'ทุกสไลด์'}
        </button>
      )}

      <div className="prs-viewer-thumbnails">
        {displayedSlides.length === 0 ? (
          <div className="prs-viewer-panel-empty">ยังไม่มีสไลด์ที่บุ๊กมาร์ก</div>
        ) : displayedSlides.map((slide) => {
          const slideIndex = slides.findIndex((item) => item.id === slide.id);
          const isBookmarked = bookmarkedSlides.has(slide.slide_number);
          return (
            <div className="prs-viewer-thumbnail-row" key={slide.id}>
              <button
                type="button"
                className={`prs-viewer-thumbnail ${slideIndex === currentIndex ? 'is-current' : ''}`}
                onClick={() => {
                  setCurrentIndex(slideIndex);
                  setMobilePanel(null);
                }}
                aria-label={`เปิดสไลด์ ${slide.slide_number}: ${slide.title}`}
                aria-current={slideIndex === currentIndex ? 'true' : undefined}
              >
                {slide.image_base64 ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={`data:image/png;base64,${slide.image_base64}`} alt="" draggable={false} />
                ) : (
                  <span className="prs-viewer-thumbnail-placeholder">{slide.slide_number}</span>
                )}
                <span className="prs-viewer-thumbnail-number">{slide.slide_number}</span>
              </button>
              {isLoggedIn && isOwner && (
                <button
                  type="button"
                  className={`prs-viewer-bookmark ${isBookmarked ? 'is-active' : ''}`}
                  onClick={() => void handleToggleBookmark(slide.slide_number)}
                  aria-label={isBookmarked ? `เลิกบุ๊กมาร์กสไลด์ ${slide.slide_number}` : `บุ๊กมาร์กสไลด์ ${slide.slide_number}`}
                  aria-pressed={isBookmarked}
                >
                  <Bookmark aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderCommentsPanel = () => (
    <div className="prs-viewer-comments-content">
      <div className="prs-viewer-comments-heading">
        <span>สไลด์ {currentSlide?.slide_number ?? '-'}</span>
        <span>{comments.length} ความคิดเห็น</span>
      </div>

      <div className="prs-viewer-comments-list">
        {comments.length === 0 ? (
          <div className="prs-viewer-panel-empty">
            <MessageSquare aria-hidden="true" />
            <strong>ยังไม่มีความคิดเห็น</strong>
            <span>เริ่มบทสนทนาเกี่ยวกับสไลด์นี้ได้เลย</span>
          </div>
        ) : comments.map((comment) => (
          <article className="prs-viewer-comment" key={comment.id}>
            <div className="prs-viewer-comment-meta">
              {comment.user_avatar ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={comment.user_avatar} alt="" />
              ) : (
                <span className="prs-viewer-comment-avatar"><UserRound aria-hidden="true" /></span>
              )}
              <strong>{comment.user_name}</strong>
              <time dateTime={comment.created_at}>{relativeTime(comment.created_at)}</time>
            </div>
            <p>{comment.content}</p>
          </article>
        ))}
        <div ref={commentsEndRef} />
      </div>

      {isLoggedIn ? (
        <div className="prs-viewer-comment-composer">
          <textarea
            className="prs-textarea"
            rows={3}
            value={newComment}
            onChange={(event) => setNewComment(event.target.value)}
            placeholder="พิมพ์ความคิดเห็น..."
            aria-label="ความคิดเห็นใหม่"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void handleSubmitComment();
            }}
          />
          <button
            type="button"
            onClick={() => void handleSubmitComment()}
            disabled={isSubmitting || !newComment.trim()}
            className="prs-btn prs-btn-primary"
          >
            {isSubmitting ? <><span className="prs-spinner" /> กำลังส่ง</> : 'ส่งความคิดเห็น'}
          </button>
          <span>กด Ctrl+Enter เพื่อส่ง</span>
        </div>
      ) : (
        <div className="prs-viewer-login-note">
          <a href="/?login=required">เข้าสู่ระบบ</a> เพื่อแสดงความคิดเห็น
        </div>
      )}
    </div>
  );

  if (isLoading) {
    return (
      <main className="prs-viewer-state" aria-live="polite">
        <span className="prs-spinner" />
        <p>กำลังเปิดงานนำเสนอ...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="prs-viewer-state">
        <h1>{error}</h1>
        <p>ลิงก์อาจหมดอายุ หรือคุณอาจไม่มีสิทธิ์เข้าถึงงานนี้</p>
        <a href="/" className="prs-btn prs-btn-primary"><ChevronLeft aria-hidden="true" /> กลับหน้าหลัก</a>
      </main>
    );
  }

  return (
    <>
      <div className="prs-viewer">
        <header className="prs-viewer-header">
          <a href="/" className="prs-viewer-brand"><ChevronLeft aria-hidden="true" /> PRS Slide</a>
          <div className="prs-viewer-title-group">
            <strong>{meta?.title}</strong>
            <span>{currentIndex + 1} / {slides.length}</span>
          </div>

          <div className="prs-viewer-mobile-actions">
            <button type="button" className="prs-icon-btn prs-viewer-slides-trigger" onClick={() => setMobilePanel('slides')} aria-label="เปิดรายการสไลด์">
              <PanelLeft aria-hidden="true" />
            </button>
            <button type="button" className="prs-icon-btn" onClick={() => setMobilePanel('comments')} aria-label="เปิดความคิดเห็น">
              <MessageSquare aria-hidden="true" />
            </button>
          </div>

          <div className="prs-viewer-actions">
            <ThemeToggle />
            <button type="button" onClick={() => setIsPresenting(true)} className="prs-btn prs-btn-primary prs-btn-sm" aria-label="เริ่มโหมดนำเสนอ">
              <Play aria-hidden="true" /><span className="prs-viewer-action-label">นำเสนอ</span>
            </button>
          {isOwner && (
            <button type="button" onClick={() => void handleShowQR()} disabled={qrLoading} className="prs-icon-btn" aria-label="สร้าง QR code">
              {qrLoading ? <span className="prs-spinner" /> : <QrCode aria-hidden="true" />}
            </button>
          )}
          {isOwner && (
            <button type="button" onClick={() => void handleDelete()} disabled={isDeleting} className="prs-icon-btn prs-viewer-delete" aria-label="ลบงานนำเสนอ">
              {isDeleting ? <span className="prs-spinner" /> : <Trash2 aria-hidden="true" />}
            </button>
          )}
          </div>
        </header>

        {actionError && <div className="prs-viewer-error" role="alert">{actionError}</div>}

        <div className="prs-viewer-body">
          <aside className="prs-viewer-rail" aria-label="รายการสไลด์">{renderSlideRail()}</aside>

          <main className="prs-viewer-canvas">
            <div className={`prs-viewer-slide-frame ${isQuizSlide ? 'is-quiz' : ''}`}>
            {currentSlide?.image_base64 ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={`data:image/png;base64,${currentSlide.image_base64}`}
                alt={currentSlide.title}
                className="prs-viewer-slide-image"
                draggable={false}
              />
            ) : (
              <div className="prs-viewer-slide-placeholder">
                {currentSlide?.title ?? 'ไม่มีภาพ'}
              </div>
            )}
            </div>

            {isQuizSlide && !isPresenting && (
              <section className="prs-viewer-quiz" aria-label="คำตอบแบบทดสอบ">
                <div className="prs-viewer-quiz-options">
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
                        className="prs-viewer-quiz-option"
                        style={{ borderColor: border, background: bg, color: answered && !isCorrectAnswer && !isMyAnswer ? 'var(--sub)' : color.color }}
                      >
                        <span>{opt}</span>
                        {answered && isCorrectAnswer && <span className="prs-quiz-correct">ถูก</span>}
                        {answered && isMyAnswer && !isCorrectAnswer && <span className="prs-quiz-wrong">ผิด</span>}
                      </button>
                    );
                  })}
                </div>
                {currentQuizAnswer && (
                  <div className={currentQuizAnswer.isCorrect ? 'prs-quiz-result is-correct' : 'prs-quiz-result is-wrong'} role="status">
                    {currentQuizAnswer.isCorrect
                      ? 'ถูกต้อง'
                      : `คำตอบที่ถูกคือ ${currentQuizAnswer.correctAnswer ?? '?'}`}
                  </div>
                )}
              </section>
            )}

            <nav className="prs-viewer-navigation" aria-label="เปลี่ยนสไลด์">
              <button
                type="button"
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={currentIndex === 0}
                className="prs-btn prs-btn-ghost"
              >
                <ChevronLeft aria-hidden="true" /> ก่อนหน้า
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
                ถัดไป <ChevronRight aria-hidden="true" />
              </button>
            </nav>
          </main>

          <aside className="prs-viewer-comments" aria-label="ความคิดเห็น">{renderCommentsPanel()}</aside>
        </div>
      </div>

      <AppDialog
        open={mobilePanel === 'slides'}
        onOpenChange={(open) => setMobilePanel(open ? 'slides' : null)}
        title="รายการสไลด์"
        className="prs-viewer-sheet"
        viewportClassName="prs-viewer-sheet-viewport"
      >
        {renderSlideRail()}
      </AppDialog>

      <AppDialog
        open={mobilePanel === 'comments'}
        onOpenChange={(open) => setMobilePanel(open ? 'comments' : null)}
        title="ความคิดเห็น"
        className="prs-viewer-sheet"
        viewportClassName="prs-viewer-sheet-viewport"
      >
        {renderCommentsPanel()}
      </AppDialog>

      <AppDialog
        open={!!qrDataUrl}
        onOpenChange={(open) => { if (!open) setQrDataUrl(null); }}
        title="สแกน QR เพื่อเปิด"
        description="ทุกคนที่สแกน QR นี้จะเปิดดูงานนำเสนอได้"
        className="prs-qr-dialog"
      >
        {qrDataUrl && (
          <div className="prs-qr-content">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrDataUrl} alt="QR code สำหรับเปิดงานนำเสนอ" />
          </div>
        )}
      </AppDialog>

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
