import { FileText, Lock, Moon, Sun, Timer } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { useTheme } from '@/components/ui/ThemeProvider';
import { cn } from '@/lib/cn';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  activeTab?: 'signin' | 'signup';
}

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  activeTab,
}: AuthLayoutProps) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <div className="safe-top safe-bottom flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Minimal Utility Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-8">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2.5 text-sm font-semibold">
            <BrandMark className="h-8 w-8" />
            <span>OJT Flow</span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--status-self-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--status-self-fg)] sm:px-3 sm:text-xs">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Private by default
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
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

      {/* Split-Screen Auth Layout (Top-aligned on phone for keyboard comfort, centered on desktop) */}
      <main className="mx-auto grid w-full max-w-[1200px] flex-1 grid-cols-1 content-start gap-8 px-4 py-5 sm:px-8 sm:py-8 lg:grid-cols-12 lg:content-center lg:items-center lg:gap-10 lg:py-10">
        {/* Left 5 cols: Value Summary (desktop & tablet prominence) */}
        <section className="animate-hero-in hidden space-y-6 lg:col-span-5 lg:block">
          <div className="space-y-3">
            <p className="text-[36px] font-semibold leading-[1.12] tracking-[-0.025em] text-[var(--text-primary)]">
              Your internship. Your hours. Your progress.
            </p>
            <p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">
              Track daily attendance, write accomplishment reflections, and export clean Philippine
              OJT DTRs—completely private in Personal Mode without needing a company invite.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
                <Timer className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Calm time tracking &amp; audit trail
                </p>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  One-tap Time In, Break, and Time Out with offline PWA support.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Ready-to-submit DTRs &amp; weekly reports
                </p>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Generate printable Philippine OJT Daily Time Records in seconds.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right 7 cols: Auth Card */}
        <section className="animate-hero-delay-1 lg:col-span-7">
          <Card className="mx-auto w-full max-w-[520px] rounded-[16px]">
            <CardContent className="space-y-5 p-5 sm:p-8">
              {/* Segmented Tab Switcher for Sign in / Create account */}
              {activeTab && (
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-2 gap-1 rounded-[10px] bg-[var(--bg-subtle)] p-1"
                >
                  <Link
                    to="/auth/login"
                    role="tab"
                    aria-selected={activeTab === 'signin'}
                    className={cn(
                      'pressable flex min-h-11 items-center justify-center rounded-[8px] text-sm font-medium transition-colors duration-150',
                      activeTab === 'signin'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/auth/register"
                    role="tab"
                    aria-selected={activeTab === 'signup'}
                    className={cn(
                      'pressable flex min-h-11 items-center justify-center rounded-[8px] text-sm font-medium transition-colors duration-150',
                      activeTab === 'signup'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    Create account
                  </Link>
                </div>
              )}

              <div className="animate-panel-in space-y-5">
                <div className="space-y-1">
                  <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                    {title}
                  </h1>
                  <p className="text-sm text-[var(--text-secondary)]">{subtitle}</p>
                </div>

                {children}
              </div>

              {footer && (
                <div className="border-t border-[var(--border-hairline)] pt-4 text-center text-xs text-[var(--text-secondary)]">
                  {footer}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
