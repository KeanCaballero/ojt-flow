import * as DialogPrimitive from '@radix-ui/react-dialog';
import { isPlacementInOrgMode } from '@shared/domain';
import {
  ArrowLeftRight,
  Building2,
  HelpCircle,
  Lock,
  LogOut,
  Moon,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BrandMark } from '@/components/ui/BrandMark';
import { DialogOverlay } from '@/components/ui/Dialog';
import {
  AttendanceNavIcon,
  HomeNavIcon,
  JournalNavIcon,
  OrgNavIcon,
  ProfileNavIcon,
  ReportsNavIcon,
} from '@/components/ui/NavIcons';
import type { PlacementWithSchedule } from '@/features/placements/types';
import { cn } from '@/lib/cn';

const DRAWER_LINKS = [
  { to: '/app', label: 'Home', icon: HomeNavIcon, end: true },
  { to: '/app/attendance', label: 'Attendance', icon: AttendanceNavIcon, end: false },
  { to: '/app/journal', label: 'Journal', icon: JournalNavIcon, end: false },
  { to: '/app/reports', label: 'Reports & Insights', icon: ReportsNavIcon, end: false },
  { to: '/app/profile', label: 'Profile', icon: ProfileNavIcon, end: false },
  { to: '/app/org', label: 'Organization Hub', icon: OrgNavIcon, end: false },
] as const;

const DISMISS_DISTANCE_PX = 80;
const DISMISS_VELOCITY = 0.15;

export interface MobileSideDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activePlacement: PlacementWithSchedule | null;
  resolvedTheme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenSwitcher: () => void;
  onReplayTour: () => void;
  onSignOut: () => void;
  userEmail: string | null;
  userName: string | null;
}

export function MobileSideDrawer({
  open,
  onOpenChange,
  activePlacement,
  resolvedTheme,
  onToggleTheme,
  onOpenSwitcher,
  onReplayTour,
  onSignOut,
  userEmail,
  userName,
}: MobileSideDrawerProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startTime: number;
    currentDx: number;
  }>({ active: false, pointerId: null, startX: 0, startTime: 0, currentDx: 0 });

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' || dragRef.current.active) return;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startTime: Date.now(),
      currentDx: 0,
    };
    if (panelRef.current) {
      panelRef.current.style.transition = 'none';
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId || !panelRef.current) return;
    const dx = e.clientX - state.startX;
    // Allow swipe left cleanly; damp slight rightward pull
    const clamped = dx > 0 ? Math.pow(dx, 0.55) : dx;
    state.currentDx = dx;
    panelRef.current.style.transform = `translateX(${clamped}px)`;
  };

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId || !panelRef.current) return;
    state.active = false;
    state.pointerId = null;

    const elapsed = Math.max(1, Date.now() - state.startTime);
    const velocityLeft = Math.abs(Math.min(0, state.currentDx)) / elapsed;
    const shouldClose =
      state.currentDx <= -DISMISS_DISTANCE_PX ||
      (state.currentDx < -24 && velocityLeft > DISMISS_VELOCITY);

    if (shouldClose) {
      panelRef.current.style.transition = 'transform 190ms var(--ease-drawer)';
      panelRef.current.style.transform = 'translateX(-100%)';
      window.setTimeout(() => onOpenChange(false), 160);
    } else {
      panelRef.current.style.transition = 'transform 220ms var(--ease-drawer)';
      panelRef.current.style.transform = 'translateX(0)';
    }
  };

  const inOrg = isPlacementInOrgMode(activePlacement);
  const displayName = userName?.trim() || userEmail?.split('@')[0] || 'Intern';

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogOverlay className="md:hidden" />
        <DialogPrimitive.Content
          ref={panelRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          className="animate-sheet-left-in safe-top safe-bottom fixed inset-y-0 left-0 z-50 flex w-[82vw] max-w-[310px] flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-floating)] focus:outline-none md:hidden"
        >
          {/* Drawer Brand & User Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3.5">
            <Link
              to="/app"
              onClick={() => onOpenChange(false)}
              className="inline-flex min-w-0 items-center gap-2.5"
            >
              <BrandMark className="h-8 w-8 shrink-0" />
              <div className="min-w-0">
                <DialogPrimitive.Title className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  OJT Flow
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="truncate text-[11px] text-[var(--text-secondary)]">
                  {displayName}
                </DialogPrimitive.Description>
              </div>
            </Link>
            <DialogPrimitive.Close
              aria-label="Close side menu"
              className="pressable hover-surface inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--text-secondary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          {/* Active Placement Status Strip */}
          <div className="border-b border-[var(--border-hairline)] px-4 py-3">
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                window.setTimeout(onOpenSwitcher, 120);
              }}
              className="pressable hover-surface flex w-full items-center justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-left"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--status-self-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-self-fg)]">
                    {inOrg ? (
                      <Building2 className="h-2.5 w-2.5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                    )}
                    {inOrg ? 'Org Mode' : 'Personal'}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs font-semibold text-[var(--text-primary)]">
                  {activePlacement ? activePlacement.company_name : 'No placement yet'}
                </p>
              </div>
              <ArrowLeftRight
                className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Navigation Routes */}
          <nav aria-label="Side menu navigation" className="flex-1 space-y-1 overflow-y-auto p-3">
            <p className="px-3 pb-1 text-[11px] font-medium text-[var(--text-muted)]">Workspace</p>
            {DRAWER_LINKS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => onOpenChange(false)}
                className={({ isActive }) =>
                  cn(
                    'pressable flex min-h-11 items-center gap-3 rounded-[11px] px-3 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[var(--status-self-bg)] text-[var(--status-self-fg)]'
                      : 'text-[var(--text-secondary)] hover-surface hover:text-[var(--text-primary)]',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon active={isActive} className="h-[19px] w-[19px] shrink-0" />
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            ))}

            <div className="my-2.5 border-t border-[var(--border-hairline)]" />
            <p className="px-3 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
              Quick Actions
            </p>

            <Link
              to="/app/placements/new"
              onClick={() => onOpenChange(false)}
              className="pressable hover-surface flex min-h-10 items-center gap-3 rounded-[11px] px-3 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Add Placement</span>
            </Link>

            <button
              type="button"
              onClick={onToggleTheme}
              className="pressable hover-surface flex min-h-10 w-full items-center gap-3 rounded-[11px] px-3 text-left text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                window.setTimeout(onReplayTour, 150);
              }}
              className="pressable hover-surface flex min-h-10 w-full items-center gap-3 rounded-[11px] px-3 text-left text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Replay Quick Tour</span>
            </button>
          </nav>

          {/* Footer Sign Out */}
          <div className="border-t border-[var(--border-hairline)] p-3">
            {userEmail && (
              <p className="truncate px-3 pb-2 text-[11px] text-[var(--text-muted)]">{userEmail}</p>
            )}
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onSignOut();
              }}
              className="pressable hover-surface flex min-h-10 w-full items-center gap-3 rounded-[11px] px-3 text-left text-sm font-medium text-[var(--status-flagged-fg)]"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
