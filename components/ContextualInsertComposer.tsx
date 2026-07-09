'use client';

import { useEffect, useRef, useState } from 'react';

const MAX_PROMPT_LENGTH = 500;

interface ContextualInsertComposerProps {
  insertAfterSlideNumber: number;
  initialPrompt?: string;
  isGenerating?: boolean;
  error?: string;
  onSubmit: (prompt: string) => void;
  onCancel: () => void;
}

export function ContextualInsertComposer({
  insertAfterSlideNumber,
  initialPrompt = '',
  isGenerating = false,
  error,
  onSubmit,
  onCancel,
}: ContextualInsertComposerProps) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const trimmed = prompt.trim();
  const positionLabel = insertAfterSlideNumber === 0
    ? 'ก่อนสไลด์แรก'
    : `หลังสไลด์ ${insertAfterSlideNumber}`;

  return (
    <form
      className="prs-insert-composer"
      onSubmit={(event) => {
        event.preventDefault();
        if (!trimmed || isGenerating || prompt.length > MAX_PROMPT_LENGTH) return;
        onSubmit(trimmed);
      }}
    >
      <div className="prs-insert-composer-heading">สร้างสไลด์ใหม่ {positionLabel}</div>
      <textarea
        ref={textareaRef}
        aria-label="คำสั่งสำหรับสไลด์ใหม่"
        value={prompt}
        maxLength={MAX_PROMPT_LENGTH}
        rows={3}
        disabled={isGenerating}
        placeholder="เช่น เพิ่มตัวอย่างจริงที่เชื่อมสองหัวข้อนี้"
        onChange={(event) => setPrompt(event.target.value)}
      />
      <div className="prs-insert-composer-meta">
        <span className={prompt.length >= 450 ? 'is-near-limit' : ''}>
          {prompt.length}/{MAX_PROMPT_LENGTH}
        </span>
        {error && <span className="prs-insert-error" role="alert">{error}</span>}
      </div>
      {isGenerating && (
        <div className="prs-insert-loading" role="status">
          <span className="prs-spinner" /> กำลังคิดและออกแบบสไลด์
        </div>
      )}
      <div className="prs-insert-composer-actions">
        <button type="button" className="prs-btn prs-btn-ghost prs-btn-sm" onClick={onCancel} disabled={isGenerating}>
          ยกเลิก
        </button>
        <button type="submit" className="prs-btn prs-btn-primary prs-btn-sm" disabled={!trimmed || isGenerating}>
          คิดและออกแบบ
        </button>
      </div>
    </form>
  );
}
