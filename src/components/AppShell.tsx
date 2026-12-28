import { useState, type ReactNode } from 'react';
import {
  AlertCircle,
  BookOpen,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  CloudOff,
  FileWarning,
  History,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Menu,
  ShieldCheck,
  UserCircle,
  X,
} from 'lucide-react';
import type { AppView, SyncState } from '../types/study';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';

interface NavItem {
  id: AppView;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

interface AppShellProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  siteName: string;
  tagline: string;
  announcement?: string;
  maintenanceMode?: boolean;
  syncState: SyncState;
  pendingSyncCount: number;
  isSignedIn: boolean;
  userEmail?: string | null;
  userName?: string | null;
  wrongCount: number;
  isAdmin: boolean;
  children: ReactNode;
}

const SYNC_META: Record<
  SyncState,
  { label: string; className: string; icon: typeof Cloud }
> = {
  idle: {
    label: 'Lưu cục bộ',
    className: 'text-slate-600 bg-slate-100 border-slate-200',
    icon: Cloud,
  },
  saving: {
    label: 'Đang lưu...',
    className: 'text-blue-700 bg-blue-50 border-blue-200',
    icon: Loader2,
  },
  synced: {
    label: 'Đã đồng bộ',
    className: 'text-teal-700 bg-teal-50 border-teal-200',
    icon: CheckCircle2,
  },
  offline: {
    label: 'Ngoại tuyến',
    className: 'text-amber-800 bg-amber-50 border-amber-200',
    icon: CloudOff,
  },
  error: {
    label: 'Chưa đồng bộ',
    className: 'text-rose-700 bg-rose-50 border-rose-200',
    icon: AlertCircle,
  },
};

export function AppShell({
  activeView,
  onNavigate,
  siteName,
  tagline,
  announcement,
  maintenanceMode,
  syncState,
  pendingSyncCount,
  isSignedIn,
  userEmail,
  userName,
  wrongCount,
  isAdmin,
  children,
}: AppShellProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: LayoutDashboard },
    { id: 'lessons', label: 'Học theo bài', shortLabel: 'Theo bài', icon: BookOpen },
    { id: 'practice', label: 'Luyện câu hỏi', shortLabel: 'Luyện câu', icon: ListChecks },
    {
      id: 'wrong',
      label: 'Câu sai',
      shortLabel: 'Câu sai',
      icon: FileWarning,
      badge: wrongCount > 0 ? wrongCount : undefined,
    },
    { id: 'memory', label: 'Ghi nhớ & Thẻ nhớ', shortLabel: 'Ghi nhớ', icon: Brain },
    { id: 'exam', label: 'Thi thử', shortLabel: 'Thi thử', icon: ClipboardCheck },
    { id: 'history', label: 'Lịch sử thi', shortLabel: 'Lịch sử', icon: History },
    { id: 'account', label: 'Tài khoản & Dữ liệu', shortLabel: 'Tài khoản', icon: UserCircle },
    { id: 'admin', label: 'Quản trị', shortLabel: 'Quản trị', icon: ShieldCheck },
  ];

  const primaryBottomItems = navItems.slice(0, 5);
  const currentNav = navItems.find((i) => i.id === activeView) ?? navItems[0];
  const syncInfo = SYNC_META[syncState];
  const SyncIcon = syncInfo.icon;

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileDrawerOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white border-r border-slate-200">
        <div className="px-5 py-5 border-b border-slate-100">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-3 text-left w-full group"
          >
            <img
              src="/icon.svg"
              alt="Logo APPON"
              className="w-9 h-9 rounded-xl shrink-0"
            />
            <div className="min-w-0">
              <div className="font-bold text-slate-900 tracking-tight truncate text-base">
                {siteName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {tagline}
              </div>
            </div>
          </button>
        </div>

        <nav aria-label="Điều hướng chính" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded-md ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          <button
            type="button"
            onClick={() => handleSelect('account')}
            className="w-full text-left p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors"
          >
            <div className="text-xs font-semibold text-slate-800 truncate">
              {isSignedIn ? userName || 'Học viên Google' : 'Chế độ khách (Cục bộ)'}
            </div>
            <div className="text-[11px] text-slate-500 truncate mt-0.5">
              {isSignedIn
                ? isAdmin
                  ? `${userEmail} · Admin`
                  : userEmail
                : 'Đăng nhập để đồng bộ đa thiết bị'}
            </div>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/45 backdrop-blur-xs flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <img src="/icon.svg" alt="Logo APPON" className="w-8 h-8 rounded-lg shrink-0" />
                <span className="font-bold text-slate-900 truncate">{siteName}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Đóng menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Điều hướng di động" className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium ${
                      isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded-md ${
                          isActive ? 'bg-white/20 text-white' : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-100">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <OfflineIndicator />

        {announcement && announcement.trim().length > 0 && (
          <div className="bg-blue-50 border-b border-blue-200 px-4 py-2 text-xs sm:text-sm text-blue-900 text-center">
            {announcement}
          </div>
        )}

        {maintenanceMode && (
          <div className="bg-amber-50 border-b border-amber-300 px-4 py-2 text-xs sm:text-sm text-amber-900 text-center font-medium">
            Chế độ bảo trì nội dung đang bật — bạn vẫn có thể xem lại bài học và dữ liệu đã lưu cục bộ.
          </div>
        )}

        {/* Single-row top header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
                aria-label="Mở menu điều hướng"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate whitespace-nowrap">
                {currentNav.label}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium whitespace-nowrap ${syncInfo.className}`}
                title={
                  pendingSyncCount > 0
                    ? `${pendingSyncCount} mục đang chờ đồng bộ`
                    : syncInfo.label
                }
              >
                <SyncIcon
                  className={`w-3.5 h-3.5 shrink-0 ${syncState === 'saving' ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">{syncInfo.label}</span>
                {pendingSyncCount > 0 && (
                  <span className="tabular-nums font-semibold">({pendingSyncCount})</span>
                )}
              </span>

              <div className="hidden sm:block">
                <PWAInstallButton compact />
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Thanh điều hướng nhanh"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1 py-1.5 grid grid-cols-5 gap-0.5"
      >
        {primaryBottomItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center py-1 px-1 rounded-lg text-[10px] font-medium transition-colors ${
                isActive ? 'text-slate-900 bg-slate-100' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-full">{item.shortLabel}</span>
              {item.badge !== undefined && (
                <span className="absolute top-0.5 right-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
