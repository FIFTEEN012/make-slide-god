'use client';

import { useState, useRef, useEffect } from 'react';
import { LANGUAGE_MODELS, DEFAULT_LANGUAGE_MODEL_ID } from '@/lib/models';
import { PromptGalleryDialog } from './PromptGalleryDialog';

interface PromptFormProps {
  onSubmit: (
    prompt: string,
    languageModel: string,
    documentContext?: string,
  ) => void;
  isLoading: boolean;
  promptValue?: string;
  setPromptValue?: (val: string) => void;
}


export function PromptForm({ onSubmit, isLoading, promptValue, setPromptValue }: PromptFormProps) {
  const [localPrompt, setLocalPrompt] = useState('');
  const prompt = promptValue !== undefined ? promptValue : localPrompt;
  const setPrompt = setPromptValue !== undefined ? setPromptValue : setLocalPrompt;
  const [languageModel, setLanguageModel] = useState(DEFAULT_LANGUAGE_MODEL_ID);
  const [documentContext, setDocumentContext] = useState<string | undefined>(undefined);
  const [uploadedFileName, setUploadedFileName] = useState<string | undefined>(undefined);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | undefined>(undefined);
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const MAX_CHARS = 10000;
  const isOverLimit = prompt.length > MAX_CHARS;

  // Click outside to close custom model dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsModelDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Auto-resize textarea heights
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 240)}px`;
  }, [prompt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isLoading || isOverLimit) return;

    onSubmit(trimmed, languageModel, documentContext);
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setUploadError(undefined);
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/parse-document', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) {
        setUploadError(data.error ?? 'ไม่สามารถอ่านไฟล์ได้');
        return;
      }
      setDocumentContext(data.text);
      setUploadedFileName(data.fileName);
    } catch {
      setUploadError('เกิดข้อผิดพลาดในการอัพโหลด');
    } finally {
      setIsUploading(false);
    }
  };

  const clearDocument = () => {
    setDocumentContext(undefined);
    setUploadedFileName(undefined);
    setUploadError(undefined);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const selectedModelObj = LANGUAGE_MODELS.find((m) => m.id === languageModel);

  const applyQuickExample = (examplePrompt: string) => {
    if (isLoading) return;
    setPrompt(examplePrompt);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  return (
    <form onSubmit={handleSubmit} className="w-full prs-glass rounded-3xl p-8 md:p-6 shadow-xl border border-outline-variant/20 flex flex-col gap-4">
      <div className="flex items-center gap-2 px-2">
        <span className="material-symbols-outlined text-primary" style={{ fontVariationSettings: "'FILL' 1, 'wght' 600" }}>chat_bubble</span>
        <span className="font-label-sm text-label-sm text-on-surface-variant font-bold">ใส่หัวข้อที่คุณต้องการสอนในวันนี้</span>
      </div>

      <div className="relative">
        <textarea
          ref={textareaRef}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="ตัวอย่าง: ระบบสุริยะจักรวาล สำหรับชั้นประถมศึกษาปีที่ 4..."
          disabled={isLoading}
          rows={4}
          className="w-full bg-surface-container-low border-none rounded-2xl p-6 pb-20 text-body-lg placeholder:text-on-surface-variant/40 focus:ring-2 focus:ring-primary/20 min-h-[130px] resize-none focus:outline-none"
          aria-label="บอก AI ว่าต้องการสไลด์แบบไหน"
        />

        {/* Absolute positioned control bar inside the bottom of the textarea container */}
        <div className="absolute bottom-3 left-4 right-4 flex justify-between items-center">
          {/* Left: Model Selector Dropdown */}
          <div className="flex items-center gap-2" ref={dropdownRef}>
            <button
              type="button"
              className={`prs-model-select-pill ${isModelDropdownOpen ? 'active' : ''}`}
              onClick={() => setIsModelDropdownOpen(!isModelDropdownOpen)}
              disabled={isLoading}
              aria-haspopup="listbox"
              aria-expanded={isModelDropdownOpen}
              aria-controls="language-model-options"
              aria-label="เลือกโมเดลภาษา"
            >
              <span className="material-symbols-outlined text-[15px]">cloud</span>
              <span className="prs-model-select-name">
                {selectedModelObj ? selectedModelObj.name : 'GPT-5.5'}
              </span>
              {selectedModelObj?.badge === 'Best' && (
                <span className="prs-model-select-badge-tag">MAX</span>
              )}
              <span className="material-symbols-outlined text-[13px]">keyboard_arrow_down</span>
            </button>

            {isModelDropdownOpen && (
              <div id="language-model-options" className="prs-model-select-dropdown prs-pop-in" role="listbox" aria-label="โมเดลภาษา">
                {LANGUAGE_MODELS.map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    className={`prs-model-select-item ${languageModel === model.id ? 'selected' : ''}`}
                    role="option"
                    aria-selected={languageModel === model.id}
                    onClick={() => {
                      setLanguageModel(model.id);
                      setIsModelDropdownOpen(false);
                    }}
                  >
                    <div className="prs-model-select-item-title">
                      <span className="name">{model.name}</span>
                      {model.badge && (
                        <span className={`badge-tag ${model.badge.toLowerCase()}`}>
                          {model.badge}
                        </span>
                      )}
                    </div>
                    <span className="desc">{model.description}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: File Upload Indicator + Char Counter + Submit Button */}
          <div className="flex items-center gap-2 md:gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt"
              style={{ display: 'none' }}
              disabled={isLoading || isUploading}
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            />

            {!uploadedFileName && (
              <button
                type="button"
                className={`prs-chat-attach-btn ${isUploading ? 'loading' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || isUploading}
                aria-label="แนบไฟล์แผนการสอน"
                title="แนบไฟล์แผนการสอน (.pdf, .docx, .txt)"
              >
                {isUploading ? (
                  <span className="prs-chat-spinner" />
                ) : (
                  <span className="material-symbols-outlined text-[20px]">attach_file</span>
                )}
              </button>
            )}

            {prompt.length > 0 && (
              <span className={`prs-chat-char-counter text-xs text-on-surface-variant/40 ${isOverLimit ? 'over' : ''}`}>
                {prompt.length}/{MAX_CHARS}
              </span>
            )}

            <button
              type="submit"
              className="bg-primary text-white px-5 py-2.5 md:px-7 md:py-3 rounded-xl font-bold text-body-md flex items-center gap-2 hover:opacity-90 transition-all active:scale-95 shadow-lg disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
              disabled={isLoading || !prompt.trim() || isOverLimit}
              aria-label="สร้างสไลด์ด้วย AI"
            >
              {isLoading ? (
                <>
                  <span className="prs-chat-spinner-submit" />
                  <span>กำลังสร้าง...</span>
                </>
              ) : (
                <>
                  <span>สร้างสไลด์ด้วย AI</span>
                  <span className="material-symbols-outlined text-[18px]">send</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {uploadedFileName && (
        <div className="px-2 flex flex-wrap gap-2">
          <div className="prs-chat-file-chip">
            <span className="material-symbols-outlined text-[15px]">description</span>
            <span className="prs-chat-file-name">{uploadedFileName}</span>
            <button type="button" onClick={clearDocument} className="prs-chat-file-remove" aria-label="ลบไฟล์แนบ" title="ลบไฟล์">
              <span className="material-symbols-outlined text-[13px]">close</span>
            </button>
          </div>
        </div>
      )}

      {uploadError && (
        <div className="px-2 prs-chat-error-message text-sm text-error" role="alert">
          {uploadError}
        </div>
      )}

      {/* Examples list below */}
      <div className="flex flex-wrap items-center gap-2 px-2 text-label-sm mt-1">
        <button
          type="button"
          className="inline-flex items-center gap-1.5 px-3 py-1 font-bold rounded-lg transition-colors cursor-pointer mr-2 shadow-sm hover:opacity-90"
          style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          onClick={() => setIsGalleryOpen(true)}
          disabled={isLoading}
        >
          <span className="material-symbols-outlined text-[15px]" style={{ fontVariationSettings: "'FILL' 1" }}>auto_stories</span>
          เลือกจากคลังพรออมต์
        </button>
        <span className="text-on-surface-variant/60 font-semibold">หรือลองตัวอย่าง:</span>
        <button
          type="button"
          className="text-primary hover:underline font-bold cursor-pointer"
          onClick={() => applyQuickExample('ประวัติศาสตร์กรุงศรีอยุธยา สำหรับชั้นมัธยมศึกษาปีที่ 1 จำนวน 10 สไลด์')}
          disabled={isLoading}
        >
          ประวัติศาสตร์กรุงศรีอยุธยา
        </button>
        <span className="text-on-surface-variant/30">•</span>
        <button
          type="button"
          className="text-primary hover:underline font-bold cursor-pointer"
          onClick={() => applyQuickExample('การทำอาหารไทยแบบง่าย สำหรับชั้นมัธยมศึกษาปีที่ 2 จำนวน 8 สไลด์')}
          disabled={isLoading}
        >
          การทำอาหารไทยแบบง่าย
        </button>
        <span className="text-on-surface-variant/30">•</span>
        <button
          type="button"
          className="text-primary hover:underline font-bold cursor-pointer"
          onClick={() => applyQuickExample('วงจรชีวิตของกบ สำหรับชั้นประถมศึกษาปีที่ 3 จำนวน 6 สไลด์')}
          disabled={isLoading}
        >
          วงจรชีวิตของกบ
        </button>
      </div>
      {isGalleryOpen && (
        <PromptGalleryDialog
          open={isGalleryOpen}
          onOpenChange={setIsGalleryOpen}
          onSelect={(selectedPrompt) => setPrompt(selectedPrompt)}
        />
      )}
    </form>
  );
}
