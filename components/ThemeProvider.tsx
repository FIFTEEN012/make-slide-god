'use client';

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';

export type ThemeMode = 'light' | 'dusk';

interface ThemeContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'prs-theme';
const ThemeContext = createContext<ThemeContextValue | null>(null);
const themeListeners = new Set<() => void>();

function getTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const savedTheme = window.localStorage.getItem(STORAGE_KEY);
  if (savedTheme === 'light' || savedTheme === 'dusk') return savedTheme;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dusk' : 'light';
}

function applyTheme(theme: ThemeMode) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme === 'dusk' ? 'dark' : 'light';
}

function subscribeToTheme(listener: () => void) {
  themeListeners.add(listener);
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const handleSystemTheme = () => {
    if (window.localStorage.getItem(STORAGE_KEY)) return;
    applyTheme(getTheme());
    listener();
  };
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    applyTheme(getTheme());
    listener();
  };
  media.addEventListener('change', handleSystemTheme);
  window.addEventListener('storage', handleStorage);
  return () => {
    themeListeners.delete(listener);
    media.removeEventListener('change', handleSystemTheme);
    window.removeEventListener('storage', handleStorage);
  };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore<ThemeMode>(subscribeToTheme, getTheme, () => 'light');

  const toggleTheme = useCallback(() => {
    const nextTheme = getTheme() === 'dusk' ? 'light' : 'dusk';
    window.localStorage.setItem(STORAGE_KEY, nextTheme);
    applyTheme(nextTheme);
    themeListeners.forEach((listener) => listener());
  }, []);

  const value = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}
