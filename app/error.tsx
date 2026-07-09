'use client';

import { AlertCircle, RotateCcw } from 'lucide-react';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="prs-status-page">
      <section className="prs-status-card" role="alert">
        <div className="prs-status-icon"><AlertCircle aria-hidden="true" /></div>
        <p className="eyebrow">เกิดข้อผิดพลาด</p>
        <h1>หน้านี้ทำงานไม่สำเร็จ</h1>
        <p>ลองโหลดส่วนนี้อีกครั้ง งานที่บันทึกไว้จะยังอยู่เหมือนเดิม</p>
        <button type="button" className="prs-btn prs-btn-primary" onClick={reset}>
          <RotateCcw aria-hidden="true" /> ลองอีกครั้ง
        </button>
      </section>
    </main>
  );
}
