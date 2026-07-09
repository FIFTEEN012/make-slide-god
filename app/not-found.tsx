import Link from 'next/link';
import { ArrowLeft, FileQuestion } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="prs-status-page">
      <section className="prs-status-card">
        <div className="prs-status-icon"><FileQuestion aria-hidden="true" /></div>
        <p className="eyebrow">404 / ไม่พบหน้า</p>
        <h1>ลิงก์นี้ไม่มีอยู่แล้ว</h1>
        <p>ตรวจสอบลิงก์อีกครั้ง หรือกลับไปสร้างและจัดการงานนำเสนอของคุณ</p>
        <Link className="prs-btn prs-btn-primary" href="/">
          <ArrowLeft aria-hidden="true" /> กลับหน้าหลัก
        </Link>
      </section>
    </main>
  );
}
