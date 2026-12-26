import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Inbox,
  MessageSquareText,
  BookOpen,
  Settings,
  LogOut,
  Sparkles,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { api } from '../services/api';

interface NavGroup {
  label: string;
  items: {
    to: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[];
}

export const Layout: React.FC = () => {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState<number>(0);

  const fetchPendingCount = useCallback(async () => {
    if (!isAdmin) {
      setPendingApprovals(0);
      return;
    }
    try {
      const stats = await api.dashboard.stats();
      setPendingApprovals(stats.pending_approvals);
    } catch {
      // Non-blocking badge fetch
    }
  }, [isAdmin]);

  useEffect(() => {
    fetchPendingCount();
  }, [fetchPendingCount, location.pathname]);

  useEffect(() => {
    const handler = () => fetchPendingCount();
    window.addEventListener('resolveai:approvals-updated', handler);
    window.addEventListener('focus', handler);
    return () => {
      window.removeEventListener('resolveai:approvals-updated', handler);
      window.removeEventListener('focus', handler);
    };
  }, [fetchPendingCount]);

  const navGroups: NavGroup[] = [
    {
      label: 'Workspace',
      items: [
        ...(isAdmin
          ? [{ to: '/dashboard', label: 'Overview', icon: LayoutDashboard }]
          : []),
        {
          to: '/tickets',
          label: isAdmin ? 'Tickets' : 'My Tickets',
          icon: Inbox,
          badge: isAdmin && pendingApprovals > 0 ? pendingApprovals : undefined,
        },
        { to: '/assistant', label: 'Policy Assistant', icon: MessageSquareText },
      ],
    },
    {
      label: isAdmin ? 'Knowledge & System' : 'Resources',
      items: [
        { to: '/knowledge', label: 'Knowledge Base', icon: BookOpen },
        { to: '/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials =
    user?.full_name
      ?.split(' ')
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'U';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200/90 text-slate-700">
      {/* Brand header */}
      <div className="flex h-14 items-center justify-between px-4 border-b border-slate-100">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Sparkles className="h-3.5 w-3.5 text-violet-300" />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold tracking-tight text-slate-900 leading-none">
              ResolveAI
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 leading-none">
              {isAdmin ? 'Admin Console' : 'Support Portal'}
            </div>
          </div>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Grouped navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-slate-400">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ to, label, icon: Icon, badge }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `group flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-50/90 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'
                          }`}
                        />
                        <span className="truncate">{label}</span>
                      </span>
                      {badge !== undefined && (
                        <span
                          className="ml-2 inline-flex min-w-[20px] items-center justify-center rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-300/70 tabular-nums"
                          title={`${badge} pending approval${badge === 1 ? '' : 's'}`}
                        >
                          {badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Pending approvals shortcut pill for admins */}
      {isAdmin && pendingApprovals > 0 && (
        <div className="mx-3 mb-3">
          <button
            onClick={() => {
              setSidebarOpen(false);
              navigate('/dashboard');
            }}
            className="w-full flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-left hover:bg-amber-50 transition"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
              <span className="text-[11px] font-medium text-amber-900 truncate">
                {pendingApprovals} awaiting approval
              </span>
            </span>
            <span className="text-[10px] font-semibold text-amber-700 shrink-0">View</span>
          </button>
        </div>
      )}

      {/* User profile footer */}
      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white text-[11px] font-semibold">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-slate-900">
                {user?.full_name}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span
                className={`inline-flex items-center rounded px-1.5 py-[1px] text-[10px] font-medium ${
                  isAdmin
                    ? 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200/70'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {isAdmin ? 'Admin' : 'Customer'}
              </span>
              <span className="truncate text-[10px] text-slate-400">{user?.email}</span>
            </div>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="mt-1.5 flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-60 lg:flex-col z-30">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative flex w-64 max-w-[85vw] flex-1 flex-col z-50">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main workspace */}
      <div className="flex flex-1 flex-col lg:pl-60 min-w-0">
        {/* Mobile header */}
        <header className="sticky top-0 z-20 flex h-13 items-center justify-between border-b border-slate-200/90 bg-white/95 backdrop-blur-sm px-4 py-2.5 lg:hidden">
          <button
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900 text-white">
              <Sparkles className="h-3 w-3 text-violet-300" />
            </div>
            <span className="text-sm font-semibold text-slate-900">ResolveAI</span>
          </div>
          {isAdmin && pendingApprovals > 0 ? (
            <button
              onClick={() => navigate('/dashboard')}
              className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-300 tabular-nums"
            >
              {pendingApprovals}
            </button>
          ) : (
            <div className="w-8" />
          )}
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1380px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
