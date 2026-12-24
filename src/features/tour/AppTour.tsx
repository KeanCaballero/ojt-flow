import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { TOUR_REPLAY_EVENT } from './tourEvents';

interface TourStep {
  id: string;
  selector: string;
  badge: string;
  title: string;
  body: string;
  tip: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'shift',
    selector: '[data-tour="shift-card"]',
    badge: 'Step 1 of 5 · Daily Shifts',
    title: 'Clock in & out in one tap',
    body: 'Tap Time In when your shift starts, Start Break for lunch, and Time Out when you finish. Even without Wi-Fi or data, your punches save offline and sync automatically.',
    tip: 'Made a wrong tap? Open Attendance → tap that date → Void accidental punch.',
  },
  {
    id: 'progress',
    selector: '[data-tour="progress-card"]',
    badge: 'Step 2 of 5 · Progress Ring',
    title: 'Track your required OJT hours',
    body: 'See how many hours you have completed toward your 486h/600h goal and your Expected Completion date (Philippine holidays are skipped automatically).',
    tip: 'Tap "What-If Forecast" anytime to test how weekend or make-up shifts finish you earlier.',
  },
  {
    id: 'placement',
    selector: '[data-tour="placement-switcher"]',
    badge: 'Step 3 of 5 · Active Internship',
    title: 'Switch companies or edit schedule',
    body: 'Tap your host company pill at the top to switch between OJT placements, add a new one, or jump into Organization Hub if your company uses OJT Flow.',
    tip: 'Need make-up (tapal) overtime hours? Tap Edit → enable "Allow Make-Up / Overtime hours".',
  },
  {
    id: 'nav',
    selector: '[data-tour="main-nav"]',
    badge: 'Step 4 of 5 · Navigation',
    title: 'Four simple tabs for everything',
    body: 'Use Attendance for your calendar & fixing wrong punches, Journal for private daily notes, Reports for 1-tap Philippine CSC Form 48 PDF/CSV exports, and Profile for settings.',
    tip: 'On mobile, swipe down on any bottom sheet to close it smoothly.',
  },
  {
    id: 'help',
    selector: '[data-tour="tour-help"]',
    badge: 'Step 5 of 5 · Privacy & Help',
    title: 'Private by default — replay anytime',
    body: 'Personal Mode works 100% free without a company account or supervisor invite. Your journal entries stay private unless you mark them Shareable.',
    tip: 'Tap this "?" button anytime you want to replay this quick walkthrough.',
  },
];

function getTourStorageKey(userId: string): string {
  return `ojt-flow-app-tour-seen:${userId}`;
}

function findVisibleTarget(selector: string): HTMLElement | null {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return el;
    }
  }
  return null;
}

export function AppTour() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const currentStep = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0]!;

  const markSeen = useCallback(() => {
    if (!user?.id) return;
    try {
      localStorage.setItem(getTourStorageKey(user.id), '1');
    } catch {
      // Ignore storage quota errors
    }
  }, [user?.id]);

  const closeTour = useCallback(() => {
    setOpen(false);
    setRect(null);
    markSeen();
  }, [markSeen]);

  // Auto-open once for brand-new visitors landing on /app
  useEffect(() => {
    if (!user?.id || location.pathname !== '/app') return;
    try {
      if (localStorage.getItem(getTourStorageKey(user.id)) === '1') return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIndex(0);
      setOpen(true);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [user?.id, location.pathname]);

  // Listen for manual replay trigger (? button or Profile)
  useEffect(() => {
    const onReplay = () => {
      if (location.pathname !== '/app') {
        navigate('/app');
        window.setTimeout(() => {
          setStepIndex(0);
          setOpen(true);
        }, 260);
      } else {
        setStepIndex(0);
        setOpen(true);
      }
    };
    window.addEventListener(TOUR_REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(TOUR_REPLAY_EVENT, onReplay);
  }, [location.pathname, navigate]);

  // Measure and track spotlight target rectangle
  useEffect(() => {
    if (!open) return;

    const measure = () => {
      const target = findVisibleTarget(currentStep.selector);
      if (!target) {
        setRect(null);
        return;
      }
      setRect(target.getBoundingClientRect());
    };

    const target = findVisibleTarget(currentStep.selector);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 360);

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTour();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, currentStep.selector, closeTour]);

  if (!open) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 375;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 812;
  const pad = 6;

  // Smart coachmark placement: below spotlight if room, else above, else centered
  let cardStyle: React.CSSProperties;
  if (rect) {
    const spaceBelow = vh - (rect.bottom + pad);
    const placeBelow = spaceBelow >= 230 || rect.top < 200;
    const cardWidth = Math.min(350, vw - 24);
    const idealLeft = rect.left + rect.width / 2 - cardWidth / 2;
    const clampedLeft = Math.max(12, Math.min(vw - cardWidth - 12, idealLeft));

    cardStyle = placeBelow
      ? {
          top: Math.min(vh - 240, rect.bottom + pad + 12),
          left: clampedLeft,
          width: cardWidth,
        }
      : {
          bottom: Math.min(vh - 240, vh - rect.top + pad + 12),
          left: clampedLeft,
          width: cardWidth,
        };
  } else {
    cardStyle = {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: Math.min(360, vw - 24),
    };
  }

  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="OJT Flow quick app tour"
      className="no-print fixed inset-0 z-[60]"
    >
      {/* Dimmed backdrop when no rect target is found */}
      {!rect && (
        <div
          className="animate-overlay-in fixed inset-0 bg-black/55 backdrop-blur-[1.5px]"
          onClick={closeTour}
        />
      )}

      {/* Spotlight Cutout Ring */}
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-[14px] ring-2 ring-[var(--accent-primary)] transition-[top,left,width,height] duration-200 ease-[var(--ease-out)]"
          style={{
            top: Math.max(4, rect.top - pad),
            left: Math.max(4, rect.left - pad),
            width: Math.min(vw - 8, rect.width + pad * 2),
            height: Math.min(vh - 8, rect.height + pad * 2),
            boxShadow: '0 0 0 9999px rgba(9, 12, 14, 0.58)',
          }}
        />
      )}

      {/* Clickable backdrop catch layer */}
      <button
        type="button"
        aria-label="Close app tour"
        onClick={closeTour}
        className="fixed inset-0 cursor-default bg-transparent"
      />

      {/* Floating Coachmark Card */}
      <div
        key={currentStep.id}
        style={cardStyle}
        className="animate-panel-in fixed z-10 rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-[var(--text-primary)] shadow-[var(--shadow-floating)]"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--status-self-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-self-fg)]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {currentStep.badge}
          </span>
          <button
            type="button"
            onClick={closeTour}
            aria-label="Skip app tour"
            className="pressable hover-surface inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <h2 className="mt-2.5 text-base font-semibold tracking-tight text-[var(--text-primary)]">
          {currentStep.title}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
          {currentStep.body}
        </p>

        <p className="mt-2.5 rounded-[10px] bg-[var(--bg-subtle)] px-3 py-2 text-[11px] leading-snug text-[var(--text-primary)]">
          <strong>Tip:</strong> {currentStep.tip}
        </p>

        {/* Progress Dots + Navigation Controls */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {TOUR_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                  idx === stepIndex
                    ? 'w-5 bg-[var(--accent-primary)]'
                    : 'w-1.5 bg-[var(--border-hairline)]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIndex > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </Button>
            ) : (
              <Button type="button" size="sm" variant="ghost" onClick={closeTour}>
                Skip
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (isLast) {
                  closeTour();
                } else {
                  setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
                }
              }}
            >
              {isLast ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Got it!
                </>
              ) : (
                <>
                  Next
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
