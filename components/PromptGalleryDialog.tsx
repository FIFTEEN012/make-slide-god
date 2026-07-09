'use client';

import { useState } from 'react';
import { AppDialog } from '@/components/ui/dialog';

interface PromptTemplate {
  id: string;
  title: string;
  category: string;
  icon: string;
  colorClass: string;
  description: string;
  promptText: string;
}

const TEMPLATES: PromptTemplate[] = [
  {
    id: 'lesson-5e',
    title: 'สร้างสไลด์แผนการสอน 5E',
    category: 'แผนการสอน',
    icon: 'book',
    colorClass: 'color-tertiary',
    description: 'สร้างสไลด์การสอนรูปแบบ 5E เรื่อง [หัวข้อ] สำหรับนักเรียนชั้น [ระดับชั้น]...',
    promptText: 'สร้างสไลด์การสอนรูปแบบ 5E เรื่อง [หัวข้อ] สำหรับนักเรียนชั้น [ระดับชั้น] จำนวน 10 สไลด์ โดยครอบคลุมขั้นกระตุ้นความสนใจ (Engagement), สำรวจและค้นหา (Exploration), อธิบายและลงข้อสรุป (Explanation), ขยายความรู้ (Elaboration), และประเมินผล (Evaluation)',
  },
  {
    id: 'lesson-summary',
    title: 'สไลด์สรุปบทเรียน',
    category: 'สรุปบทเรียน',
    icon: 'summarize',
    colorClass: 'color-secondary',
    description: 'สร้างสไลด์สรุปเรื่อง [หัวข้อ] ใช้ภาษาง่าย เหมาะกับนักเรียน [ระดับชั้น]...',
    promptText: 'สร้างสไลด์สรุปบทเรียนเรื่อง [หัวข้อ] สำหรับทบทวนสั้น ๆ ท้ายคาบเรียน ใช้ภาษาที่กระชับ เข้าใจง่าย มีตัวอย่างประกอบอธิบายหลักการสำคัญที่เด็กจำได้ง่าย',
  },
  {
    id: 'classroom-activity',
    title: 'กิจกรรมในห้องเรียน',
    category: 'กิจกรรมในห้องเรียน',
    icon: 'local_activity',
    colorClass: 'color-primary',
    description: 'ออกแบบสไลด์กิจกรรมเรื่อง [หัวข้อ] ให้มีขั้นตอนการทำกิจกรรม ใบงานสั้น ๆ...',
    promptText: 'ออกแบบกิจกรรมในห้องเรียนเรื่อง [หัวข้อ] โดยแบ่งออกเป็นขั้นตอนการดำเนินกิจกรรม ใบงานสั้น ๆ คำถามชวนคิด และการจับกลุ่มอภิปรายเพื่อให้ทุกคนมีส่วนร่วม',
  },
  {
    id: 'science-project',
    title: 'โครงงานวิทยาศาสตร์',
    category: 'โครงงานวิทยาศาสตร์',
    icon: 'science',
    colorClass: 'color-mint',
    description: 'สร้างสไลด์โครงงานวิทยาศาสตร์เรื่อง [หัวข้อ] มีที่มา คำถามวิจัย สมมติฐาน...',
    promptText: 'สร้างสไลด์แนะนำแนวทางโครงงานวิทยาศาสตร์เรื่อง [หัวข้อ] ครอบคลุม: ที่มาและความสำคัญ, วัตถุประสงค์, สมมติฐาน, ตัวแปรที่ศึกษา, วิธีดำเนินการทดลองอย่างย่อ และผลที่คาดว่าจะได้รับ',
  },
  {
    id: 'exam-review',
    title: 'ทบทวนก่อนสอบ',
    category: 'ทบทวนก่อนสอบ',
    icon: 'quiz',
    colorClass: 'color-tertiary',
    description: 'สร้างสไลด์สำหรับใช้ติวทบทวนก่อนสอบวิชา [หัวข้อ] สรุปจุดสำคัญ...',
    promptText: 'สร้างสไลด์สำหรับใช้ติวทบทวนก่อนสอบวิชา [ระบุวิชา/หัวข้อ] โดยสรุปหัวข้อหลักที่จะออกสอบ พร้อมเฉลยแนวข้อสอบหรือประเด็นที่มักจะโดนหลอกบ่อย ๆ',
  },
  {
    id: 'school-project',
    title: 'โครงการโรงเรียน',
    category: 'โครงการโรงเรียน',
    icon: 'present_to_all',
    colorClass: 'color-secondary',
    description: 'เขียนสไลด์เสนอโครงการหรือแผนงานโรงเรียนเรื่อง [ระบุชื่อโครงการ]...',
    promptText: 'เขียนสไลด์เสนอโครงการหรือแผนงานโรงเรียนเรื่อง [ระบุชื่อโครงการ] บอกถึงเป้าหมาย ผู้รับผิดชอบ ขั้นตอนการทำงาน ระยะเวลาดำเนินงาน งบประมาณ และตัวชี้วัดความสำเร็จ',
  },
];

const CATEGORIES = [
  'ทั้งหมด',
  'แผนการสอน',
  'สรุปบทเรียน',
  'กิจกรรมในห้องเรียน',
  'โครงงานวิทยาศาสตร์',
  'ทบทวนก่อนสอบ',
  'โครงการโรงเรียน',
];

interface PromptGalleryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (promptText: string) => void;
}

export function PromptGalleryDialog({
  open,
  onOpenChange,
  onSelect,
}: PromptGalleryDialogProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ทั้งหมด');

  const filteredTemplates = TEMPLATES.filter((template) => {
    const matchesSearch =
      template.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      template.promptText.toLowerCase().includes(searchQuery.toLowerCase()) ||
      template.category.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory =
      selectedCategory === 'ทั้งหมด' || template.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const handleSelectTemplate = (templateText: string) => {
    onSelect(templateText);
    onOpenChange(false);
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title="เลือก Prompt สำเร็จรูป"
      description="เลือกตัวอย่างที่เหมาะกับงานของคุณ แล้วนำไปปรับใช้เพื่อสร้างสไลด์ได้ทันที"
      className="prs-gallery-dialog"
      viewportClassName="prs-settings-viewport"
      showClose={true}
    >
      <div className="prs-gallery-shell">
        <div className="prs-gallery-badge">
          <span className="material-symbols-outlined" aria-hidden="true">auto_stories</span>
          คลังพรออมต์
        </div>

        <div className="prs-gallery-search-filter">
          {/* Search bar */}
          <div className="prs-gallery-search-bar">
            <span className="material-symbols-outlined" aria-hidden="true">search</span>
            <input
              type="text"
              placeholder="ค้นหา prompt เช่น แผนการสอน, สรุปบทเรียน..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="ค้นหาพรออมต์"
            />
          </div>

          {/* Categories */}
          <div className="prs-gallery-chips" role="tablist" aria-label="หมวดหมู่พรออมต์">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                className={`prs-gallery-chip ${
                  selectedCategory === category ? 'is-active' : ''
                }`}
                role="tab"
                aria-selected={selectedCategory === category}
                onClick={() => setSelectedCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        {/* Templates list */}
        <div className="prs-gallery-content">
          {filteredTemplates.length > 0 ? (
            <div className="prs-gallery-grid">
              {filteredTemplates.map((template) => (
                <div key={template.id} className="prs-gallery-card">
                  <div className="prs-gallery-card-header">
                    <div className={`prs-gallery-card-icon ${template.colorClass}`}>
                      <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }} aria-hidden="true">
                        {template.icon}
                      </span>
                    </div>
                    <span className="prs-gallery-card-tag">{template.category}</span>
                  </div>
                  <h3>{template.title}</h3>
                  <div className="prs-gallery-card-body">
                    <p>{template.description}</p>
                  </div>
                  <button
                    type="button"
                    className="prs-gallery-card-btn"
                    onClick={() => handleSelectTemplate(template.promptText)}
                  >
                    <span>ใช้ Prompt นี้</span>
                    <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-on-surface-variant/60">
              <span className="material-symbols-outlined text-4xl mb-2" aria-hidden="true">search_off</span>
              <p className="text-sm">ไม่พบเทมเพลตพรออมต์ที่ค้นหา</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="prs-gallery-footer">
          <div className="prs-gallery-footer-info">
            <span className="material-symbols-outlined" aria-hidden="true">info</span>
            <span>เลือกเทมเพลตแล้วสามารถแก้ไขรายละเอียดหัวข้อเพิ่มเติมได้</span>
          </div>
          <button
            type="button"
            className="prs-gallery-footer-btn"
            onClick={() => onOpenChange(false)}
          >
            ปิด
          </button>
        </div>
      </div>
    </AppDialog>
  );
}
