export interface LanguageModelOption {
  id: string;
  name: string;
  description: string;
  badge: string;
}

export interface ImageModelOption {
  id: string;
  name: string;
}

export interface ImageQualityOption {
  id: string;
  name: string;
  costRange: string;
  priceUsd: number;
}

export interface SlideCountOption {
  count: number | 'auto';
  label: string;
  description: string;
}

export const DEFAULT_LANGUAGE_MODEL_ID = 'gpt-5.5';
export const DEFAULT_IMAGE_MODEL_ID = 'gpt-image-2';

export const LANGUAGE_MODELS: LanguageModelOption[] = [
  {
    id: 'gpt-5.5',
    name: 'GPT-5.5',
    description: 'ดีที่สุด สำหรับการวางแผนและสร้างเนื้อหา',
    badge: 'Best',
  },
  {
    id: 'gpt-4.1',
    name: 'GPT-4.1',
    description: 'คุณภาพสูง เหมาะกับการวางแผนเนื้อหา',
    badge: 'Recommended',
  },
  {
    id: 'gpt-4o',
    name: 'GPT-4o',
    description: 'รวดเร็วและคุ้มค่า',
    badge: 'Fast',
  },
  {
    id: 'gpt-4o-mini',
    name: 'GPT-4o mini',
    description: 'ประหยัดค่าใช้จ่ายที่สุด',
    badge: 'Budget',
  },
];

export const IMAGE_MODELS: ImageModelOption[] = [
  { id: 'gpt-image-2', name: 'GPT Image 2' },
  { id: 'gpt-image-1', name: 'GPT Image 1' },
];

export const IMAGE_QUALITIES: ImageQualityOption[] = [
  { id: 'low',    name: 'Low (ประหยัด)',     costRange: '3–5 บาท/ชุด',    priceUsd: 0.005 },
  { id: 'medium', name: 'Medium (สมดุล)',    costRange: '20–30 บาท/ชุด',  priceUsd: 0.041 },
  { id: 'high',   name: 'High (คุณภาพสูง)', costRange: '80–100 บาท/ชุด', priceUsd: 0.165 },
];

export const SLIDE_COUNT_OPTIONS: SlideCountOption[] = [
  { count: 'auto', label: 'Auto (AI เลือก)', description: 'ให้ AI กำหนดเอง' },
  { count: 5,      label: '5 สไลด์',         description: 'สั้น กระชับ' },
  { count: 8,      label: '8 สไลด์',         description: 'เนื้อหาพื้นฐาน' },
  { count: 10,     label: '10 สไลด์',        description: 'มาตรฐาน' },
  { count: 12,     label: '12 สไลด์',        description: 'ครอบคลุม' },
  { count: 15,     label: '15 สไลด์',        description: 'ละเอียด' },
  { count: 20,     label: '20 สไลด์',        description: 'ละเอียดสุด' },
];

// Valid id sets — used for server-side validation
export const VALID_LANGUAGE_MODEL_IDS = LANGUAGE_MODELS.map((m) => m.id);
export const VALID_IMAGE_MODEL_IDS    = IMAGE_MODELS.map((m) => m.id);
export const VALID_IMAGE_QUALITY_IDS  = IMAGE_QUALITIES.map((q) => q.id);
export const VALID_SLIDE_COUNTS       = SLIDE_COUNT_OPTIONS.map((s) => s.count);
