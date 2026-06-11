'use client';

import { useEffect, useState, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { listRecords, deleteRecord } from '@/lib/history';
import type { PresentationRecord } from '@/lib/history';
import { getCloudHistory } from '@/lib/cloud-history';
import type { CloudPresentation } from '@/lib/cloud-history';

function relativeTime(ts: number | string): string {
  const diff = Date.now() - (typeof ts === 'number' ? ts : new Date(ts).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'เมื่อสักครู่';
  if (m < 60) return `${m} นาทีที่แล้ว`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ชั่วโมงที่แล้ว`;
  return `${Math.floor(h / 24)} วันที่แล้ว`;
}

interface PresentationHistoryProps {
  activeId: string | null;
  onSelect: (id: string, isCloud: boolean) => void;
  onNewSession: () => void;
  isOpen: boolean;
  isDesktopClosed?: boolean;
  onDesktopToggle?: () => void;
  onClose: () => void;
  historyVersion?: number;
}

export function PresentationHistory({
  activeId,
  onSelect,
  onNewSession,
  isOpen,
  isDesktopClosed,
  onDesktopToggle,
  onClose,
  historyVersion,
}: PresentationHistoryProps) {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;

  const [localRecords, setLocalRecords] = useState<PresentationRecord[]>([]);
  const [cloudRecords, setCloudRecords] = useState<CloudPresentation[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingCloudId, setDeletingCloudId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      const data = await listRecords();
      setLocalRecords(data);
    } catch {
      // IndexedDB may not be available in SSR or private mode
    }

    if (isLoggedIn) {
      try {
        const cloud = await getCloudHistory();
        setCloudRecords(cloud);
      } catch {
        // Cloud fetch failures are non-fatal
      }
    }
  }, [isLoggedIn]);

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => { if (mounted) loadHistory(); }, [mounted, loadHistory, historyVersion]);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (deletingId) return;
    try {
      await deleteRecord(id);
      setLocalRecords((prev) => prev.filter((r) => r.id !== id));
      if (activeId === id) {
        onNewSession();
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteCloud = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (deletingCloudId) return;
    if (!window.confirm('ลบ presentation นี้จาก cloud? การกระทำนี้ลบสไลด์ คอมเมนต์ และผลควิซทั้งหมดด้วย')) return;
    setDeletingCloudId(id);
    try {
      const res = await fetch(`/api/presentation/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setCloudRecords((prev) => prev.filter((r) => r.id !== id));
        if (activeId === id) {
          onNewSession();
        }
      }
    } finally {
      setDeletingCloudId(null);
    }
  };

  if (!mounted || !isLoggedIn) return null;

  const IcTrash = () => (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6"/>
      <path d="M19 6l-1 14H6L5 6"/>
      <path d="M10 11v6M14 11v6"/>
      <path d="M9 6V4h6v2"/>
    </svg>
  );

  const IcPresentation = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
      <line x1="8" y1="21" x2="16" y2="21"/>
      <line x1="12" y1="17" x2="12" y2="21"/>
    </svg>
  );

  return (
    <>
      {/* Mobile backdrop */}
      <div className={`prs-sidebar-backdrop ${isOpen ? 'open' : ''}`} onClick={onClose} />

      <aside className={`prs-sidebar ${isOpen ? 'open' : ''} ${isDesktopClosed ? 'desktop-closed' : ''}`}>
        <div className="prs-sidebar-header">
          <div className="prs-sidebar-brand-row">
            {!isDesktopClosed && (
              <div className="prs-sidebar-brand">
                <span className="prs-sidebar-brand-text">PRS Slide</span>
              </div>
            )}

            {onDesktopToggle && (
              <button
                type="button"
                onClick={onDesktopToggle}
                className="prs-sidebar-collapse-btn"
                title={isDesktopClosed ? "แสดงแถบเมนู" : "ซ่อนแถบเมนู"}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                  <line x1={isDesktopClosed ? "15" : "9"} y1="3" x2={isDesktopClosed ? "15" : "9"} y2="21"/>
                </svg>
              </button>
            )}
          </div>

          <button
            type="button"
            className="prs-new-session-btn"
            onClick={() => {
              onNewSession();
              onClose();
            }}
            title="สร้างสไลด์ใหม่"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"/>
              <line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            <span>สร้างสไลด์ใหม่</span>
          </button>
        </div>

        <div className="prs-sidebar-scroll">
          {/* Cloud records (synced online history) */}
          {cloudRecords.map((record) => (
            <div
              key={`cloud-${record.id}`}
              role="button"
              tabIndex={0}
              className={`prs-sidebar-item ${activeId === record.id ? 'active' : ''}`}
              title={record.title}
              onClick={() => {
                onSelect(record.id, true);
                onClose();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(record.id, true);
                  onClose();
                }
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', color: activeId === record.id ? 'var(--primary)' : 'var(--sub)', flexShrink: 0 }}>
                <IcPresentation />
              </span>
              <div className="prs-col" style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <span className="prs-sidebar-item-title">{record.title}</span>
                <span className="prs-sidebar-item-meta">
                  <span>{record.slide_count} สไลด์</span>
                  <span>·</span>
                  <span>{relativeTime(record.created_at)}</span>
                  <span>·</span>
                  <span>☁</span>
                </span>
              </div>
              <button
                type="button"
                className="prs-sidebar-item-delete"
                onClick={(e) => handleDeleteCloud(e, record.id)}
                disabled={deletingCloudId === record.id}
                title="ลบสไลด์นี้"
              >
                {deletingCloudId === record.id ? <span className="prs-spinner" style={{ width: 10, height: 10 }} /> : <IcTrash />}
              </button>
            </div>
          ))}

          {/* Local records (fallback / offline backup) */}
          {localRecords.map((record) => (
            <div
              key={`local-${record.id}`}
              role="button"
              tabIndex={0}
              className={`prs-sidebar-item ${activeId === record.id ? 'active' : ''}`}
              title={record.title}
              onClick={() => {
                onSelect(record.id, false);
                onClose();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(record.id, false);
                  onClose();
                }
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', color: activeId === record.id ? 'var(--primary)' : 'var(--sub)', flexShrink: 0 }}>
                <IcPresentation />
              </span>
              <div className="prs-col" style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <span className="prs-sidebar-item-title">{record.title}</span>
                <span className="prs-sidebar-item-meta">
                  <span>{record.slideCount} สไลด์</span>
                  <span>·</span>
                  <span>{relativeTime(record.createdAt)}</span>
                </span>
              </div>
              <button
                type="button"
                className="prs-sidebar-item-delete"
                onClick={(e) => handleDelete(e, record.id)}
                disabled={deletingId === record.id}
                title="ลบสไลด์นี้"
              >
                {deletingId === record.id ? <span className="prs-spinner" style={{ width: 10, height: 10 }} /> : <IcTrash />}
              </button>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}
