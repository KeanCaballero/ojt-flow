import { isPlacementInOrgMode } from '@shared/domain';
import {
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  HelpCircle,
  Lock,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Sun,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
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
import { DesktopCommandModal, MobileFloatingNav } from './MobileFloatingNav';
import { MobileSideDrawer } from './MobileSideDrawer';
import { getPageTitleForPath } from './nav-commands';
import { useEdgeSwipeBack } from './useEdgeSwipeBack';

const NAV_ITEMS = [
  { to: '/app', label: 'Home', icon: HomeNavIcon, end: true },
  { to: '/app/attendance', label: 'Attendance', icon: AttendanceNavIcon, end: false },
  { to: '/app/journal', label: 'Journal', icon: JournalNavIcon, end: false },
  { to: '/app/reports', label: 'Reports', icon: ReportsNavIcon, end: false },
  { to: '/app/profile', label: 'Profile', icon: ProfileNavIcon, end: false },
] as const;

function getCompanyInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter((w) => w !== '&' && w !== '-')
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'OJ'
  );
}

function PlacementSwitcher({
  placements,
  activePlacement,
  onSelect,
  open,
  onOpenChange,
}: {
  placements: PlacementWithSchedule[];
  activePlacement: PlacementWithSchedule | null;
  onSelect: (id: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const activeOnly = placements.filter((p) => p.status !== 'archived');

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <button
          type="button"
          data-tour="placement-switcher"
          className="pressable hover-surface inline-flex min-h-10 w-full max-w-full min-w-0 items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-left text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:min-h-11 sm:w-auto sm:max-w-[290px] sm:px-3"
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
      <SheetContent side="bottom" className="overflow-hidden sm:p-0">
        {/* Header */}
        <div className="pr-10 sm:px-6 sm:pb-4 sm:pt-5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <SheetTitle className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                Switch OJT Placement
              </SheetTitle>
              <SheetDescription className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Select which internship is active on your Dashboard and DTRs.
              </SheetDescription>
            </div>
          </div>
        </div>

        {/* Placement List */}
        <div className="mt-4 max-h-[46dvh] space-y-2 overflow-y-auto sm:mt-0 sm:px-6 sm:pb-5">
          {activeOnly.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-6 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">No active placement yet</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Add your host company to start logging shifts and generating CSC Form 48 DTRs.
              </p>
            </div>
          ) : (
            activeOnly.map((placement) => {
              const isSelected = placement.id === activePlacement?.id;
              return (
                <div
                  key={placement.id}
                  className={cn(
                    'group relative flex items-center gap-3 rounded-[14px] border p-3 transition-[border-color,background-color,box-shadow] duration-150',
                    isSelected
                      ? 'border-[var(--accent-primary)]/45 bg-[var(--bg-canvas)] shadow-[0_2px_10px_-4px_rgba(15,118,110,0.18)] ring-1 ring-[var(--accent-primary)]/15'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)]/30 hover:bg-[var(--bg-canvas)]',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!isSelected) {
                        onSelect(placement.id);
                      }
                      onOpenChange(false);
                    }}
                    className="pressable flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    {/* Monogram Avatar */}
                    <span
                      className={cn(
                        'flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] text-xs font-bold tracking-tight transition-colors',
                        isSelected
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] group-hover:bg-[var(--status-self-bg)] group-hover:text-[var(--status-self-fg)]',
                      )}
                    >
                      {getCompanyInitials(placement.company_name)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {placement.company_name}
                        </p>
                        {isSelected && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--status-self-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-self-fg)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
                            Active
                          </span>
                        )}
                      </div>
                      <p className="tabular-nums mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                        {placement.title} · {placement.required_hours}h ·{' '}
                        {isPlacementInOrgMode(placement) ? 'Org Mode' : 'Personal'}
                      </p>
                    </div>
                  </button>

                  {/* Inline quick actions */}
                  <div className="flex shrink-0 items-center gap-1">
                    <Link
                      to={`/app/placements/${placement.id}/edit`}
                      onClick={() => onOpenChange(false)}
                      title="Edit placement"
                      aria-label={`Edit ${placement.company_name}`}
                      className="pressable hover-surface inline-flex h-9 w-9 items-center justify-center rounded-[9px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[var(--status-self-bg)] text-[var(--accent-primary)]"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Dedicated Tinted Footer Bar with Generous Breathing Room */}
        <div className="mt-5 flex flex-col-reverse gap-2 border-t border-[var(--border-hairline)] pt-4 sm:mt-0 sm:flex-row sm:items-center sm:justify-between sm:bg-[var(--bg-canvas)]/80 sm:px-6 sm:py-4">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="min-h-10 w-full justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] sm:w-auto"
            onClick={() => onOpenChange(false)}
          >
            <Link to="/app/org">
              <Building2 className="h-4 w-4" aria-hidden="true" />
              Organization Hub
            </Link>
          </Button>
          <Button
            asChild
            size="sm"
            className="min-h-10 w-full px-4 sm:w-auto"
            onClick={() => onOpenChange(false)}
          >
            <Link to="/app/placements/new">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Placement
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function AppShell({ children }: { children?: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const { data: placements = [] } = usePlacements();
  const setPrimary = useSetPrimaryPlacement();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);

  const toggleTheme = () => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  const pageTitle = getPageTitleForPath(location.pathname);
  const canSwipeBack = location.pathname !== '/app' && location.pathname !== '/app/';

  // #10 Swipe back anywhere from left screen edge on mobile sub-routes
  const edgeSwipe = useEdgeSwipeBack({
    enabled: canSwipeBack && !drawerOpen && !switcherOpen && !commandOpen,
    onBack: () => navigate(-1),
  });

  // Snap scroll cleanly to top on mobile & desktop SPA route changes (or scroll to hash anchor)
  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.slice(1);
      window.setTimeout(() => {
        const el = document.getElementById(targetId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      setHeaderCollapsed(false);
    }
  }, [location.pathname, location.hash]);

  // #5 Collapsing header title on scroll
  useEffect(() => {
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        setHeaderCollapsed(window.scrollY > 44);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Desktop Cmd/Ctrl+K quick search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const userName =
    typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : null;

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth/login', { replace: true });
  };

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
        {/* Top Context Bar with #5 Collapsing Title + #9 Mobile Slide-Over Trigger + Desktop ⌘K */}
        <header
          className={cn(
            'safe-top sticky top-0 z-20 border-b bg-[var(--bg-canvas)]/92 backdrop-blur-md transition-[border-color,box-shadow] duration-200 ease-[var(--ease-out)]',
            headerCollapsed
              ? 'border-[var(--border-hairline)] shadow-[0_6px_18px_-14px_rgba(24,24,27,0.25)]'
              : 'border-[var(--border-hairline)]',
          )}
        >
          <div className="relative mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Open side menu"
                onClick={() => setDrawerOpen(true)}
                className="h-9 w-9 min-h-9 min-w-9 shrink-0 md:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </Button>
              <div
                className={cn(
                  'min-w-0 flex-1 max-w-[220px] transition-[opacity,transform] duration-200 ease-[var(--ease-out)] sm:flex-none sm:max-w-[290px]',
                  headerCollapsed
                    ? 'pointer-events-none hidden -translate-y-1 opacity-0 sm:block sm:translate-y-0 sm:opacity-100'
                    : 'opacity-100',
                )}
              >
                <PlacementSwitcher
                  placements={placements}
                  activePlacement={activePlacement}
                  onSelect={(id) => setPrimary.mutate(id)}
                  open={switcherOpen}
                  onOpenChange={setSwitcherOpen}
                />
              </div>
              {/* #5 Compact collapsing title on mobile scroll */}
              <span
                aria-hidden={!headerCollapsed}
                className={cn(
                  'truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)] transition-[opacity,transform] duration-200 ease-[var(--ease-out)] sm:hidden',
                  headerCollapsed
                    ? 'translate-y-0 opacity-100'
                    : 'pointer-events-none absolute left-14 translate-y-1 opacity-0',
                )}
              >
                {pageTitle}
              </span>
            </div>

            {/* #5 Subtle centered collapsing title on desktop scroll */}
            <span
              aria-hidden={!headerCollapsed}
              className={cn(
                'pointer-events-none absolute left-1/2 hidden -translate-x-1/2 truncate text-sm font-semibold tracking-tight text-[var(--text-primary)] transition-[opacity,transform] duration-200 ease-[var(--ease-out)] md:block',
                headerCollapsed ? 'translate-y-0 opacity-100' : 'translate-y-1.5 opacity-0',
              )}
            >
              {pageTitle}
            </span>

            <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label="Quick search"
                className="pressable hover-surface hidden min-h-9 items-center gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-secondary)] md:inline-flex"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Search</span>
                <kbd className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[var(--text-muted)]">
                  ⌘K
                </kbd>
              </button>
              <Link
                to="/app/org"
                className="pressable hidden items-center gap-1.5 rounded-full bg-[var(--status-self-bg)] px-3 py-1 text-xs font-medium text-[var(--status-self-fg)] transition-opacity hover:opacity-90 sm:inline-flex"
              >
                {isPlacementInOrgMode(activePlacement) ? (
                  <Building2 className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Lock className="h-3 w-3" aria-hidden="true" />
                )}
                {isPlacementInOrgMode(activePlacement) ? 'Org Mode' : 'Personal Mode'}
              </Link>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                data-tour="tour-help"
                title="Replay quick app tour"
                aria-label="Open quick app guide"
                onClick={triggerAppTourReplay}
                className="h-9 w-9 min-h-9 min-w-9 sm:h-11 sm:w-11"
              >
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
              </Button>
              <NotificationsBell />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
                onClick={toggleTheme}
                className="h-9 w-9 min-h-9 min-w-9 md:hidden"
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
        <main className="mx-auto w-full max-w-5xl flex-1 px-3.5 pb-28 pt-4 sm:px-6 sm:pt-6 md:pb-12">
          <div key={location.pathname} className="animate-page-in">
            {children ?? <Outlet />}
          </div>
        </main>
      </div>

      {/* #10 Live Left-Edge Swipe-Back Chevron Indicator */}
      {edgeSwipe.pullPx > 8 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-1/2 z-50 md:hidden"
          style={{
            transform: `translate3d(${edgeSwipe.pullPx - 44}px, -50%, 0) scale(${0.8 + edgeSwipe.pullProgress * 0.25})`,
            opacity: Math.min(1, edgeSwipe.pullProgress * 1.25),
          }}
        >
          <span
            className={cn(
              'flex h-11 w-11 items-center justify-center rounded-full border shadow-[var(--shadow-floating)] backdrop-blur-md transition-colors',
              edgeSwipe.pullProgress >= 1
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 text-[var(--text-primary)]',
            )}
          >
            <ChevronLeft className="h-5 w-5" />
          </span>
        </div>
      )}

      {/* #1, #2, #3, #4, #6, #7, #8 Mobile Floating Pill + Thumb Search / Morphing Menu */}
      <MobileFloatingNav
        placements={placements}
        resolvedTheme={resolvedTheme}
        onToggleTheme={toggleTheme}
        onOpenSwitcher={() => setSwitcherOpen(true)}
        onReplayTour={triggerAppTourReplay}
        onSelectPlacement={(id) => setPrimary.mutate(id)}
      />

      {/* #9 Slide-Over Side Menu Drawer */}
      <MobileSideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        activePlacement={activePlacement}
        resolvedTheme={resolvedTheme}
        onToggleTheme={toggleTheme}
        onOpenSwitcher={() => setSwitcherOpen(true)}
        onReplayTour={triggerAppTourReplay}
        onSignOut={() => void handleSignOut()}
        userEmail={user?.email ?? null}
        userName={userName}
      />

      {/* Desktop ⌘K Quick Search Modal */}
      <DesktopCommandModal
        open={commandOpen}
        onOpenChange={setCommandOpen}
        placements={placements}
        resolvedTheme={resolvedTheme}
        onToggleTheme={toggleTheme}
        onOpenSwitcher={() => setSwitcherOpen(true)}
        onReplayTour={triggerAppTourReplay}
        onSelectPlacement={(id) => setPrimary.mutate(id)}
      />

      {/* Mobile & Desktop PWA Add-to-Home-Screen Banner */}
      <PwaInstallPrompt placement="app" />

      {/* Interactive 5-Step First-Open Spotlight Tour */}
      <AppTour />
    </div>
  );
}
