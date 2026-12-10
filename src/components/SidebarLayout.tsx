import { useState, type ReactNode } from 'react';
import {
  Bell,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import type { PageId, UserPublicProfile } from '../types/app';

interface SidebarLayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onSignOut: () => void;
  userProfile: UserPublicProfile | null;
  userEmail: string;
  isAdmin: boolean;
  unreadNotifications: number;
  pendingVerifications: number;
  children: ReactNode;
}

interface NavItem {
  id: PageId;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
  adminOnly?: boolean;
}

export function SidebarLayout({
  activePage,
  onNavigate,
  onSignOut,
  userProfile,
  userEmail,
  isAdmin,
  unreadNotifications,
  pendingVerifications,
  children,
}: SidebarLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Student Dashboard', icon: LayoutDashboard },
    { id: 'report-lost', label: 'Report Lost Item', icon: Search },
    { id: 'report-found', label: 'Report Found Item', icon: Tag },
    { id: 'ai-matching', label: 'AI Matching Results', icon: Sparkles },
    {
      id: 'verification',
      label: 'Ownership Verification',
      icon: UserCheck,
      badge: pendingVerifications > 0 ? pendingVerifications : undefined,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotifications > 0 ? unreadNotifications : undefined,
    },
    { id: 'recovery', label: 'Recovery Tracking', icon: PackageCheck },
    ...(isAdmin
      ? [{ id: 'admin' as PageId, label: 'Admin Dashboard', icon: ShieldAlert, adminOnly: true }]
      : []),
    { id: 'profile', label: 'Profile Settings', icon: Settings },
  ];

  const handleSelect = (page: PageId) => {
    onNavigate(page);
    setDrawerOpen(false);
  };

  const displayName = userProfile?.displayName || userEmail.split('@')[0] || 'Student';
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#081020] border-r border-slate-800/90">
      <div className="px-5 py-5 flex items-center justify-between border-b border-slate-800/80">
        <button
          type="button"
          onClick={() => handleSelect('landing')}
          className="flex items-center gap-2.5 text-left group min-h-[44px]"
        >
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center shrink-0 group-hover:bg-cyan-500/25 transition-colors">
            <CheckSquare className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <p className="font-display font-bold text-sm tracking-tight text-slate-100 leading-tight">
              Lost & Found
            </p>
            <p className="text-[11px] font-medium text-cyan-400 tracking-wide uppercase">
              Detective
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full min-h-[44px] flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-300 hover:text-slate-100 hover:bg-slate-800/70 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-cyan-400' : item.adminOnly ? 'text-amber-400' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className="tabular-nums px-2 py-0.5 text-[11px] font-semibold rounded-md bg-cyan-500 text-slate-950 shrink-0">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3.5 border-t border-slate-800/80 space-y-2.5">
        <div className="flex items-center gap-3 px-2 py-1.5">
          {userProfile?.avatarUrl ? (
            <img
              src={userProfile.avatarUrl}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-semibold text-cyan-300 shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-100 truncate">{displayName}</p>
            <p className="text-xs text-slate-400 truncate">{userEmail}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-800 hover:border-slate-700 hover:bg-slate-800/70 text-slate-300 hover:text-slate-100 text-xs font-medium transition-colors"
        >
          <LogOut className="w-4 h-4 text-slate-400" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#060D1A] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile Slide-Out Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 transform transition-transform duration-200 lg:hidden ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {renderSidebarContent()}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-[#060D1A]/90 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-6 flex items-center justify-between lg:justify-end gap-4">
          <div className="flex items-center gap-3 lg:hidden">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-slate-300 hover:text-slate-100 hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display font-bold text-base text-slate-100">
              Lost & Found Detective
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelect('notifications')}
              aria-label="View notifications"
              className="relative min-h-[40px] min-w-[40px] px-2.5 flex items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-[#0B1528] hover:border-slate-700 text-slate-300 hover:text-cyan-300 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="tabular-nums text-xs font-semibold text-cyan-400">
                  {unreadNotifications}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSelect('report-lost')}
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs px-3.5 transition-colors"
            >
              + Report Lost
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
