'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeProvider';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const nextThemeLabel = theme === 'dusk' ? 'โหมดสว่าง' : 'โหมดมืด';

  return (
    <button
      type="button"
      className={`prs-icon-btn ${className}`.trim()}
      onClick={toggleTheme}
      aria-label="สลับธีมสี"
      title={`เปลี่ยนเป็น${nextThemeLabel}`}
    >
      {theme === 'dusk' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
    </button>
  );
}
