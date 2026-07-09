'use client';

import { useCallback, useMemo, useState } from 'react';
import type { PresentationPlan, SlideData } from '@/types';

interface PlanReviewProps {
  plan: PresentationPlan;
  onConfirm: (editedPlan: PresentationPlan) => void;
  onCancel: () => void;
}

function renumberSlides(slides: SlideData[]): SlideData[] {
  return slides.map((slide, index) => ({ ...slide, slideNumber: index + 1 }));
}

function bulletsToText(bullets: string[]): string {
  return bullets.join('\n');
}

function textToBullets(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
}

function detectLanguageLabel(planTitle: string, slides: SlideData[]): string {
  const source = [
    planTitle,
    ...slides.flatMap((slide) => [
      slide.title,
      slide.imagePrompt,
      slide.speakerNotes,
      ...slide.bulletPoints,
    ]),
  ].join(' ');

  return /[\u0E00-\u0E7F]/.test(source) ? 'ไทย' : 'อังกฤษ / ผสม';
}

export function PlanReview({
  plan,
  onConfirm,
  onCancel,
}: PlanReviewProps) {
  const [title] = useState(plan.presentationTitle);
  const [slides, setSlides] = useState<SlideData[]>(() =>
    renumberSlides(plan.slides.map((slide) => ({
      ...slide,
      bulletPoints: [...slide.bulletPoints],
    }))),
  );

  const [enhancingIdx, setEnhancingIdx] = useState<number | null>(null);

  const languageLabel = useMemo(() => detectLanguageLabel(title, slides), [title, slides]);

  const updateSlide = useCallback((idx: number, patch: Partial<SlideData>) => {
    setSlides((prev) => prev.map((slide, index) => (index === idx ? { ...slide, ...patch } : slide)));
  }, []);

  const addBlankSlide = useCallback(() => {
    setSlides((prev) => [
      ...prev,
      {
        slideNumber: prev.length + 1,
        slideType: 'content',
        title: 'สไลด์ใหม่',
        bulletPoints: [],
        speakerNotes: '',
        imagePrompt: '',
      },
    ]);
  }, []);

  // Mock AI Prompt Auto-Fix Enhancement
  const enhancePrompt = useCallback((idx: number) => {
    if (enhancingIdx !== null) return;
    setEnhancingIdx(idx);
    
    setTimeout(() => {
      setSlides((prev) =>
        prev.map((slide, index) => {
          if (index !== idx) return slide;
          const currentPrompt = slide.imagePrompt ? slide.imagePrompt.trim() : '';
          const enhancement = "โทนสีน้ำเงิน-ม่วงแบบโมเดิร์น แสงเงาสวยงาม ภาพสไตล์คุณภาพสูงแบบภาพถ่ายดิจิทัล";
          const nextPrompt = currentPrompt ? `${currentPrompt} ${enhancement}` : `ภาพประกอบเกี่ยวกับหัวข้อสไลด์ ${enhancement}`;
          return { ...slide, imagePrompt: nextPrompt };
        })
      );
      setEnhancingIdx(null);
    }, 1000);
  }, [enhancingIdx]);

  const handleConfirm = () => {
    onConfirm({
      ...plan,
      slides: renumberSlides(slides),
    });
  };

  return (
    <section className="prs-plan prs-pop-in text-left pb-24" aria-labelledby="prs-plan-title">
      {/* Section Header */}
      <header className="mb-10 max-w-3xl">
        <h1 id="prs-plan-title" className="font-display-lg text-display-lg mb-4 text-primary font-bold text-4xl leading-tight">
          ตรวจแผนสไลด์ก่อนสร้างจริง
        </h1>
        <p className="font-body-lg text-body-lg text-on-surface-variant leading-relaxed text-[17px]">
          AI ได้วางโครงสร้างสไลด์ให้แล้ว ตรวจสอบลำดับ หัวข้อ และเนื้อหาหลักก่อนเริ่มสร้างภาพประกอบและไฟล์ PowerPoint เพื่อให้มั่นใจว่าเนื้อหาถูกต้องตามความต้องการของคุณ
        </p>
      </header>

      {/* Summary Bar */}
      <div className="flex flex-wrap gap-4 mb-12 items-center glass-panel p-6 rounded-2xl border border-outline-variant/20 bg-white/70 backdrop-blur-xl">
        <div className="flex items-center gap-3 px-4 py-2 bg-primary-fixed/30 rounded-full text-primary">
          <span className="material-symbols-outlined text-lg">format_list_numbered</span>
          <span className="font-label-sm text-label-sm font-bold">จำนวนสไลด์ทั้งหมด: {slides.length} สไลด์</span>
        </div>
        <div className="flex items-center gap-3 px-4 py-2 bg-secondary-fixed/30 rounded-full text-secondary">
          <span className="material-symbols-outlined text-lg">language</span>
          <span className="font-label-sm text-label-sm font-bold">ภาษา: {languageLabel}</span>
        </div>
        <div className="flex items-center gap-3 px-4 py-2 bg-surface-container-high rounded-full text-on-surface-variant">
          <span className="material-symbols-outlined text-lg" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
          <span className="font-label-sm text-label-sm font-bold">สถานะ: พร้อมตรวจสอบ</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="h-2 w-24 bg-surface-container rounded-full overflow-hidden">
            <div className="h-full bg-primary w-2/3"></div>
          </div>
          <span className="font-label-sm text-label-sm text-on-surface-variant font-bold">ความสมบูรณ์ 65%</span>
        </div>
      </div>

      {/* Slide List */}
      <div className="space-y-6">
        {slides.map((slide, idx) => (
          <div
            className="group bg-white p-8 rounded-2xl shadow-sm border border-outline-variant/10 hover:border-primary/20 transition-all duration-300"
            key={`${slide.slideNumber}-${idx}`}
          >
            <div className="flex flex-col md:flex-row gap-8">
              <div className="flex-shrink-0">
                <div className="w-20 h-20 rounded-2xl bg-primary-fixed/20 flex flex-col items-center justify-center text-primary border border-primary-fixed">
                  <span className="font-label-sm text-label-sm opacity-60 font-bold">สไลด์</span>
                  <span className="text-2xl font-bold">{String(slide.slideNumber).padStart(2, '0')}</span>
                </div>
              </div>
              <div className="flex-grow space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-2 font-bold">
                      <span className="material-symbols-outlined text-[18px]">title</span> หัวข้อสไลด์
                    </label>
                    <input
                      className="w-full bg-surface border border-outline-variant/30 rounded-xl px-4 py-3 font-bold text-headline-md text-primary focus:ring-primary focus:border-primary focus:outline-none"
                      type="text"
                      value={slide.title}
                      onChange={(event) => updateSlide(idx, { title: event.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-2 font-bold">
                      <span className="material-symbols-outlined text-[18px]">image</span> คำอธิบายภาพประกอบ
                    </label>
                    <div className="relative">
                      <textarea
                        className="w-full bg-surface-container-low border border-outline-variant/30 rounded-xl px-4 py-3 pr-12 font-medium text-body-md italic text-on-surface-variant resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                        rows={1}
                        value={slide.imagePrompt}
                        onChange={(event) => updateSlide(idx, { imagePrompt: event.target.value })}
                        disabled={enhancingIdx === idx}
                      />
                      <button
                        type="button"
                        className={`absolute right-3 top-3 text-primary hover:scale-110 transition-transform ${enhancingIdx === idx ? 'animate-spin' : ''}`}
                        onClick={() => enhancePrompt(idx)}
                        disabled={enhancingIdx === idx}
                      >
                        <span className="material-symbols-outlined text-[20px]">
                          {enhancingIdx === idx ? 'sync' : 'auto_fix_high'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-2 font-bold">
                    <span className="material-symbols-outlined text-[18px]">notes</span> เนื้อหาหลัก
                  </label>
                  <textarea
                    className="w-full bg-surface border border-outline-variant/30 rounded-xl px-4 py-3 font-medium text-body-md leading-relaxed text-on-surface focus:outline-none focus:ring-1 focus:ring-primary"
                    rows={3}
                    value={bulletsToText(slide.bulletPoints)}
                    onChange={(event) => updateSlide(idx, { bulletPoints: textToBullets(event.target.value) })}
                  />
                </div>
              </div>
            </div>
          </div>
        ))}

        {/* Empty State / Add Slide Placeholder */}
        <button
          type="button"
          onClick={addBlankSlide}
          className="w-full py-8 border-2 border-dashed border-outline-variant/50 rounded-2xl flex flex-col items-center justify-center gap-2 text-on-surface-variant hover:border-primary hover:text-primary transition-all group cursor-pointer"
        >
          <span className="material-symbols-outlined text-3xl group-hover:scale-110 transition-transform">add_circle</span>
          <span className="font-body-md text-body-md font-semibold">เพิ่มสไลด์ใหม่</span>
        </button>
      </div>

      <div className="h-32"></div>

      {/* Sticky Action Footer */}
      <footer className="fixed bottom-0 left-0 right-0 glass-panel border-t border-outline-variant/20 py-6 px-margin-mobile md:px-margin-desktop sticky-footer-shadow z-40 bg-white/80 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto flex flex-col md:flex-row items-center justify-between gap-6 px-4">
          <div className="hidden md:block">
            <p className="font-label-sm text-label-sm text-on-surface-variant flex items-center gap-2 font-semibold">
              <span className="material-symbols-outlined text-primary text-[18px]">info</span>
              เมื่อกดยืนยัน ระบบจะเริ่มสร้างภาพประกอบและไฟล์ PowerPoint อัตโนมัติ
            </p>
          </div>
          <div className="flex items-center gap-4 w-full md:w-auto">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 md:flex-none px-8 py-3.5 rounded-2xl border-2 border-primary text-primary font-bold font-body-md text-body-md hover:bg-primary/5 transition-all duration-200 active:scale-95 cursor-pointer"
            >
              ย้อนกลับไปแก้หัวข้อ
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={slides.length === 0}
              className="flex-1 md:flex-none bg-primary text-white px-10 py-3.5 rounded-2xl font-bold font-body-md text-body-md flex items-center justify-center gap-3 transition-all duration-200 active:scale-95 shadow-lg hover:shadow-primary/20 relative overflow-hidden group cursor-pointer"
            >
              <div className="absolute inset-0 ai-shimmer opacity-20 group-hover:opacity-40 transition-opacity"></div>
              <span className="relative flex items-center gap-2">
                ยืนยันและสร้างสไลด์
                <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>auto_awesome</span>
              </span>
            </button>
          </div>
          <div className="md:hidden">
            <p className="font-label-sm text-label-sm text-on-surface-variant text-center opacity-70 font-semibold">
              ระบบจะเริ่มสร้างไฟล์ PowerPoint ทันที
            </p>
          </div>
        </div>
      </footer>
    </section>
  );
}
