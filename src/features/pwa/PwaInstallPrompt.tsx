import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'ojt-flow-pwa-install-dismissed-at';
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return true;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean(nav.standalone)
  );
}

function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

function wasRecentlyDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function PwaInstallPrompt({ placement = 'app' }: { placement?: 'app' | 'landing' }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [installing, setInstalling] = useState(false);
  const ios = isIosDevice();

  useEffect(() => {
    if (isStandaloneMode() || wasRecentlyDismissed()) return;

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setVisible(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    // Show calm install banner on mobile/phone browsers (incl. iOS Safari) after 1.6s
    const isNarrowOrTouch =
      window.matchMedia('(max-width: 768px)').matches ||
      window.matchMedia('(pointer: coarse)').matches;
    let timer: number | undefined;
    if (isNarrowOrTouch || ios) {
      timer = window.setTimeout(() => {
        if (!isStandaloneMode() && !wasRecentlyDismissed()) {
          setVisible(true);
        }
      }, 1600);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      if (timer) window.clearTimeout(timer);
    };
  }, [ios]);

  const handleDismiss = () => {
    setVisible(false);
    setShowGuide(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setVisible(false);
        }
      } finally {
        setInstalling(false);
        setDeferredPrompt(null);
      }
      return;
    }
    setShowGuide((v) => !v);
  };

  if (!visible) return null;

  return (
    <aside
      aria-label="Install OJT Flow app"
      className={`no-print animate-panel-in fixed z-20 ${
        placement === 'app'
          ? 'inset-x-3 bottom-[84px] sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[360px]'
          : 'inset-x-3 bottom-4 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[360px]'
      }`}
    >
      <div className="rounded-[16px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]/96 p-2.5 shadow-[var(--shadow-floating)] backdrop-blur-md sm:p-3.5">
        {/* Compact single-row bar on mobile (< sm) so it never covers page content */}
        <div className="flex items-center gap-2.5 sm:items-start sm:gap-3">
          <BrandMark className="h-9 w-9 shrink-0 drop-shadow-[0_4px_10px_rgba(15,118,110,0.2)] sm:h-11 sm:w-11" />

          <div className="min-w-0 flex-1 sm:pr-6">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-xs font-semibold tracking-tight text-[var(--text-primary)] sm:text-sm">
                Install OJT Flow
              </p>
              <span className="hidden rounded-full bg-[var(--status-self-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-self-fg)] sm:inline-flex">
                Offline PWA
              </span>
            </div>
            <p className="truncate text-[11px] leading-snug text-[var(--text-secondary)] sm:mt-0.5 sm:whitespace-normal sm:text-xs">
              <span className="sm:hidden">1-tap Time In &amp; offline sync</span>
              <span className="hidden sm:inline">
                Add to your home screen for 1-tap Time In, offline sync, and full-screen app feel.
              </span>
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => void handleInstallClick()}
            disabled={installing}
            className="min-h-9 shrink-0 px-3 text-xs font-semibold sm:hidden"
          >
            {installing ? '…' : showGuide ? 'Hide' : 'Install'}
          </Button>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install banner"
            className="pressable hover-surface inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:absolute sm:right-2 sm:top-2"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 hidden items-center gap-2 sm:flex">
          <Button
            type="button"
            size="sm"
            onClick={() => void handleInstallClick()}
            disabled={installing}
            className="min-h-10 flex-1 font-semibold"
          >
            {deferredPrompt ? (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {installing
              ? 'Installing…'
              : deferredPrompt
                ? 'Install App'
                : showGuide
                  ? 'Hide Steps'
                  : 'Add to Home Screen'}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={handleDismiss} className="min-h-10">
            Not now
          </Button>
        </div>

        {showGuide && !deferredPrompt && (
          <div className="animate-panel-in mt-3 space-y-2 rounded-[11px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-secondary)]">
            <p className="font-semibold text-[var(--text-primary)]">
              {ios ? 'Install on iPhone / iPad (Safari):' : 'Install on Android / Mobile Browser:'}
            </p>
            <ol className="space-y-1.5">
              <li className="flex items-center gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--status-self-bg)] text-[10px] font-bold text-[var(--status-self-fg)]">
                  1
                </span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  {ios ? (
                    <>
                      Tap <Share className="inline h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />{' '}
                      <strong>Share</strong> in Safari&apos;s toolbar
                    </>
                  ) : (
                    <>
                      Tap the browser menu (<strong>⋮</strong>) at the top right
                    </>
                  )}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--status-self-bg)] text-[10px] font-bold text-[var(--status-self-fg)]">
                  2
                </span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  Tap <PlusSquare className="inline h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />{' '}
                  <strong>Add to Home Screen</strong> (or <strong>Install app</strong>)
                </span>
              </li>
            </ol>
          </div>
        )}
      </div>
    </aside>
  );
}
