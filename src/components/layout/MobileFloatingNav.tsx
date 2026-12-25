import {
  ArrowRight,
  Compass,
  Moon,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/Dialog';
import {
  AttendanceNavIcon,
  HomeNavIcon,
  JournalNavIcon,
  ProfileNavIcon,
  ReportsNavIcon,
} from '@/components/ui/NavIcons';
import type { PlacementWithSchedule } from '@/features/placements/types';
import { cn } from '@/lib/cn';
import {
  buildQuickCommands,
  filterQuickCommands,
  getActiveTabIndex,
  TAB_LONG_PRESS_SHORTCUTS,
  TAB_ROUTES,
  type QuickCommandGroup,
  type QuickCommandItem,
  type TabShortcutItem,
} from './nav-commands';

const TAB_ICONS = [
  HomeNavIcon,
  AttendanceNavIcon,
  JournalNavIcon,
  ReportsNavIcon,
  ProfileNavIcon,
] as const;

const LONG_PRESS_MS = 420;
const LONG_PRESS_MOVE_CANCEL_PX = 8;
const SWIPE_TAB_THRESHOLD_PX = 44;

const GROUP_ORDER: QuickCommandGroup[] = ['Navigate', 'Quick Views', 'Placements', 'Actions'];

function CommandResultsList({
  items,
  onSelect,
}: {
  items: QuickCommandItem[];
  onSelect: (item: QuickCommandItem) => void;
}) {
  if (items.length === 0) {
    return (
      <div className="px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
        No matching pages or actions found.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {GROUP_ORDER.map((group) => {
        const groupItems = items.filter((i) => i.group === group);
        if (groupItems.length === 0) return null;
        return (
          <div key={group} className="space-y-1">
            <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {group}
            </p>
            <ul className="space-y-0.5">
              {groupItems.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="pressable hover-surface flex w-full items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {item.label}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {item.description}
                      </p>
                    </div>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export interface SharedNavActionsProps {
  placements: PlacementWithSchedule[];
  resolvedTheme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenSwitcher: () => void;
  onReplayTour: () => void;
  onSelectPlacement: (id: string) => void;
}

export function DesktopCommandModal({
  open,
  onOpenChange,
  placements,
  resolvedTheme,
  onToggleTheme,
  onOpenSwitcher,
  onReplayTour,
  onSelectPlacement,
}: SharedNavActionsProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const commands = useMemo(
    () => buildQuickCommands({ placements, resolvedTheme }),
    [placements, resolvedTheme],
  );
  const filtered = useMemo(() => filterQuickCommands(commands, query), [commands, query]);

  const handleSelect = (item: QuickCommandItem) => {
    onOpenChange(false);
    if (item.to) {
      navigate(item.to);
    } else if (item.actionId === 'toggle-theme') {
      onToggleTheme();
    } else if (item.actionId === 'open-switcher') {
      window.setTimeout(onOpenSwitcher, 80);
    } else if (item.actionId === 'replay-tour') {
      window.setTimeout(onReplayTour, 120);
    } else if (item.actionId === 'switch-placement' && item.placementId) {
      onSelectPlacement(item.placementId);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0">
        <div className="border-b border-[var(--border-hairline)] px-4 pb-3 pt-4 pr-14">
          <DialogTitle className="sr-only">Quick Search &amp; Commands</DialogTitle>
          <DialogDescription className="sr-only">
            Jump to any page, view, placement, or quick action.
          </DialogDescription>
          <div className="flex items-center gap-2.5">
            <Search className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to a page, DTR view, placement, or action…"
              className="h-8 w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
        </div>
        <div className="max-h-[56dvh] overflow-y-auto p-2.5">
          <CommandResultsList items={filtered} onSelect={handleSelect} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Mobile-native floating navigation capsule implementing:
 *  #1 Floating pill
 *  #2 Search by your thumb
 *  #3 Animated icons (via NavIcons animate-nav-pop)
 *  #4 Shrinks as you scroll
 *  #6 Swipe to switch tabs
 *  #7 Long-press shortcuts
 *  #8 Bar becomes a menu (morphing thumb command/search sheet)
 */
export function MobileFloatingNav({
  placements,
  resolvedTheme,
  onToggleTheme,
  onOpenSwitcher,
  onReplayTour,
  onSelectPlacement,
}: SharedNavActionsProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const [compact, setCompact] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [shortcutTabPath, setShortcutTabPath] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const activeIdx = getActiveTabIndex(location.pathname);

  // Close morphing menu / shortcut popover on route change
  useEffect(() => {
    setMenuOpen(false);
    setShortcutTabPath(null);
    setCompact(false);
  }, [location.pathname, location.search, location.hash]);

  // #4 Shrinks as you scroll down, expands on scroll up
  useEffect(() => {
    let lastY = window.scrollY;
    let rafId = 0;

    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const y = window.scrollY;
        const dy = y - lastY;
        if (y < 40 || dy < -10) {
          setCompact(false);
        } else if (y > 56 && dy > 8) {
          setCompact(true);
        }
        lastY = y;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Auto-focus thumb search input when morphing menu opens
  useEffect(() => {
    if (menuOpen) {
      setShortcutTabPath(null);
      setQuery('');
      setCompact(false);
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [menuOpen]);

  const commands = useMemo(
    () => buildQuickCommands({ placements, resolvedTheme }),
    [placements, resolvedTheme],
  );
  const filtered = useMemo(() => filterQuickCommands(commands, query), [commands, query]);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  const handleTabPointerDown = (tabPath: string, e: ReactPointerEvent<HTMLAnchorElement>) => {
    suppressClickRef.current = false;
    longPressStartRef.current = { x: e.clientX, y: e.clientY };
    clearLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = true;
      setCompact(false);
      setMenuOpen(false);
      setShortcutTabPath(tabPath);
      try {
        navigator.vibrate?.(12);
      } catch {
        // Ignore browsers without vibration API
      }
    }, LONG_PRESS_MS);
  };

  const handleTabPointerMove = (e: ReactPointerEvent<HTMLAnchorElement>) => {
    const start = longPressStartRef.current;
    if (!start) return;
    if (
      Math.abs(e.clientX - start.x) > LONG_PRESS_MOVE_CANCEL_PX ||
      Math.abs(e.clientY - start.y) > LONG_PRESS_MOVE_CANCEL_PX
    ) {
      clearLongPress();
    }
  };

  // #6 Swipe horizontally across the floating pill to switch tabs
  const handlePillTouchStart = (e: ReactTouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    if (!t) return;
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handlePillTouchEnd = (e: ReactTouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = Math.abs(t.clientY - start.y);
    if (Math.abs(dx) < SWIPE_TAB_THRESHOLD_PX || Math.abs(dx) < dy * 1.4) return;

    clearLongPress();
    suppressClickRef.current = true;
    const current = activeIdx >= 0 ? activeIdx : 0;
    const nextIdx = dx < 0 ? current + 1 : current - 1;
    const target = TAB_ROUTES[nextIdx];
    if (target) {
      navigate(target.to);
    }
  };

  const executeCommand = (item: QuickCommandItem) => {
    setMenuOpen(false);
    setShortcutTabPath(null);
    if (item.to) {
      navigate(item.to);
    } else if (item.actionId === 'toggle-theme') {
      onToggleTheme();
    } else if (item.actionId === 'open-switcher') {
      window.setTimeout(onOpenSwitcher, 80);
    } else if (item.actionId === 'replay-tour') {
      window.setTimeout(onReplayTour, 120);
    } else if (item.actionId === 'switch-placement' && item.placementId) {
      onSelectPlacement(item.placementId);
    }
  };

  const executeShortcut = (sc: TabShortcutItem) => {
    setShortcutTabPath(null);
    if (sc.to) {
      navigate(sc.to);
    } else if (sc.actionId === 'toggle-theme') {
      onToggleTheme();
    } else if (sc.actionId === 'replay-tour') {
      window.setTimeout(onReplayTour, 120);
    }
  };

  const activeShortcuts = shortcutTabPath ? (TAB_LONG_PRESS_SHORTCUTS[shortcutTabPath] ?? []) : [];

  return (
    <div className="no-print md:hidden">
      {/* Backdrop when morphing menu or long-press popover is open */}
      {(menuOpen || shortcutTabPath) && (
        <button
          type="button"
          aria-label="Close quick menu"
          onClick={() => {
            setMenuOpen(false);
            setShortcutTabPath(null);
          }}
          className="animate-overlay-in fixed inset-0 z-30 bg-black/35 backdrop-blur-[2px]"
        />
      )}

      {/* #7 Long-Press Tab Shortcut Popover */}
      {shortcutTabPath && activeShortcuts.length > 0 && !menuOpen && (
        <div
          role="menu"
          aria-label="Tab shortcuts"
          className="animate-bar-morph fixed inset-x-4 bottom-[calc(max(12px,env(safe-area-inset-bottom))+70px)] z-40 mx-auto max-w-[300px] overflow-hidden rounded-[20px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]/96 p-2 shadow-[var(--shadow-floating)] backdrop-blur-xl"
        >
          <div className="flex items-center justify-between px-2.5 pb-1.5 pt-1 text-[11px] font-semibold text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
              Quick shortcuts
            </span>
            <button
              type="button"
              onClick={() => setShortcutTabPath(null)}
              aria-label="Dismiss shortcuts"
              className="rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="space-y-0.5">
            {activeShortcuts.map((sc) => (
              <button
                key={sc.id}
                type="button"
                role="menuitem"
                onClick={() => executeShortcut(sc)}
                className="pressable hover-surface flex min-h-10 w-full items-center justify-between rounded-[12px] px-3 text-left text-sm font-medium text-[var(--text-primary)]"
              >
                <span>{sc.label}</span>
                {sc.actionId === 'toggle-theme' ? (
                  resolvedTheme === 'dark' ? (
                    <Sun className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  )
                ) : (
                  <Compass className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* #8 Morphing Bar Menu (when Search/Menu button is active) */}
      {menuOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick search and actions menu"
          className="animate-bar-morph fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 mx-auto flex max-h-[68dvh] max-w-[420px] flex-col overflow-hidden rounded-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]/96 shadow-[var(--shadow-floating)] backdrop-blur-xl"
        >
          {/* Results list sits above the thumb search bar */}
          <div className="flex-1 overflow-y-auto px-2 pb-2 pt-3">
            <CommandResultsList items={filtered} onSelect={executeCommand} />
          </div>

          {/* Thumb-zone search input replacing the floating pill */}
          <div className="flex items-center gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]/90 px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pages, DTR, or actions…"
              className="h-10 min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Collapse quick menu"
              className="pressable inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        /* #1 Floating Pill + #2 Thumb Search Button */
        <div className="pointer-events-none fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 flex items-center justify-center gap-2.5">
          <nav
            aria-label="Mobile navigation"
            data-tour="main-nav"
            onTouchStart={handlePillTouchStart}
            onTouchEnd={handlePillTouchEnd}
            onClick={() => {
              if (compact) setCompact(false);
            }}
            className={cn(
              'pointer-events-auto relative grid flex-1 max-w-[340px] grid-cols-5 items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 shadow-[var(--shadow-floating)] backdrop-blur-xl',
              'transition-[padding,transform] duration-200 ease-[var(--ease-out)]',
              compact ? 'scale-[0.96] px-1.5 py-1' : 'p-1.5',
            )}
          >
            {/* GPU sliding active capsule */}
            {activeIdx >= 0 && (
              <span
                aria-hidden="true"
                className="tab-indicator pointer-events-none absolute inset-y-1 left-1.5 w-[calc((100%-12px)/5)] rounded-full bg-[var(--status-self-bg)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_18%,transparent)]"
                style={{ transform: `translateX(${activeIdx * 100}%)` }}
              />
            )}

            {TAB_ROUTES.map(({ to, label, end }, idx) => {
              const Icon = TAB_ICONS[idx] ?? HomeNavIcon;
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onPointerDown={(e) => handleTabPointerDown(to, e)}
                  onPointerMove={handleTabPointerMove}
                  onPointerUp={clearLongPress}
                  onPointerCancel={clearLongPress}
                  onContextMenu={(e) => e.preventDefault()}
                  onClick={(e) => {
                    if (suppressClickRef.current) {
                      e.preventDefault();
                      suppressClickRef.current = false;
                    }
                  }}
                  aria-label={label}
                  className={({ isActive }) =>
                    cn(
                      'pressable relative z-10 flex flex-col items-center justify-center rounded-full px-0.5 transition-[height,color] duration-200 ease-[var(--ease-out)]',
                      compact ? 'h-10 gap-0' : 'h-12 gap-0.5',
                      isActive
                        ? 'font-semibold text-[var(--accent-primary)]'
                        : 'text-[var(--text-secondary)]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon active={isActive} className={compact ? 'h-[19px] w-[19px]' : 'h-[20px] w-[20px]'} />
                      <span
                        className={cn(
                          'max-w-full truncate text-[9.5px] leading-none tracking-[-0.01em] transition-[opacity,transform,height] duration-150 ease-[var(--ease-out)]',
                          compact ? 'pointer-events-none h-0 scale-90 opacity-0' : 'opacity-100',
                        )}
                      >
                        {label}
                      </span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* #2 Circular Thumb-Zone Search / Morphing Menu Button */}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Quick search and actions"
            className={cn(
              'pressable pointer-events-auto inline-flex shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 text-[var(--text-primary)] shadow-[var(--shadow-floating)] backdrop-blur-xl transition-[width,height,transform] duration-200 ease-[var(--ease-out)]',
              compact ? 'h-11 w-11 scale-[0.94]' : 'h-[54px] w-[54px]',
            )}
          >
            <Search className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
