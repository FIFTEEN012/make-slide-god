'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { listRecords, deleteRecord } from '@/lib/history';
import type { PresentationRecord } from '@/lib/history';
import { getCloudHistory } from '@/lib/cloud-history';
import type { CloudPresentation } from '@/lib/cloud-history';

function relativeTime(ts: number | string): string {
  const diff = Date.now() - (typeof ts === 'number' ? ts : new Date(ts).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'เมื่อสักครู่';
  if (m < 60) return `${m} ชม. ที่แล้ว`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ชม. ที่แล้ว`;
  return `${Math.floor(h / 24)} วันที่แล้ว`;
}

function getIconForTitle(title: string): string {
  const t = title.toLowerCase();
  if (t.includes('วิทย์') || t.includes('เคมี') || t.includes('ฟิสิกส์') || t.includes('ชีว') || t.includes('science')) {
    return 'science';
  }
  if (t.includes('คณิต') || t.includes('คำนวณ') || t.includes('math')) {
    return 'calculate';
  }
  if (t.includes('ไทย') || t.includes('ภาษา') || t.includes('วรรณคดี') || t.includes('นิราศ')) {
    return 'school';
  }
  if (t.includes('ประวัติ') || t.includes('สุโขทัย') || t.includes('อยุธยา') || t.includes('สังคม') || t.includes('history')) {
    return 'menu_book'; // Matches standard design or history
  }
  return 'menu_book';
}

interface PresentationHistoryProps {
  activeId: string | null;
  onSelect: (id: string, isCloud: boolean) => void;
  onNewSession: () => void;
  isOpen: boolean;
  isDesktopClosed?: boolean;
  onDesktopToggle?: () => void;
  onSettingsOpen?: () => void;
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
  onSettingsOpen,
  onClose,
  historyVersion,
}: PresentationHistoryProps) {
  const { data: session } = useSession();
  const isLoggedIn = !!session?.user;
  const isCollapsed = !!isDesktopClosed;

  const [localRecords, setLocalRecords] = useState<PresentationRecord[]>([]);
  const [cloudRecords, setCloudRecords] = useState<CloudPresentation[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingCloudId, setDeletingCloudId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      try {
        const data = await listRecords();
        if (!cancelled) {
          setLocalRecords(data);
        }
      } catch {
        // IndexedDB may not be available in SSR or private mode
      }

      if (!isLoggedIn) {
        if (!cancelled) {
          setCloudRecords([]);
        }
        return;
      }

      try {
        const cloud = await getCloudHistory();
        if (!cancelled) {
          setCloudRecords(cloud);
        }
      } catch {
        // Cloud fetch failures are non-fatal
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, historyVersion]);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (deletingId) return;
    setDeletingId(id);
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

  return (
    <>
      {/* Mobile Sidebar Overlay */}
      <button
        type="button"
        className={`fixed inset-0 bg-black/40 z-[60] md:hidden ${isOpen ? 'block' : 'hidden'}`}
        onClick={onClose}
        aria-label="ปิดประวัติการนำเสนอ"
      />

      {/* Sidebar Navigation */}
      <aside
        className={`fixed md:sticky left-0 top-[var(--prs-topbar-height)] z-[70] h-[calc(100vh-var(--prs-topbar-height))] flex-col bg-surface-container-lowest border-r border-outline-variant/30 transition-[width] duration-300 ${
          isCollapsed ? 'w-[88px]' : 'w-[300px]'
        } ${isOpen ? 'flex' : 'hidden md:flex'}`}
        aria-label="ประวัติงานนำเสนอ"
      >
        {/* Header Section */}
        <div className="p-6 pb-4 flex items-center justify-between">
          <div className={`flex items-center gap-3 overflow-hidden transition-opacity duration-200 ${
            isCollapsed ? 'opacity-0 w-0 pointer-events-none' : 'opacity-100'
          }`}>
            <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shrink-0 text-white">
              <span className="material-symbols-outlined text-white text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                present_to_all
              </span>
            </div>
            <div className="flex flex-col whitespace-nowrap text-left">
              <h1 className="font-bold text-lg text-primary tracking-tight leading-tight">PRS Slide</h1>
              <span className="text-[11px] text-on-surface-variant/70 font-semibold">ประวัติสไลด์ของคุณ</span>
            </div>
          </div>
          {/* Toggle Button */}
          {onDesktopToggle && (
            <button
              type="button"
              onClick={onDesktopToggle}
              className="p-2 hover:bg-surface-container rounded-full transition-colors text-on-surface-variant active:scale-95 cursor-pointer shrink-0"
              title={isCollapsed ? "แสดงแถบเมนู" : "ซ่อนแถบเมนู"}
              aria-label={isCollapsed ? "แสดงแถบเมนู" : "ซ่อนแถบเมนู"}
            >
              <span className="material-symbols-outlined">{isCollapsed ? 'menu' : 'menu_open'}</span>
            </button>
          )}
        </div>

        {/* CTA Section */}
        <div className="px-4 mb-6 shrink-0">
          <button
            type="button"
            className="w-full h-14 bg-primary text-white rounded-2xl flex items-center justify-center gap-3 shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all duration-200 active:scale-[0.98] cursor-pointer"
            onClick={() => {
              onNewSession();
              onClose();
            }}
          >
            <span className="material-symbols-outlined font-bold">add</span>
            {!isCollapsed && (
              <span className="font-bold text-sm whitespace-nowrap">สร้างสไลด์ใหม่</span>
            )}
          </button>
        </div>

        {/* Content Area (Scrollable) */}
        <div className="flex-1 overflow-y-auto scroll-hide px-2">
          {/* Section: Cloud Storage */}
          {cloudRecords.length > 0 && (
            <div className="mb-6">
              {!isCollapsed && (
                <div className="px-4 py-2 flex items-center justify-between text-left">
                  <h2 className="text-[11px] font-bold text-on-surface-variant/50 uppercase tracking-widest">บันทึกบน Cloud</h2>
                  <span className="material-symbols-outlined text-[18px] text-primary/50">cloud_done</span>
                </div>
              )}
              <div className="space-y-1">
                {cloudRecords.map((record) => {
                  const isActive = activeId === record.id;
                  return (
                    <div
                      key={`cloud-${record.id}`}
                      className={`relative group/card mx-2 px-3 py-3 rounded-xl flex items-center gap-3 cursor-pointer transition-all border ${
                        isActive
                          ? 'bg-primary/5 border-primary/10 active-pill'
                          : 'bg-transparent border-transparent hover:bg-surface-container-low'
                      }`}
                      onClick={() => {
                        onSelect(record.id, true);
                        onClose();
                      }}
                    >
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 shadow-sm ${
                        isActive ? 'bg-white text-primary' : 'bg-surface-container-high text-on-surface-variant'
                      }`}>
                        <span className="material-symbols-outlined text-[20px]">
                          {getIconForTitle(record.title)}
                        </span>
                      </div>
                      {!isCollapsed && (
                        <div className="flex-1 min-w-0 text-left">
                          <p className={`text-sm truncate font-semibold ${isActive ? 'text-primary' : 'text-on-surface'}`}>
                            {record.title}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[11px] font-medium text-on-surface-variant/60">
                              {record.slide_count} สไลด์ · {relativeTime(record.created_at)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[9px] font-bold uppercase shrink-0">
                              Cloud
                            </span>
                          </div>
                        </div>
                      )}
                      {!isCollapsed && (
                        <button
                          type="button"
                          className="p-1.5 hover:bg-error/10 hover:text-error text-on-surface-variant/30 rounded-lg transition-colors opacity-0 group-hover/card:opacity-100 cursor-pointer shrink-0"
                          onClick={(e) => handleDeleteCloud(e, record.id)}
                          disabled={deletingCloudId === record.id}
                          title="ลบสไลด์นี้"
                        >
                          {deletingCloudId === record.id ? (
                            <span className="prs-spinner animate-spin block w-4 h-4 border-2 border-primary border-t-transparent rounded-full" />
                          ) : (
                            <span className="material-symbols-outlined text-[20px]">delete</span>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Section: Local Storage */}
          {localRecords.length > 0 && (
            <div className="mb-6">
              {!isCollapsed && (
                <div className="px-4 py-2 flex items-center justify-between text-left">
                  <h2 className="text-[11px] font-bold text-on-surface-variant/50 uppercase tracking-widest">บันทึกในเครื่อง</h2>
                  <span className="material-symbols-outlined text-[18px] text-on-surface-variant/50">laptop_mac</span>
                </div>
              )}
              <div className="space-y-1">
                {localRecords
                  .filter((localRec) => {
                    if (!isLoggedIn) return true;
                    const clean = (s: string) => s.trim().toLowerCase().normalize('NFC').replace(/\u0e40\u0e40/g, '\u0e41');
                    const localCleanTitle = clean(localRec.title);
                    return !cloudRecords.some((cloudRec) =>
                      cloudRec.id === localRec.id || clean(cloudRec.title) === localCleanTitle
                    );
                  })
                  .map((record) => {
                    const isActive = activeId === record.id;
                    return (
                      <div
                        key={`local-${record.id}`}
                        className={`relative group/card mx-2 px-3 py-3 rounded-xl flex items-center gap-3 cursor-pointer transition-all border ${
                          isActive
                            ? 'bg-primary/5 border-primary/10 active-pill'
                            : 'bg-transparent border-transparent hover:bg-surface-container-low'
                        }`}
                        onClick={() => {
                          onSelect(record.id, false);
                          onClose();
                        }}
                      >
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 shadow-sm ${
                          isActive ? 'bg-white text-primary' : 'bg-surface-container-high text-on-surface-variant'
                        }`}>
                          <span className="material-symbols-outlined text-[20px]">
                            {getIconForTitle(record.title)}
                          </span>
                        </div>
                        {!isCollapsed && (
                          <div className="flex-1 min-w-0 text-left">
                            <p className={`text-sm truncate font-semibold ${isActive ? 'text-primary' : 'text-on-surface'}`}>
                              {record.title}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[11px] font-medium text-on-surface-variant/60">
                                {record.slideCount} สไลด์ · {relativeTime(record.createdAt)}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-surface-variant text-on-surface-variant text-[9px] font-bold uppercase shrink-0">
                                Local
                              </span>
                            </div>
                          </div>
                        )}
                        {!isCollapsed && (
                          <button
                            type="button"
                            className="p-1.5 hover:bg-error/10 hover:text-error text-on-surface-variant/30 rounded-lg transition-colors opacity-0 group-hover/card:opacity-100 cursor-pointer shrink-0"
                            onClick={(e) => handleDelete(e, record.id)}
                            disabled={deletingId === record.id}
                            title="ลบสไลด์นี้"
                          >
                            {deletingId === record.id ? (
                              <span className="prs-spinner animate-spin block w-4 h-4 border-2 border-primary border-t-transparent rounded-full" />
                            ) : (
                              <span className="material-symbols-outlined text-[20px]">delete</span>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Empty State */}
          {cloudRecords.length === 0 && localRecords.length === 0 && (
            <div className="px-6 py-12 flex flex-col items-center text-center opacity-60">
              <div className="w-16 h-16 bg-surface-container rounded-full flex items-center justify-center mb-4">
                <span className="material-symbols-outlined text-on-surface-variant text-[32px]">draft_orders</span>
              </div>
              <p className="text-sm font-bold text-on-surface">ยังไม่มีประวัติสไลด์</p>
              {!isCollapsed && (
                <p className="text-xs text-on-surface-variant mt-1">เริ่มสร้างสื่อการสอนที่น่าสนใจด้วย AI ของเราเลยวันนี้</p>
              )}
            </div>
          )}
        </div>

        {/* Footer Settings Area */}
        <div className="p-4 border-t border-outline-variant/20 bg-surface-container-lowest shrink-0">
          {!isCollapsed && (
            <div className="flex items-center gap-4 px-3 py-3 bg-secondary-container/10 rounded-2xl border border-secondary/10 mb-4 text-left">
              <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 border-2 border-white shadow-sm">
                {isLoggedIn && session?.user?.image ? (
                  <img className="w-full h-full object-cover" src={session.user.image} alt={session.user.name ?? 'User Profile'} />
                ) : (
                  <div className="w-full h-full bg-primary/10 flex items-center justify-center text-primary">
                    <span className="material-symbols-outlined text-[24px]">person</span>
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-primary truncate">
                  {isLoggedIn ? (session?.user?.name ?? 'คุณครูผู้สอน') : 'คุณครูผู้สอน'}
                </p>
                <p className="text-[10px] text-on-surface-variant/70 font-semibold">Premium Plan User</p>
              </div>
            </div>
          )}
          <button
            type="button"
            className="w-full flex items-center gap-3 px-3 py-2.5 text-on-surface-variant hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
            onClick={onSettingsOpen}
          >
            <span className="material-symbols-outlined">settings</span>
            {!isCollapsed && (
              <span className="text-xs font-bold text-left">การตั้งค่า</span>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
