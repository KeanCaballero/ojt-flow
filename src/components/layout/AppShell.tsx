import {
  Building2,
  Check,
  ChevronDown,
  HelpCircle,
  Lock,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sun,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import {
  AttendanceNavIcon,
  HomeNavIcon,
  JournalNavIcon,
  OrgNavIcon,
  ProfileNavIcon,
  ReportsNavIcon,
} from '@/components/ui/NavIcons';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/Sheet';
import { useTheme } from '@/components/ui/ThemeProvider';
import { NotificationsBell } from '@/features/notifications/NotificationsBell';
import { OfflineStatusBar } from '@/features/offline/OfflineStatusBar';
import { usePlacements, useSetPrimaryPlacement } from '@/features/placements/api';
import type { PlacementWithSchedule } from '@/features/placements/types';
import { PwaInstallPrompt } from '@/features/pwa/PwaInstallPrompt';
import { useSmartRemindersRunner } from '@/features/reminders/useSmartReminders';
import { AppTour } from '@/features/tour/AppTour';
import { triggerAppTourReplay } from '@/features/tour/tourEvents';
import { cn } from '@/lib/cn';

const NAV_ITEMS = [
  { to: '/app', label: 'Home', icon: HomeNavIcon, end: true },
  { to: '/app/attendance', label: 'Attendance', icon: AttendanceNavIcon, end: false },
  { to: '/app/journal', label: 'Journal', icon: JournalNavIcon, end: false },
  { to: '/app/reports', label: 'Reports', icon: ReportsNavIcon, end: false },
  { to: '/app/profile', label: 'Profile', icon: ProfileNavIcon, end: false },
] as const;

function PlacementSwitcher({
  placements,
  activePlacement,
  onSelect,
}: {
  placements: PlacementWithSchedule[];
  activePlacement: PlacementWithSchedule | null;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const activeOnly = placements.filter((p) => p.status !== 'archived');

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          data-tour="placement-switcher"
          className="pressable hover-surface inline-flex min-h-11 max-w-[230px] items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-left text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:max-w-[290px]"
        >
          <span
            className={cn(
              'h-2 w-2 shrink-0 rounded-full',
              activePlacement ? 'bg-[var(--accent-primary)]' : 'bg-[var(--text-muted)]',
            )}
            aria-hidden="true"
          />
          <span className="truncate font-medium text-[var(--text-primary)]">
            {activePlacement ? activePlacement.company_name : 'No placement yet'}
          </span>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 ease-[var(--ease-out)]',
              open && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </button>
      </SheetTrigger>
      <SheetContent side="bottom">
        <SheetTitle className="text-base font-semibold">Switch OJT Placement</SheetTitle>
        <SheetDescription className="mt-1 text-xs text-[var(--text-secondary)]">
          Choose which placement is active on your Dashboard and DTR exports.
        </SheetDescription>

        <div className="mt-4 space-y-2">
          {activeOnly.length === 0 ? (
            <p className="rounded-[10px] bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
              You haven&apos;t added an OJT placement yet.
            </p>
          ) : (
            activeOnly.map((placement) => {
              const isSelected = placement.id === activePlacement?.id;
              return (
                <button
                  key={placement.id}
                  type="button"
                  onClick={() => {
                    if (!isSelected) {
                      onSelect(placement.id);
                    }
                    setOpen(false);
                  }}
                  className={cn(
                    'pressable flex min-h-11 w-full items-center justify-between rounded-[10px] border px-3.5 py-2.5 text-left transition-colors',
                    isSelected
                      ? 'border-[var(--accent-primary)] bg-[var(--status-self-bg)]/40'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover-surface',
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {placement.company_name}
                    </p>
                    <p className="tabular-nums truncate text-xs text-[var(--text-secondary)]">
                      {placement.title} • {placement.required_hours}h target
                    </p>
                  </div>
                  {isSelected && (
                    <Check className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
          <Button asChild className="w-full" onClick={() => setOpen(false)}>
            <Link to="/app/placements/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Placement
            </Link>
          </Button>
          <Button variant="secondary" asChild className="w-full" onClick={() => setOpen(false)}>
            <Link to="/app/org">
              <Building2 className="h-4 w-4" aria-hidden="true" />
              Organization Hub
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function AppShell({ children }: { children?: ReactNode }) {
  const location = useLocation();
  const { resolvedTheme, setTheme } = useTheme();
  const { data: placements = [] } = usePlacements();
  const setPrimary = useSetPrimaryPlacement();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Snap scroll cleanly to top on mobile & desktop SPA route changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  const activePlacement =
    placements.find((p) => p.is_primary && p.status !== 'archived') ??
    placements.find((p) => p.status !== 'archived') ??
    null;

  // M12 Smart Reminders background runner (holiday & weekend aware)
  useSmartRemindersRunner(activePlacement);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] md:flex">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:sticky md:top-0 md:flex md:h-screen md:shrink-0 md:flex-col md:border-r md:border-[var(--border-hairline)] md:bg-[var(--bg-surface)]',
          'transition-[width] duration-200 ease-[var(--ease-out)]',
          sidebarCollapsed ? 'md:w-[76px]' : 'md:w-[240px]',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--border-hairline)] px-4">
          <Link to="/app" className="inline-flex min-w-0 items-center gap-2.5 text-sm font-semibold">
            <BrandMark className="h-8 w-8 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">OJT Flow</span>}
          </Link>
          <Button
            variant="ghost"
            size="icon"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="h-9 w-9 min-h-9 min-w-9"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </div>

        <nav aria-label="Main navigation" data-tour="main-nav" className="flex-1 space-y-1 p-3">
          {!sidebarCollapsed && (
            <p className="px-3 pb-1 pt-1 text-[11px] font-medium text-[var(--text-muted)]">
              Workspace
            </p>
          )}
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={sidebarCollapsed ? label : undefined}
              className={({ isActive }) =>
                cn(
                  'pressable relative flex min-h-10 items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-medium transition-colors',
                  sidebarCollapsed && 'justify-center px-0',
                  isActive
                    ? 'bg-[var(--status-self-bg)] text-[var(--status-self-fg)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_18%,transparent)]'
                    : 'text-[var(--text-secondary)] hover-surface hover:text-[var(--text-primary)]',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && !sidebarCollapsed && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--accent-primary)]"
                    />
                  )}
                  <Icon active={isActive} className="h-[18px] w-[18px] shrink-0" />
                  {!sidebarCollapsed && <span>{label}</span>}
                </>
              )}
            </NavLink>
          ))}

          <div className="my-2.5 border-t border-[var(--border-hairline)]" />
          {!sidebarCollapsed && (
            <p className="px-3 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
              Collaboration
            </p>
          )}
          <NavLink
            to="/app/org"
            title={sidebarCollapsed ? 'Organization' : undefined}
            className={({ isActive }) =>
              cn(
                'pressable relative flex min-h-10 items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-medium transition-colors',
                sidebarCollapsed && 'justify-center px-0',
                isActive
                  ? 'bg-[var(--status-self-bg)] text-[var(--status-self-fg)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_18%,transparent)]'
                  : 'text-[var(--text-secondary)] hover-surface hover:text-[var(--text-primary)]',
              )
            }
          >
            {({ isActive }) => (
              <>
                <OrgNavIcon active={isActive} className="h-[18px] w-[18px] shrink-0" />
                {!sidebarCollapsed && <span>Organization</span>}
              </>
            )}
          </NavLink>
        </nav>

        <div className="border-t border-[var(--border-hairline)] p-3">
          <Button
            variant="ghost"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            className={cn('w-full justify-start', sidebarCollapsed && 'justify-center px-0')}
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {!sidebarCollapsed && <span>{resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
          </Button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Context Bar */}
        <header className="safe-top sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/90 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:h-16 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Link to="/app" className="inline-flex items-center md:hidden">
                <BrandMark className="h-7 w-7" />
              </Link>
              <PlacementSwitcher
                placements={placements}
                activePlacement={activePlacement}
                onSelect={(id) => setPrimary.mutate(id)}
              />
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                to="/app/org"
                className="pressable hidden items-center gap-1.5 rounded-full bg-[var(--status-self-bg)] px-3 py-1 text-xs font-medium text-[var(--status-self-fg)] transition-opacity hover:opacity-90 sm:inline-flex"
              >
                {activePlacement?.organization_id ? (
                  <Building2 className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Lock className="h-3 w-3" aria-hidden="true" />
                )}
                {activePlacement?.organization_id ? 'Org Mode' : 'Personal Mode'}
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                data-tour="tour-help"
                title="Replay quick app tour"
                aria-label="Open quick app guide"
                onClick={triggerAppTourReplay}
              >
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
              </Button>
              <NotificationsBell />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
                onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                className="md:hidden"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>
        </header>

        <OfflineStatusBar />

        {/* Route Content */}
        <main className="mx-auto w-full max-w-5xl flex-1 px-3.5 pb-24 pt-4 sm:px-6 sm:pt-6 md:pb-12">
          <div key={location.pathname} className="animate-page-in">
            {children ?? <Outlet />}
          </div>
        </main>
      </div>

      {/* Mobile Fixed 5-Tab Bottom Nav (Frosted iOS/Android App Bar) */}
      <nav
        aria-label="Mobile navigation"
        data-tour="main-nav"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/90 shadow-[0_-6px_22px_-8px_rgba(0,0,0,0.08)] backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5 px-1.5 py-1.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'pressable flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[12px] text-[11px] font-medium transition-colors',
                  isActive ? 'text-[var(--accent-primary)] font-semibold' : 'text-[var(--text-secondary)]',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'inline-flex h-7 w-12 items-center justify-center rounded-full transition-[background-color,transform] duration-200 ease-[var(--ease-out)]',
                      isActive ? 'scale-100 bg-[var(--status-self-bg)]' : 'scale-95',
                    )}
                  >
                    <Icon active={isActive} className="h-[20px] w-[20px]" />
                  </span>
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Mobile & Desktop PWA Add-to-Home-Screen Banner */}
      <PwaInstallPrompt placement="app" />

      {/* Interactive 5-Step First-Open Spotlight Tour */}
      <AppTour />
    </div>
  );
}
