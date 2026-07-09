'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import {
  Bell,
  LogOut,
  Menu,
  Plus,
  Settings,
} from 'lucide-react';
import { PromptForm } from '@/components/PromptForm';
import { ProgressTracker } from '@/components/ProgressTracker';
import { SlidePreviewGrid } from '@/components/SlidePreview';
import { DownloadCard } from '@/components/DownloadCard';
import { PresentationHistory } from '@/components/PresentationHistory';
import { PlanReview } from '@/components/PlanReview';
import type {

  ContextualInsertResponse,
  SSEEvent,
  SlidePreview,
  ProgressStep,
  PresentationPlan,
  PendingImageParams,
  SlideType,
} from '@/types';
import { addRecord, listRecords } from '@/lib/history';
import { DEFAULT_IMAGE_MODEL_ID, DEFAULT_LANGUAGE_MODEL_ID, IMAGE_QUALITIES } from '@/lib/models';
import { insertSlideCandidate, renumberSlides } from '@/lib/slide-mutations';
import {
  persistDeckSnapshot,
  type ActivePresentationRecord,
  type DeckPersistenceSnapshot,
} from '@/lib/deck-persistence';
import { useSession, signIn, signOut } from 'next-auth/react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { AppDialog } from '@/components/ui/dialog';

type AppStatus = 'idle' | 'generating' | 'reviewing' | 'complete' | 'error';

type ContextualInsertPhase = 'idle' | 'composing' | 'generating' | 'preview' | 'committing';

interface ContextualInsertState {
  phase: ContextualInsertPhase;
  insertAfterSlideNumber: number | null;
  prompt: string;
  candidate: SlidePreview | null;
  error: string;
}

const EMPTY_INSERT_STATE: ContextualInsertState = {
  phase: 'idle',
  insertAfterSlideNumber: null,
  prompt: '',
  candidate: null,
  error: '',
};

const INITIAL_STEPS: ProgressStep[] = [
  { id: 'researching', label: 'Researching', thaiLabel: 'ค้นหาข้อมูล', status: 'pending' },
  { id: 'planning', label: 'Planning', thaiLabel: 'วางแผนสไลด์', status: 'pending' },
  { id: 'images', label: 'Generating Images', thaiLabel: 'สร้างภาพประกอบ', status: 'pending' },
  { id: 'building', label: 'Building PPTX', thaiLabel: 'สร้างไฟล์ PowerPoint', status: 'pending' },
  { id: 'complete', label: 'Complete', thaiLabel: 'เสร็จสมบูรณ์', status: 'pending' },
];

const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const LOGIN_RESTORE_KEY = 'prs-login-review-restore';



interface LoginReviewRestoreSnapshot {
  promptValue: string;
  planDraft: PresentationPlan;
  pendingImageParams: PendingImageParams;
  totalSlidesExpected: number;
}

interface SlideSettingsState {
  slideCount: number;
  educationLevel: string;
  slideType: string;
  designTone: string;
  aiImages: boolean;
  speakerNotes: boolean;
}

const DEFAULT_SLIDE_SETTINGS: SlideSettingsState = {
  slideCount: 10,
  educationLevel: 'ไม่ระบุ',
  slideType: 'บทเรียน',
  designTone: 'สดใส',
  aiImages: true,
  speakerNotes: true,
};

const SLIDE_COUNT_OPTIONS = [5, 8, 10, 15];
const EDUCATION_LEVEL_OPTIONS = ['ประถมศึกษา', 'ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6', 'บุคลากร/ครู', 'ไม่ระบุ'];
const SLIDE_TYPE_OPTIONS = [
  { value: 'บทเรียน', icon: 'school', label: 'บทเรียน (Lesson)' },
  { value: 'กิจกรรมในห้องเรียน', icon: 'group_work', label: 'กิจกรรมในห้องเรียน' },
  { value: 'สรุปบทเรียน', icon: 'summarize', label: 'สรุปบทเรียน' },
  { value: 'ทบทวนก่อนสอบ', icon: 'quiz', label: 'ทบทวนก่อนสอบ' },
  { value: 'โครงงาน', icon: 'architecture', label: 'โครงงาน (Project)' },
  { value: 'นำเสนอโครงการ', icon: 'present_to_all', label: 'นำเสนอโครงการ' },
];
const DESIGN_TONE_OPTIONS = [
  { value: 'เรียบง่าย', className: 'simple' },
  { value: 'สดใส', className: 'bright' },
  { value: 'วิชาการ', className: 'academic' },
  { value: 'น่ารัก', className: 'cute' },
  { value: 'มินิมอล', className: 'minimal' },
  { value: 'พรีเมียม', className: 'premium' },
];

function buildPromptWithSlideSettings(prompt: string, settings: SlideSettingsState): string {
  return [
    prompt,
    '',
    '<SLIDE_SETTINGS>',
    `จำนวนสไลด์ที่ต้องการ: ${settings.slideCount} สไลด์`,
    `ระดับชั้น/ผู้เรียน: ${settings.educationLevel}`,
    `ประเภทสไลด์: ${settings.slideType}`,
    `โทนดีไซน์: ${settings.designTone}`,
    `ภาพประกอบ AI: ${settings.aiImages ? 'ให้สร้างภาพประกอบที่เหมาะกับแต่ละสไลด์' : 'ลดการใช้ภาพประกอบและเน้น layout/text เป็นหลัก'}`,
    `บันทึกผู้บรรยาย: ${settings.speakerNotes ? 'เพิ่ม speaker notes ที่ใช้พูดประกอบได้จริง' : 'ไม่ต้องลงรายละเอียด speaker notes มากเกินไป'}`,
    '</SLIDE_SETTINGS>',
  ].join('\n');
}

function SlideSettingsDialog({
  open,
  onOpenChange,
  value,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: SlideSettingsState;
  onSave: (settings: SlideSettingsState) => void;
}) {
  const [draft, setDraft] = useState<SlideSettingsState>(value);

  const setDraftValue = <K extends keyof SlideSettingsState>(key: K, nextValue: SlideSettingsState[K]) => {
    setDraft((current) => ({ ...current, [key]: nextValue }));
  };

  const saveSettings = () => {
    onSave(draft);
    onOpenChange(false);
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title="ตั้งค่าก่อนสร้างสไลด์"
      description="เลือกจำนวนสไลด์ ระดับชั้น และรูปแบบงานนำเสนอ เพื่อให้ AI สร้างสไลด์ได้ตรงใจมากขึ้น"
      className="prs-settings-dialog"
      viewportClassName="prs-settings-viewport"
    >
      <div className="prs-settings-shell">
        <div className="prs-settings-badge">
          <span className="material-symbols-outlined" aria-hidden="true">magic_button</span>
          Slide Setup
        </div>

        <div className="prs-settings-content">
          <div className="prs-settings-form">
            <section className="prs-settings-section">
              <div className="prs-settings-section-heading">
                <h3>จำนวนสไลด์</h3>
                <p>แนะนำ 8-10 สไลด์สำหรับคาบเรียนทั่วไป</p>
              </div>
              <div className="prs-settings-chip-row" role="radiogroup" aria-label="จำนวนสไลด์">
                {SLIDE_COUNT_OPTIONS.map((count) => (
                  <button
                    key={count}
                    type="button"
                    className={`prs-settings-count-chip ${draft.slideCount === count ? 'is-active' : ''}`}
                    onClick={() => setDraftValue('slideCount', count)}
                    aria-pressed={draft.slideCount === count}
                  >
                    {count}
                  </button>
                ))}
                <label className="prs-settings-custom-count">
                  <span className="sr-only">ระบุจำนวนสไลด์เอง</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={draft.slideCount}
                    onChange={(event) => {
                      const next = Math.min(20, Math.max(1, Number(event.target.value) || 1));
                      setDraftValue('slideCount', next);
                    }}
                    aria-label="ระบุจำนวนสไลด์เอง"
                  />
                </label>
              </div>
            </section>

            <section className="prs-settings-section">
              <div className="prs-settings-section-heading">
                <h3>ระดับชั้น</h3>
                <p>ระบบจะปรับภาษาและระดับความยากให้เหมาะสม</p>
              </div>
              <div className="prs-settings-chip-row" role="radiogroup" aria-label="ระดับชั้น">
                {EDUCATION_LEVEL_OPTIONS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`prs-settings-pill ${draft.educationLevel === level ? 'is-active' : ''}`}
                    onClick={() => setDraftValue('educationLevel', level)}
                    aria-pressed={draft.educationLevel === level}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </section>

            <section className="prs-settings-section">
              <div className="prs-settings-section-heading">
                <h3>ประเภทสไลด์</h3>
              </div>
              <div className="prs-settings-type-grid" role="radiogroup" aria-label="ประเภทสไลด์">
                {SLIDE_TYPE_OPTIONS.map((type) => (
                  <button
                    key={type.value}
                    type="button"
                    className={`prs-settings-type-card ${draft.slideType === type.value ? 'is-active' : ''}`}
                    onClick={() => setDraftValue('slideType', type.value)}
                    aria-pressed={draft.slideType === type.value}
                  >
                    <span className="material-symbols-outlined" aria-hidden="true">{type.icon}</span>
                    <span>{type.label}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="prs-settings-section">
              <div className="prs-settings-section-heading">
                <h3>โทนดีไซน์</h3>
              </div>
              <div className="prs-settings-tone-row" role="radiogroup" aria-label="โทนดีไซน์">
                {DESIGN_TONE_OPTIONS.map((tone) => (
                  <button
                    key={tone.value}
                    type="button"
                    className={`prs-settings-tone-card ${tone.className} ${draft.designTone === tone.value ? 'is-active' : ''}`}
                    onClick={() => setDraftValue('designTone', tone.value)}
                    aria-pressed={draft.designTone === tone.value}
                  >
                    <span>{tone.value}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="prs-settings-section">
              <div className="prs-settings-section-heading">
                <h3>การตั้งค่าเพิ่มเติม</h3>
              </div>
              <div className="prs-settings-toggle-list">
                <label className="prs-settings-toggle-row">
                  <span className="prs-settings-toggle-copy">
                    <span className="material-symbols-outlined" aria-hidden="true">image</span>
                    <span>สร้างภาพประกอบด้วย AI</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.aiImages}
                    onChange={(event) => setDraftValue('aiImages', event.target.checked)}
                  />
                  <span className="prs-settings-switch" aria-hidden="true" />
                </label>
                <label className="prs-settings-toggle-row">
                  <span className="prs-settings-toggle-copy">
                    <span className="material-symbols-outlined" aria-hidden="true">notes</span>
                    <span>เพิ่มบันทึกผู้บรรยาย (Speaker Notes)</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.speakerNotes}
                    onChange={(event) => setDraftValue('speakerNotes', event.target.checked)}
                  />
                  <span className="prs-settings-switch" aria-hidden="true" />
                </label>
              </div>
            </section>
          </div>

          <aside className="prs-settings-summary" aria-label="สรุปการตั้งค่า">
            <h3>สรุปการตั้งค่า</h3>
            <ul>
              <li><span className="material-symbols-outlined" aria-hidden="true">style</span><span>จำนวน: {draft.slideCount} สไลด์</span></li>
              <li><span className="material-symbols-outlined" aria-hidden="true">school</span><span>ระดับ: {draft.educationLevel}</span></li>
              <li><span className="material-symbols-outlined" aria-hidden="true">category</span><span>ประเภท: {draft.slideType}</span></li>
              <li><span className="material-symbols-outlined" aria-hidden="true">palette</span><span>โทน: {draft.designTone}</span></li>
              <li><span className="material-symbols-outlined" aria-hidden="true">check_circle</span><span>{draft.aiImages ? 'เปิดใช้งาน AI Image' : 'ลดการใช้ AI Image'}</span></li>
            </ul>
            <div className="prs-settings-preview" aria-hidden="true">
              <img
                src="https://lh3.googleusercontent.com/aida-public/AB6AXuA-C8Qp0VHlUH8_VXtFhHtsNtMSRIl03CL3QTC2XyXunXzqR0eXC5xZrT0lK9ORVV6lP0rKUGVvd5l1v8ub8bN9gLcRjfVo_96YLQyBEY0sCKGeAh3I_OdXGD_pTXg2mMx58CBWNcLRai-Q95RiPa2JdFHc63oiY6ETBvY6tuVPn4kl2nPvATycH4js8DfcT_ASJWJUZPiq_Fhg61bsDkH272PCADd_DN9nku4dmSdukUUPC8M4dCfbVzaOGwumztYw4nUOgkDk96I"
                alt="Slide Preview Template"
              />
              <div className="prs-settings-preview-overlay">
                <span>Preview Design</span>
              </div>
            </div>
            <div className="prs-settings-tip">
              <strong>Tip:</strong> ระบบจะนำค่าด้านบนไปประกอบกับหัวข้อที่คุณพิมพ์ เพื่อสร้างเนื้อหาที่แม่นยำขึ้น
            </div>
          </aside>
        </div>

        <div className="prs-settings-footer">
          <button type="button" className="prs-settings-secondary-btn" onClick={() => onOpenChange(false)}>
            ยกเลิก
          </button>
          <button type="button" className="prs-settings-primary-btn" onClick={saveSettings}>
            <span>บันทึกการตั้งค่า</span>
            <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </button>
        </div>
      </div>
    </AppDialog>
  );
}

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

interface CloudPresentationMeta {
  id: string;
  title: string;
  visual_style?: string | null;
}

interface CloudPresentationSlide {
  slide_number: number;
  slide_type?: string | null;
  title?: string | null;
  bullet_points?: string[] | string | null;
  image_prompt?: string | null;
  image_base64?: string | null;
  speaker_notes?: string | null;
}

interface CloudPresentationResponse {
  meta: CloudPresentationMeta;
  slides: CloudPresentationSlide[];
}

const SLIDE_TYPES: SlideType[] = [
  'cover',
  'section',
  'content',
  'quote',
  'statistic',
  'steps',
  'comparison',
  'visual',
  'summary',
  'quiz',
];

function normalizeSlideType(slideType: string | undefined): SlideType {
  return SLIDE_TYPES.includes(slideType as SlideType) ? (slideType as SlideType) : 'content';
}

// ─── TopBar ───────────────────────────────────────────────────────────────────
function TopBar({
  onReset,
  onMenuToggle,
  onSettingsOpen,
  onLogin,
  isLoggedIn,
}: {
  onReset?: () => void;
  onMenuToggle?: () => void;
  onSettingsOpen?: () => void;
  onLogin: () => void;
  isLoggedIn?: boolean;
}) {
  const { data: session } = useSession();
  const user = session?.user
    ? { name: session.user.name ?? session.user.email ?? '', avatar: session.user.image ?? '' }
    : null;

  const handleLogout = () => signOut({ callbackUrl: '/' });

  return (
    <header className="prs-topbar">
      <div className="prs-container prs-topbar-inner">
        <div className="prs-topbar-left">
          {isLoggedIn && onMenuToggle && (
            <button
              type="button"
              className="prs-hamburger desktop-hidden"
              onClick={onMenuToggle}
              aria-label="Toggle Sidebar"
              title="เปิดเมนูประวัติสไลด์"
            >
              <Menu aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            className="prs-topbar-brand"
            onClick={onReset}
            aria-label="PRS Slide"
          >
            <div className="prs-logo-mark">
              <svg width="18" height="18" viewBox="0 0 14 14" fill="none">
                <rect x="1" y="1" width="5" height="5" rx="1" fill="currentColor" opacity=".9" />
                <rect x="8" y="1" width="5" height="5" rx="1" fill="currentColor" opacity=".6" />
                <rect x="1" y="8" width="5" height="5" rx="1" fill="currentColor" opacity=".6" />
                <rect x="8" y="8" width="5" height="5" rx="1" fill="currentColor" opacity=".3" />
              </svg>
            </div>
            <span>PRS Slide</span>
          </button>

          <nav className="prs-topbar-nav" aria-label="เมนูหลัก">
            <a className="prs-topbar-link active" href="#workspace">My Library</a>
            <a className="prs-topbar-link" href="#templates">Templates</a>
            <a className="prs-topbar-link" href="#resources">Resources</a>
          </nav>
        </div>

        <nav className="prs-topbar-actions" aria-label="เมนูบัญชี">
          <ThemeToggle />
          <button type="button" className="prs-topbar-icon-btn" aria-label="การแจ้งเตือน" title="การแจ้งเตือน">
            <Bell aria-hidden="true" />
          </button>
          <button type="button" className="prs-topbar-icon-btn prs-settings-trigger" onClick={onSettingsOpen} aria-label="ตั้งค่า" title="ตั้งค่า">
            <Settings aria-hidden="true" />
          </button>
          {user ? (
            <>
              <button
                type="button"
                onClick={onReset}
                className="prs-btn prs-btn-primary prs-btn-sm prs-topbar-create"
              >
                <Plus aria-hidden="true" />
                Create New
              </button>
              {user.avatar && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.avatar}
                  alt={user.name}
                  title={user.name}
                  className="prs-topbar-avatar"
                />
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="prs-btn prs-btn-ghost prs-btn-sm prs-topbar-logout"
              >
                <LogOut aria-hidden="true" />
                ออกจากระบบ
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onLogin}
                className="prs-btn prs-btn-soft prs-btn-sm"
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
  const [mouseCoords, setMouseCoords] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const x = (window.innerWidth / 2 - e.clientX) / 50;
      const y = (window.innerHeight / 2 - e.clientY) / 50;
      setMouseCoords({ x, y });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  return (
    <section className="max-w-container-max-width mx-auto px-margin-mobile md:px-margin-desktop pt-12 md:pt-24 pb-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Hero Content */}
        <div className="lg:col-span-7 flex flex-col items-start gap-6 text-left">
          <div className="prs-glass px-4 py-1.5 rounded-full flex items-center gap-2 text-primary border border-primary/10">
            <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>auto_awesome</span>
            <span className="font-label-sm text-label-sm tracking-wide font-bold">AI PRESENTATION MAKER FOR TEACHERS</span>
          </div>
          <h1 className="font-display-lg-mobile md:font-display-lg text-display-lg-mobile md:text-display-lg text-primary max-w-2xl font-bold leading-tight">
            สร้างสไลด์การสอนสวย ๆ ด้วย AI ภายในไม่กี่นาที
          </h1>
          <p className="font-body-lg text-body-lg text-on-surface-variant max-w-xl">
            พิมพ์หัวข้อที่ต้องการ แล้วให้ PRS Slide ช่วยวางโครงเรื่อง สร้างภาพประกอบ และจัดทำไฟล์ PowerPoint พร้อมใช้งานสำหรับห้องเรียนของคุณ
          </p>
          <div className="flex flex-wrap gap-3 mt-4">
            <div className="prs-glass px-4 py-2 rounded-xl flex items-center gap-2 text-on-surface-variant text-label-sm border border-outline-variant/30 font-semibold">
              <span className="material-symbols-outlined text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>language</span>
              รองรับภาษาไทย
            </div>
            <div className="prs-glass px-4 py-2 rounded-xl flex items-center gap-2 text-on-surface-variant text-label-sm border border-outline-variant/30 font-semibold">
              <span className="material-symbols-outlined text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>present_to_all</span>
              Export เป็น PowerPoint
            </div>
            <div className="prs-glass px-4 py-2 rounded-xl flex items-center gap-2 text-on-surface-variant text-label-sm border border-outline-variant/30 font-semibold">
              <span className="material-symbols-outlined text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>image</span>
              สร้างภาพประกอบด้วย AI
            </div>
            <div className="prs-glass px-4 py-2 rounded-xl flex items-center gap-2 text-on-surface-variant text-label-sm border border-outline-variant/30 font-semibold">
              <span className="material-symbols-outlined text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
              เหมาะสำหรับครู
            </div>
          </div>
          <div className="mt-8 flex items-center gap-3 text-on-surface-variant/60 animate-bounce">
            <span className="material-symbols-outlined">south</span>
            <span className="font-label-sm text-label-sm uppercase tracking-widest font-bold">เริ่มจากพิมพ์หัวข้อสไลด์ของคุณด้านล่าง</span>
          </div>
        </div>

        {/* Desktop Visual Mockup */}
        <div className="hidden lg:col-span-5 lg:flex relative h-[500px] items-center justify-center">
          {/* Slide Stack Mockup */}
          <div className="relative w-full max-w-[420px]">
            {/* Background Slide 3 */}
            <div
              className="prs-slide-card absolute top-12 -right-8 w-full aspect-[16/9] bg-surface-container-high rounded-2xl shadow-xl border border-outline-variant/20 p-6 flex flex-col gap-4 opacity-40"
              style={{
                transform: `translateX(${mouseCoords.x * 0.5 + 16}px) translateY(${mouseCoords.y * 0.5}px) rotate(6deg)`,
              }}
            >
              <div className="w-1/2 h-4 bg-primary/10 rounded-full"></div>
              <div className="w-full h-32 bg-primary/5 rounded-xl"></div>
            </div>

            {/* Background Slide 2 */}
            <div
              className="prs-slide-card absolute top-6 -right-4 w-full aspect-[16/9] bg-surface-container rounded-2xl shadow-2xl border border-outline-variant/20 p-6 flex flex-col gap-4 opacity-70"
              style={{
                transform: `translateX(${mouseCoords.x * 1.0 + 8}px) translateY(${mouseCoords.y * 1.0}px) rotate(3deg)`,
              }}
            >
              <div className="w-2/3 h-4 bg-secondary/10 rounded-full"></div>
              <div className="w-full h-32 bg-secondary/5 rounded-xl"></div>
            </div>

            {/* Front Slide 1 */}
            <div
              className="prs-slide-card relative w-full aspect-[16/9] bg-white rounded-2xl shadow-2xl border border-outline-variant/40 p-8 flex flex-col justify-between overflow-hidden"
              style={{
                transform: `translateX(${mouseCoords.x * 1.5}px) translateY(${mouseCoords.y * 1.5}px)`,
              }}
            >
              <div className="absolute -right-12 -top-12 w-48 h-48 bg-primary/5 rounded-full blur-3xl"></div>
              <div className="absolute -left-12 -bottom-12 w-48 h-48 bg-secondary/5 rounded-full blur-3xl"></div>
              <div className="space-y-4 text-left">
                <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                  <span className="material-symbols-outlined text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>analytics</span>
                </div>
                <h3 className="font-headline-md text-headline-md text-primary leading-tight font-bold">
                  ระบบนิเวศน์<br />และสิ่งแวดล้อม
                </h3>
                <div className="flex gap-2">
                  <div className="h-1.5 w-12 bg-primary/20 rounded-full"></div>
                  <div className="h-1.5 w-8 bg-outline-variant/30 rounded-full"></div>
                  <div className="h-1.5 w-8 bg-outline-variant/30 rounded-full"></div>
                </div>
              </div>
              <div className="flex justify-between items-end">
                <div className="flex -space-x-2">
                  <div className="w-8 h-8 rounded-full bg-surface-container border-2 border-white"></div>
                  <div className="w-8 h-8 rounded-full bg-surface-container border-2 border-white"></div>
                </div>
                <div className="px-3 py-1 bg-primary text-white text-[10px] font-bold rounded-full uppercase tracking-tighter">
                  Slide 01
                </div>
              </div>
            </div>

            {/* AI Decorative Badge */}
            <div className="absolute -bottom-6 -left-6 prs-glass px-6 py-4 rounded-2xl shadow-lg border border-primary/20 animate-float z-10">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-primary rounded-lg text-white flex items-center justify-center">
                  <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>auto_fix_high</span>
                </div>
                <div className="text-left">
                  <p className="text-[10px] font-bold text-primary uppercase tracking-wider">AI Generated</p>
                  <p className="text-xs font-semibold text-on-surface">Perfect Layout Created</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Footer ───────────────────────────────────────────────────────────────────
function Footer() {
  return (
    <footer className="bg-surface-container-lowest dark:bg-surface-container-highest border-t border-outline-variant/20 w-full py-12 text-left">
      <div className="max-w-[1280px] mx-auto px-4 md:px-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pb-12 border-b border-outline-variant/20">
          <div className="md:col-span-5 flex flex-col items-start gap-4">
            <div className="flex flex-col gap-1 text-left">
              <span className="font-headline-md text-headline-md text-primary font-bold text-2xl">PRS Slide</span>
              <span className="font-label-sm text-label-sm text-primary/60 tracking-wide uppercase font-semibold">AI Presentation Maker for Thai Teachers</span>
            </div>
            <p className="font-body-md text-body-md text-on-surface-variant max-w-md text-sm leading-relaxed text-left">
              ระบบช่วยสร้างสไลด์ PowerPoint ด้วย AI สำหรับงานสอนและการนำเสนอภาษาไทย
            </p>
            <div className="flex flex-wrap gap-2 mt-2 items-center">
              <span className="text-xs font-semibold text-on-surface-variant/40">สร้างสไลด์</span>
              <span className="text-on-surface-variant/20">•</span>
              <span className="text-xs font-semibold text-on-surface-variant/40">ภาพประกอบ AI</span>
              <span className="text-on-surface-variant/20">•</span>
              <span className="text-xs font-semibold text-on-surface-variant/40">PowerPoint</span>
            </div>
          </div>
          <div className="md:col-span-7 flex flex-col md:items-end justify-center gap-4">
            <div className="bg-primary/5 p-6 rounded-2xl border border-primary/10 w-full md:max-w-md text-left">
              <p className="text-xs font-bold text-primary uppercase tracking-widest mb-3">พัฒนาโดย</p>
              <div className="flex flex-col gap-1">
                <p className="font-headline-md text-body-lg font-bold text-on-surface text-lg">นายชินวัตร บุญโลก</p>
                <p className="font-body-md text-body-md text-on-surface-variant text-sm">
                  ครูผู้ช่วย โรงเรียนประชารัฐพัฒนศึกษา สพม.กาฬสินธุ์
                </p>
              </div>
            </div>
          </div>
        </div>
        <div className="pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="font-label-sm text-label-sm text-on-surface-variant/60 font-medium">
            © 2026 PRS Slide. All rights reserved.
          </p>
          <div className="flex gap-6">
            <span className="font-label-sm text-label-sm text-on-surface-variant/40 font-medium">Privacy Policy</span>
            <span className="font-label-sm text-label-sm text-on-surface-variant/40 font-medium">Terms of Service</span>
            <span className="font-label-sm text-label-sm text-on-surface-variant/40 font-medium">Contact Support</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

// ─── Error Card ───────────────────────────────────────────────────────────────
function ErrorCard({ message, onReset }: { message: string; onReset: () => void }) {
  return (
    <div className="prs-error-page-wrap prs-pop-in">
      <section className="prs-error-card-v2" role="alert" aria-live="assertive">
        {/* Icon */}
        <div className="prs-error-icon-v2" aria-hidden="true">
          <span className="material-symbols-outlined">book_4_spark</span>
        </div>

        {/* Typography */}
        <h1>เกิดข้อผิดพลาดระหว่างสร้างสไลด์</h1>
        <p className="prs-error-desc">
          ระบบไม่สามารถสร้างสไลด์ให้เสร็จได้ในครั้งนี้ คุณสามารถลองใหม่อีกครั้ง หรือปรับรายละเอียดหัวข้อให้สั้นและชัดเจนขึ้น
        </p>

        {/* Error Detail Box */}
        <div className="prs-error-detail-box">
          <span className="prs-error-detail-label">รายละเอียดข้อผิดพลาด</span>
          <div className="prs-error-detail-text">{message}</div>
        </div>

        {/* Suggestion List */}
        <div className="prs-error-checklist">
          <h3>ลองตรวจสอบสิ่งเหล่านี้</h3>
          <ul>
            <li className="prs-error-check-item">
              <span className="material-symbols-outlined" aria-hidden="true">check_circle</span>
              <span>ตรวจสอบการเชื่อมต่ออินเทอร์เน็ต</span>
            </li>
            <li className="prs-error-check-item">
              <span className="material-symbols-outlined" aria-hidden="true">check_circle</span>
              <span>ลองลดรายละเอียด prompt ให้กระชับขึ้น</span>
            </li>
            <li className="prs-error-check-item">
              <span className="material-symbols-outlined" aria-hidden="true">check_circle</span>
              <span>ลองสร้างใหม่อีกครั้ง</span>
            </li>
          </ul>
        </div>

        {/* Action Button */}
        <button type="button" className="prs-error-retry-btn" onClick={onReset}>
          ลองใหม่อีกครั้ง
        </button>

        {/* Helper Text */}
        <p className="prs-error-helper">
          หากยังพบปัญหา ลองเปลี่ยนหัวข้อหรือแบ่งงานนำเสนอเป็นจำนวนสไลด์น้อยลงก่อน
        </p>
      </section>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function Home() {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user || process.env.NODE_ENV === 'development';
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [slideSettings, setSlideSettings] = useState<SlideSettingsState>(DEFAULT_SLIDE_SETTINGS);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDesktopClosed, setIsDesktopClosed] = useState(false);

  const [status, setStatus] = useState<AppStatus>('idle');
  const [promptValue, setPromptValue] = useState('');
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
  const [lastImageModel, setLastImageModel] = useState(DEFAULT_IMAGE_MODEL_ID);
  const [lastLanguageModel, setLastLanguageModel] = useState(DEFAULT_LANGUAGE_MODEL_ID);
  const [visualStyle, setVisualStyle] = useState('');
  const [totalSlidesExpected, setTotalSlidesExpected] = useState(10);
  const [planDraft, setPlanDraft] = useState<PresentationPlan | null>(null);
  const [pendingImageParams, setPendingImageParams] = useState<PendingImageParams | null>(null);
  const [actualCostThb, setActualCostThb] = useState<string | null>(null);
  const [isRegeneratingAll, setIsRegeneratingAll] = useState(false);
  const [cloudPresentationId, setCloudPresentationId] = useState<string | null>(null);
  const [activeRecord, setActiveRecord] = useState<ActivePresentationRecord | null>(null);
  const [pendingSave, setPendingSave] = useState<DeckPersistenceSnapshot | null>(null);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'saving' | 'unsynced'>('synced');
  const [isCommittingDeck, setIsCommittingDeck] = useState(false);
  const [contextualInsert, setContextualInsert] = useState<ContextualInsertState>(EMPTY_INSERT_STATE);
  const [historyVersion, setHistoryVersion] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const loginTriggerRef = useRef<HTMLElement | null>(null);
  // Keep a ref to current slides for use in async callbacks without stale closure
  const slidesRef = useRef<SlidePreview[]>([]);
  useEffect(() => { slidesRef.current = slides; }, [slides]);


  const requestLogin = useCallback(() => {
    loginTriggerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    setIsLoginModalOpen(true);
  }, []);

  const stashReviewForLogin = useCallback(() => {
    if (typeof window === 'undefined' || !planDraft || !pendingImageParams) return;

    const snapshot: LoginReviewRestoreSnapshot = {
      promptValue,
      planDraft,
      pendingImageParams,
      totalSlidesExpected: planDraft.slides.length,
    };
    window.sessionStorage.setItem(LOGIN_RESTORE_KEY, JSON.stringify(snapshot));
  }, [pendingImageParams, planDraft, promptValue]);

  const handleActionResponseError = useCallback(async (
    response: Response,
    fallbackMessage: string,
  ) => {
    let payload: Record<string, unknown> = {};
    try {
      payload = await response.json() as Record<string, unknown>;
    } catch {
      payload = {};
    }

    if (response.status === 401) {
      requestLogin();
      throw new Error(typeof payload.error === 'string' ? payload.error : 'กรุณาเข้าสู่ระบบก่อนใช้งาน');
    }

    throw new Error(typeof payload.error === 'string' ? payload.error : fallbackMessage);
  }, [requestLogin]);


  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('login') === 'required') {
      requestLogin();
    }
  }, [requestLogin]);


  useEffect(() => {
    if (!isLoggedIn || status !== 'idle' || typeof window === 'undefined') return;
    const saved = window.sessionStorage.getItem(LOGIN_RESTORE_KEY);
    if (!saved) return;

    try {
      const snapshot = JSON.parse(saved) as LoginReviewRestoreSnapshot;
      setPromptValue(snapshot.promptValue);
      setPlanDraft(snapshot.planDraft);
      setPendingImageParams(snapshot.pendingImageParams);
      setTotalSlidesExpected(snapshot.totalSlidesExpected);
      setStatus('reviewing');
    } catch {
      // Ignore malformed restore snapshots
    } finally {
      window.sessionStorage.removeItem(LOGIN_RESTORE_KEY);
    }
  }, [isLoggedIn, status]);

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

  const commitDeckMutation = useCallback(async (
    nextSlides: SlidePreview[],
    preparedArtifact?: { pptxBase64: string; fileName: string },
  ) => {
    if (!presentationTitle) throw new Error('No presentation loaded');
    const normalizedSlides = renumberSlides(nextSlides);
    setIsCommittingDeck(true);
    setErrorMessage('');

    try {
      let artifact = preparedArtifact;
      if (!artifact) {
        const response = await fetch('/api/rebuild-pptx', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            presentationTitle,
            slides: normalizedSlides.map((slide) => ({
              slideNumber: slide.slideNumber,
              slideType: slide.slideType,
              title: slide.title,
              bulletPoints: slide.bulletPoints,
              imageBase64: slide.imageBase64,
              speakerNotes: slide.speakerNotes,
            })),
          }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error || 'Rebuild failed');
        artifact = { pptxBase64: data.pptxBase64 as string, fileName: data.fileName as string };
      }

      const pptxBlob = replacePptxBlob(artifact.pptxBase64);
      if (!pptxBlob) throw new Error('Rebuilt PPTX was empty');
      setSlides(normalizedSlides);
      setFileName(artifact.fileName);

      const record = activeRecord ?? {
        id: crypto.randomUUID(),
        source: 'local' as const,
        createdAt: Date.now(),
      };
      if (!activeRecord) setActiveRecord(record);

      const snapshot: DeckPersistenceSnapshot = {
        activeRecord: record,
        title: presentationTitle,
        visualStyle,
        languageModel: lastLanguageModel,
        imageModel: lastImageModel,
        slides: normalizedSlides,
        pptxBlob,
      };

      setSyncStatus('saving');
      try {
        await persistDeckSnapshot(snapshot);
        setPendingSave(null);
        setSyncStatus('synced');
        setHistoryVersion((version) => version + 1);
      } catch {
        setPendingSave(snapshot);
        setSyncStatus('unsynced');
      }
    } finally {
      setIsCommittingDeck(false);
    }
  }, [
    activeRecord,
    lastImageModel,
    lastLanguageModel,
    presentationTitle,
    replacePptxBlob,
    visualStyle,
  ]);

  const retryPendingSave = useCallback(async () => {
    if (!pendingSave) return;
    setSyncStatus('saving');
    try {
      await persistDeckSnapshot(pendingSave);
      setPendingSave(null);
      setSyncStatus('synced');
      setHistoryVersion((version) => version + 1);
    } catch (error) {
      setSyncStatus('unsynced');
      setErrorMessage(error instanceof Error ? error.message : 'บันทึกไม่สำเร็จ');
    }
  }, [pendingSave]);

  const handleSelectRecord = useCallback(async (id: string, isCloud: boolean) => {
    setErrorMessage('');
    setPendingSave(null);
    setSyncStatus('synced');
    setContextualInsert(EMPTY_INSERT_STATE);

    // 1. Early return if they click on the already active presentation
    if (activeRecord?.id === id && activeRecord.source === (isCloud ? 'cloud' : 'local')) {
      return;
    }

    // 2. Clear old slides and reset download states to prevent showing previous session's details
    setSlides([]);
    setPptxBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
    setPptxFileSize('');
    setFileName('');

    if (!isCloud) {
      // Local record
      try {
        const records = await listRecords();
        const record = records.find((r) => r.id === id);
        if (!record) throw new Error('ไม่พบข้อมูลประวัติในอุปกรณ์เครื่องนี้');
        
        setPresentationTitle(record.title);
        setVisualStyle(record.visualStyle || '');
        setLastLanguageModel(record.languageModel || DEFAULT_LANGUAGE_MODEL_ID);
        setLastImageModel(record.imageModel || DEFAULT_IMAGE_MODEL_ID);
        setActiveRecord({ id: record.id, source: 'local', createdAt: record.createdAt });
        setSlides(record.slides.map((s) => ({
          slideNumber: s.slideNumber,
          slideType: normalizeSlideType(s.slideType),
          title: s.title,
          bulletPoints: s.bulletPoints,
          imagePrompt: s.imagePrompt || s.title || '',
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
      try {
        const res = await fetch(`/api/presentation/${id}`);
        if (!res.ok) throw new Error('ไม่สามารถเข้าถึงประวัติบน Cloud ได้');
        const data = await res.json() as CloudPresentationResponse;
        
        const meta = data.meta;
        const slidesData = data.slides;
        
        setPresentationTitle(meta.title);
        setVisualStyle(meta.visual_style || '');
        setCloudPresentationId(meta.id);
        setLastLanguageModel(DEFAULT_LANGUAGE_MODEL_ID);
        setLastImageModel(DEFAULT_IMAGE_MODEL_ID);
        setActiveRecord({ id: meta.id, source: 'cloud', createdAt: Date.now() });
        
        const previewSlides = slidesData.map((s) => ({
          slideNumber: s.slide_number,
          slideType: normalizeSlideType(s.slide_type ?? undefined),
          title: s.title || '',
          bulletPoints: Array.isArray(s.bullet_points) ? s.bullet_points : (typeof s.bullet_points === 'string' ? JSON.parse(s.bullet_points) : []),
          imagePrompt: s.image_prompt || s.title || '',
          imageBase64: s.image_base64 || '',
          speakerNotes: s.speaker_notes || undefined,
        }));
        
        setSlides(previewSlides);
        setFileName(`${meta.title}.pptx`);
        
        // Instantly display slides and PDF export option!
        setStatus('complete');
        setPercent(100);

        // Rebuild PPTX in the background
        fetch('/api/rebuild-pptx', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            presentationTitle: meta.title,
            slides: previewSlides.map((s) => ({
              slideNumber: s.slideNumber,
              title: s.title,
              bulletPoints: s.bulletPoints,
              imageBase64: s.imageBase64,
              speakerNotes: s.speakerNotes,
            })),
          }),
        })
          .then(async (rebuildRes) => {
            if (!rebuildRes.ok) return null;
            return rebuildRes.json();
          })
          .then((rebuildData) => {
            if (!rebuildData) return;
            setPptxBlobUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              const bin = atob(rebuildData.pptxBase64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              const blob = new Blob([bytes.buffer], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });

              setPptxFileSize(
                bytes.length < 1024 * 1024
                  ? `${(bytes.length / 1024).toFixed(1)} KB`
                  : `${(bytes.length / (1024 * 1024)).toFixed(1)} MB`
              );
              return URL.createObjectURL(blob);
            });
            setFileName(rebuildData.fileName);
          })
          .catch(() => { /* background errors are silent */ });

      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการโหลดประวัติ Cloud');
        setStatus('error');
      }
    }
  }, [activeRecord]);

  const handleGenerate = useCallback(async (
    prompt: string,
    languageModel: string,
    documentContext?: string,
  ) => {
    if (!isLoggedIn) {
      requestLogin();
      return;
    }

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
    setLastImageModel(DEFAULT_IMAGE_MODEL_ID);
    setLastLanguageModel(languageModel);
    setVisualStyle('');
    setTotalSlidesExpected(10);
    setActiveRecord(null);
    setPendingSave(null);
    setSyncStatus('synced');
    setContextualInsert(EMPTY_INSERT_STATE);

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
  }, [isLoggedIn, replacePptxBlob, requestLogin]);

  const handlePromptSubmit = useCallback((
    prompt: string,
    languageModel: string,
    documentContext?: string,
  ) => {
    const promptWithSettings = buildPromptWithSlideSettings(prompt, slideSettings);
    void handleGenerate(promptWithSettings, languageModel, documentContext);
  }, [handleGenerate, slideSettings]);

  // ── Confirm plan → start image generation ─────────────────────────────────
  const handleConfirmPlan = useCallback(async (editedPlan: PresentationPlan) => {
    if (!pendingImageParams) return;
    if (!isLoggedIn) {
      stashReviewForLogin();
      requestLogin();
      return;
    }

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
      if (!response.ok) {
        await handleActionResponseError(response, 'สร้างสไลด์ไม่สำเร็จ');
      }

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
              const recordId = crypto.randomUUID();
              const createdAt = Date.now();
              setActiveRecord({ id: recordId, source: 'local', createdAt });
              addRecord({
                id: recordId,
                createdAt,
                title: event.presentationTitle,
                slideCount: sortedSlides.length,
                visualStyle: event.visualStyle ?? '',
                languageModel: lastLanguageModel,
                imageModel: lastImageModel,
                pptxBlob,
                slides: sortedSlides.map((s) => ({
                  slideNumber: s.slideNumber,
                  slideType: s.slideType,
                  title: s.title,
                  bulletPoints: s.bulletPoints,
                  imagePrompt: s.imagePrompt,
                  imageBase64: s.imageBase64,
                  speakerNotes: s.speakerNotes,
                })),
              }, (cloudId) => {
                setCloudPresentationId(cloudId);
                const cloudRecord = { id: cloudId, source: 'cloud' as const, createdAt };
                setActiveRecord(cloudRecord);
                const cloudSnapshot: DeckPersistenceSnapshot = {
                  activeRecord: cloudRecord,
                  title: event.presentationTitle,
                  visualStyle: event.visualStyle ?? '',
                  languageModel: lastLanguageModel,
                  imageModel: lastImageModel,
                  slides: slidesRef.current.length > 0 ? slidesRef.current : sortedSlides,
                  pptxBlob,
                };
                setSyncStatus('saving');
                persistDeckSnapshot(cloudSnapshot).then(() => {
                  setPendingSave(null);
                  setSyncStatus('synced');
                  setHistoryVersion((v) => v + 1);
                }).catch(() => {
                  setPendingSave(cloudSnapshot);
                  setSyncStatus('unsynced');
                });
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
  }, [
    handleActionResponseError,
    isLoggedIn,
    lastImageModel,
    lastLanguageModel,
    pendingImageParams,

    replacePptxBlob,
    requestLogin,
    stashReviewForLogin,
  ]);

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
    setActiveRecord(null);
    setPendingSave(null);
    setSyncStatus('synced');
    setContextualInsert(EMPTY_INSERT_STATE);
    setLastLanguageModel(DEFAULT_LANGUAGE_MODEL_ID);
    setLastImageModel(DEFAULT_IMAGE_MODEL_ID);
  }, [replacePptxBlob]);

  const handleSaveSlide = useCallback(
    async (updatedSlide: SlidePreview) => {
      const nextSlides = slides.map((s) =>
        s.slideNumber === updatedSlide.slideNumber ? updatedSlide : s,
      );
      setErrorMessage('');

      try {
        await commitDeckMutation(nextSlides);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึก';
        setErrorMessage(msg);
        throw err;
      }
    },
    [commitDeckMutation, slides],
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

      if (!response.ok) {
        await handleActionResponseError(response, 'Regenerate failed');
      }
      const data = await response.json();

      const newImageBase64 = data.imageBase64 as string;
      const nextSlides = slides.map((item) =>
        item.slideNumber === slide.slideNumber
          ? { ...item, imageBase64: newImageBase64, imagePrompt: newImagePrompt }
          : item,
      );
      await commitDeckMutation(nextSlides, {
        pptxBase64: data.pptxBase64 as string,
        fileName: data.fileName as string,
      });


      return newImageBase64;
    },
    [commitDeckMutation, handleActionResponseError, lastImageModel, presentationTitle, slides, visualStyle],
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

        if (!response.ok) {
          await handleActionResponseError(response, 'Regenerate failed');
        }
        const data = await response.json();

        const nextSlides = slides.map((item) =>
          item.slideNumber === data.slideNumber
            ? { ...item, imageBase64: data.imageBase64 as string }
            : item,
        );
        await commitDeckMutation(nextSlides, {
          pptxBase64: data.pptxBase64 as string,
          fileName: data.fileName as string,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการ regenerate สไลด์';
        setErrorMessage(msg);
      } finally {
        setRegeneratingSlideNumbers((prev) => prev.filter((n) => n !== slide.slideNumber));
      }
    },
    [commitDeckMutation, handleActionResponseError, lastImageModel, presentationTitle, slides, visualStyle],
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
            slideType: s.slideType,
            title: s.title,
            bulletPoints: s.bulletPoints,
            imagePrompt: s.imagePrompt,
            speakerNotes: s.speakerNotes,
          })),
          imageModel: lastImageModel,
          visualStyle,
          presentationTitle,
        }),
      });

      if (!response.ok) {
        await handleActionResponseError(response, 'Regenerate failed');
      }
      if (!response.body) throw new Error('No response stream');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const regeneratedImages = new Map<number, { imageBase64: string; imagePrompt: string }>();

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
            regeneratedImages.set(event.slideNumber, {
              imageBase64: event.imageBase64,
              imagePrompt: event.imagePrompt,
            });
          } else if (event.type === 'complete') {
            const nextSlides = slides.map((slide) => {
              const generated = regeneratedImages.get(slide.slideNumber);
              return generated ? { ...slide, ...generated } : slide;
            });
            await commitDeckMutation(nextSlides, {
              pptxBase64: event.pptxBase64,
              fileName: event.fileName,
            });

          } else if (event.type === 'error') {
            throw new Error(event.message);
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
  }, [
    commitDeckMutation,
    handleActionResponseError,
    isRegeneratingAll,
    lastImageModel,
    presentationTitle,

    slides,
    visualStyle,
  ]);

  const handleReorder = useCallback(
    async (newSlides: SlidePreview[]) => {
      setErrorMessage('');

      try {
        await commitDeckMutation(renumberSlides(newSlides));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการเรียงลำดับ';
        setErrorMessage(msg);
      }
    },
    [commitDeckMutation],
  );

  const handleOpenContextualInsert = useCallback((insertAfterSlideNumber: number) => {
    if (
      status !== 'complete'
      || slides.length >= 20
      || isCommittingDeck
      || isRegeneratingAll
      || regeneratingSlideNumbers.length > 0
    ) return;
    setContextualInsert({
      phase: 'composing',
      insertAfterSlideNumber,
      prompt: '',
      candidate: null,
      error: '',
    });
  }, [isCommittingDeck, isRegeneratingAll, regeneratingSlideNumbers.length, slides.length, status]);

  const generateContextualCandidate = useCallback(async (prompt: string) => {
    const insertAfterSlideNumber = contextualInsert.insertAfterSlideNumber;
    if (insertAfterSlideNumber === null) return;
    const previousCandidate = contextualInsert.candidate;
    setContextualInsert((current) => ({
      ...current,
      phase: 'generating',
      prompt,
      error: '',
    }));

    try {
      const response = await fetch('/api/regenerate-slide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'insert-contextual',
          prompt,
          insertAfterSlideNumber,
          presentationTitle,
          visualStyle,
          languageModel: lastLanguageModel,
          imageModel: lastImageModel,
          slides: slides.map((slide) => ({
            slideNumber: slide.slideNumber,
            slideType: slide.slideType,
            title: slide.title,
            bulletPoints: slide.bulletPoints,
            speakerNotes: slide.speakerNotes,
          })),
        }),
      });
      if (!response.ok) {
        await handleActionResponseError(response, 'Failed to create contextual slide');
      }
      const data = await response.json() as ContextualInsertResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || 'สร้างสไลด์ไม่สำเร็จ');
      if (data.insertAfterSlideNumber !== insertAfterSlideNumber) {
        throw new Error('ตำแหน่งสไลด์ที่ได้รับกลับมาไม่ตรงกับคำขอ');
      }
      if (data.candidate.slideType === 'cover') {
        throw new Error('ไม่สามารถแทรก cover slide ซ้ำได้');
      }

      setContextualInsert({
        phase: 'preview',
        insertAfterSlideNumber,
        prompt,
        candidate: data.candidate,
        error: '',
      });
    } catch (error) {
      setContextualInsert({
        phase: previousCandidate ? 'preview' : 'composing',
        insertAfterSlideNumber,
        prompt,
        candidate: previousCandidate,
        error: error instanceof Error ? error.message : 'สร้างสไลด์ไม่สำเร็จ',
      });
    }
  }, [
    contextualInsert.candidate,
    contextualInsert.insertAfterSlideNumber,
    handleActionResponseError,
    lastImageModel,
    lastLanguageModel,
    presentationTitle,

    slides,
    visualStyle,
  ]);

  const handleConfirmContextualInsert = useCallback(async () => {
    const { candidate, insertAfterSlideNumber } = contextualInsert;
    if (!candidate || insertAfterSlideNumber === null) return;
    setContextualInsert((current) => ({ ...current, phase: 'committing', error: '' }));

    try {
      const nextSlides = insertSlideCandidate(slides, candidate, insertAfterSlideNumber);
      await commitDeckMutation(nextSlides);
      setContextualInsert(EMPTY_INSERT_STATE);
    } catch (error) {
      setContextualInsert((current) => ({
        ...current,
        phase: 'preview',
        error: error instanceof Error ? error.message : 'แทรกสไลด์ไม่สำเร็จ',
      }));
    }
  }, [commitDeckMutation, contextualInsert, slides]);

  const isContextualInsertActive = contextualInsert.phase !== 'idle';
  const isDeckInteractionLocked = isContextualInsertActive || isCommittingDeck;

  return (
    <div className="paper-bg prs-app">
      <TopBar
        onReset={status !== 'idle' ? handleReset : undefined}
        onLogin={requestLogin}
        onSettingsOpen={() => setIsSettingsModalOpen(true)}
        onMenuToggle={isLoggedIn ? () => {
          if (typeof window !== 'undefined' && window.innerWidth <= 768) {
            setIsSidebarOpen((v) => !v);
          } else {
            setIsDesktopClosed((v) => !v);
          }
        } : undefined}
        isLoggedIn={isLoggedIn}
      />

      <div className="prs-app-layout">
        <PresentationHistory
          activeId={activeRecord?.id ?? null}
          onSelect={handleSelectRecord}
          onNewSession={handleReset}
          isOpen={isSidebarOpen}
          isDesktopClosed={isDesktopClosed}
          onDesktopToggle={() => setIsDesktopClosed(v => !v)}
          onSettingsOpen={() => setIsSettingsModalOpen(true)}
          onClose={() => setIsSidebarOpen(false)}
          historyVersion={historyVersion}
        />

        <main className={`${status === 'idle' ? 'w-full max-w-[1280px] mx-auto px-4 md:px-10 relative z-10' : 'prs-container'} prs-main-stack`}>
          {/* Hero — shown only on idle */}
          {status === 'idle' && (
            <>
              <Hero />
              <section className="w-full pb-32 px-4 md:px-10">
                <div className="w-full max-w-7xl mx-auto">
                  <PromptForm
                    onSubmit={handlePromptSubmit}
                    isLoading={false}
                    promptValue={promptValue}
                    setPromptValue={setPromptValue}
                  />
                </div>
              </section>
            </>
          )}

          {/* Prompt form */}
          {status !== 'idle' && (
            <div
              className={`prs-card prs-prompt-card${status === 'generating' || status === 'reviewing' ? ' is-collapsed' : ''}`}
            >
              <PromptForm
                onSubmit={handlePromptSubmit}
                isLoading={status === 'generating' || status === 'reviewing'}
                promptValue={promptValue}
                setPromptValue={setPromptValue}
              />
            </div>
          )}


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
          {status === 'complete' && (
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
              isInteractionLocked={isDeckInteractionLocked}
              canInsert={
                status === 'complete'
                && slides.length < 20
                && !isRegeneratingAll
                && regeneratingSlideNumbers.length === 0
              }
              activeInsertAfterSlideNumber={contextualInsert.insertAfterSlideNumber}
              insertPhase={contextualInsert.phase}
              insertPrompt={contextualInsert.prompt}
              insertError={contextualInsert.error}
              insertCandidate={contextualInsert.candidate}
              onOpenInsert={handleOpenContextualInsert}
              onSubmitInsert={generateContextualCandidate}
              onRetryInsert={() => void generateContextualCandidate(contextualInsert.prompt)}
              onConfirmInsert={() => void handleConfirmContextualInsert()}
              onCancelInsert={() => setContextualInsert(EMPTY_INSERT_STATE)}
              syncStatus={syncStatus}
              onRetrySave={() => void retryPendingSave()}
            />
          )}

          {/* Error */}
          {status === 'error' && (
            <ErrorCard message={errorMessage} onReset={handleReset} />
          )}

          <Footer />
        </main>
      </div>

      <SlideSettingsDialog
        key={isSettingsModalOpen ? `settings-${JSON.stringify(slideSettings)}` : 'settings-closed'}
        open={isSettingsModalOpen}
        onOpenChange={setIsSettingsModalOpen}
        value={slideSettings}
        onSave={setSlideSettings}
      />

      <AppDialog
        open={isLoginModalOpen}
        onOpenChange={setIsLoginModalOpen}
        title="เข้าสู่ระบบเพื่อเริ่มสร้างสไลด์"
        description="ใช้บัญชี Google เพื่อสร้างสไลด์ บันทึกประวัติ และกลับมาแก้ไขงานของคุณได้สะดวกยิ่งขึ้น"
        className="prs-login-dialog"
        finalFocus={loginTriggerRef}
      >
        <div className="prs-login-dialog-content">
          {/* Brand Badge */}
          <div className="prs-login-badge">
            <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>auto_awesome</span>
          </div>

          {/* Benefits List */}
          <div className="prs-login-benefits-list">
            {[
              'บันทึกประวัติสไลด์ของคุณ',
              'กลับมาแก้ไขหรือดาวน์โหลดซ้ำได้',
              'ใช้งานระบบสร้างสไลด์ AI ได้เต็มรูปแบบ',
            ].map((benefit) => (
              <div className="prs-login-benefit-card" key={benefit}>
                <div className="prs-login-benefit-check">
                  <span className="material-symbols-outlined">check</span>
                </div>
                <span className="prs-login-benefit-text">{benefit}</span>
              </div>
            ))}
          </div>

          {/* Action: Google Login */}
          <button
            type="button"
            className="prs-login-google-btn"
            onClick={() => signIn('google', { callbackUrl: '/' })}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt="Google Logo"
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuDcyoDDeFuArc1wSj1g4KROylPuW1sM3jNuoe2-Qwzts4qUft893v1e1SMQOa1-v26peALqbUkQy7GWwensWeo7VZzrlZPthpeR3RGzeP71LdrlTrNqnbTGUNKVHZ-Sqtasy6RcGHJHYxBfWCWVIv4jlhlUAKVtxWKpwtgfCGOnYXjMi_OAKJBVk-ZjOuCwkT7umnp3O0He3Axm32Xhq6nabsmxsJTKfwzalecCcvuYNSUWAc5IcqezWc7vlulTiXAzepLcLo4kwAk"
            />
            <span>ดำเนินการต่อด้วย Google</span>
          </button>

          {/* Footer Text */}
          <footer className="prs-login-footer-text">
            <span>ระบบใช้บัญชี Google เพื่อยืนยันตัวตนและจัดการประวัติสไลด์ของคุณเท่านั้น</span>
            <br />
            <span className="link">ข้อตกลงการใช้งาน</span> และ <span className="link">นโยบายความเป็นส่วนตัว</span>
          </footer>
        </div>
      </AppDialog>
    </div>
  );
}
