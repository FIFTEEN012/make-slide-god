'use client';

import { useState, useRef, useEffect } from 'react';
import { LANGUAGE_MODELS, DEFAULT_LANGUAGE_MODEL_ID } from '@/lib/models';

interface PromptFormProps {
  onSubmit: (
    prompt: string,
    languageModel: string,
    documentContext?: string,
  ) => void;
  isLoading: boolean;
}

// Minimal inline SVG icons for the minimalist design
function Icon({ name, size = 14 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    chevron_down: <polyline points="6 9 12 15 18 9"/>,
    paperclip: <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></>,
    x: <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    cloud: <path d="M17.5 19A3.5 3.5 0 0 0 21 15.5c0-2.79-2.54-4.5-5-4.5-.48 0-.96.06-1.4.19A6 6 0 0 0 3 13.5c0 3.03 2.47 5.5 5.5 5.5h9z"/>,
    arrow_up: <><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}>
      {paths[name]}
    </svg>
  );
}

export function PromptForm({ onSubmit, isLoading }: PromptFormProps) {
  const [prompt, setPrompt] = useState('');
  const [languageModel, setLanguageModel] = useState(DEFAULT_LANGUAGE_MODEL_ID);
  const [documentContext, setDocumentContext] = useState<string | undefined>(undefined);
  const [uploadedFileName, setUploadedFileName] = useState<string | undefined>(undefined);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | undefined>(undefined);
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);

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

  return (
    <form onSubmit={handleSubmit} className="prs-chat-form-wrapper">
      <div className="prs-chat-input-area">
        {/* Main Textarea */}
        <textarea
          ref={textareaRef}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="บอก AI ว่าต้องการสไลด์แบบไหน..."
          disabled={isLoading}
          rows={2}
          className="prs-chat-textarea"
        />

        {/* Uploaded File Chip inside the text area box */}
        {uploadedFileName && (
          <div className="prs-chat-file-container">
            <div className="prs-chat-file-chip">
              <Icon name="file" size={13} />
              <span className="prs-chat-file-name">{uploadedFileName}</span>
              <button type="button" onClick={clearDocument} className="prs-chat-file-remove" title="ลบไฟล์">
                <Icon name="x" size={11} />
              </button>
            </div>
          </div>
        )}

        {/* Upload Error display */}
        {uploadError && (
          <div className="prs-chat-error-message">
            {uploadError}
          </div>
        )}

        {/* Bottom Control Bar */}
        <div className="prs-chat-bottom-bar">
          {/* Left: Model Selector Pill */}
          <div className="prs-chat-left-actions" ref={dropdownRef}>
            <button
              type="button"
              className={`prs-model-select-pill ${isModelDropdownOpen ? 'active' : ''}`}
              onClick={() => setIsModelDropdownOpen(!isModelDropdownOpen)}
              disabled={isLoading}
            >
              <Icon name="cloud" size={13} />
              <span className="prs-model-select-name">
                {selectedModelObj ? selectedModelObj.name : 'GPT-5.5'}
              </span>
              {selectedModelObj?.badge === 'Best' && (
                <span className="prs-model-select-badge-tag">MAX</span>
              )}
              <Icon name="chevron_down" size={11} />
            </button>

            {/* Custom dropdown list */}
            {isModelDropdownOpen && (
              <div className="prs-model-select-dropdown prs-pop-in">
                {LANGUAGE_MODELS.map((model) => (
                  <button
                    key={model.id}
                    type="button"
                    className={`prs-model-select-item ${languageModel === model.id ? 'selected' : ''}`}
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

          {/* Right: Upload File + Send Slide Button */}
          <div className="prs-chat-right-actions">
            {/* Hidden Input File */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt"
              style={{ display: 'none' }}
              disabled={isLoading || isUploading}
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            />

            {/* Attachment Button */}
            {!uploadedFileName && (
              <button
                type="button"
                className={`prs-chat-attach-btn ${isUploading ? 'loading' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || isUploading}
                title="แนบไฟล์แผนการสอน (.pdf, .docx, .txt)"
              >
                {isUploading ? (
                  <span className="prs-chat-spinner" />
                ) : (
                  <Icon name="paperclip" size={16} />
                )}
              </button>
            )}

            {/* Subtle Character Counter (only visible when typing significant text) */}
            {prompt.length > 50 && (
              <span className={`prs-chat-char-counter ${isOverLimit ? 'over' : ''}`}>
                {prompt.length}/{MAX_CHARS}
              </span>
            )}

            {/* Submit Arrow Circle Button */}
            <button
              type="submit"
              className="prs-chat-submit-btn"
              disabled={isLoading || !prompt.trim() || isOverLimit}
              title="สร้างสไลด์อัตโนมัติ"
            >
              {isLoading ? (
                <span className="prs-chat-spinner-submit" />
              ) : (
                <Icon name="arrow_up" size={16} />
              )}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
