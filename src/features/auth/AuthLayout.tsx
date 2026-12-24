import { Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/components/ui/BrandMark';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { useTheme } from '@/components/ui/ThemeProvider';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <div className="safe-top safe-bottom flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4">
        <Link to="/" className="inline-flex min-h-11 items-center gap-2.5 text-sm font-semibold">
          <BrandMark className="h-8 w-8" />
          <span>OJT Flow</span>
        </Link>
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
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-12 pt-4">
        <div className="w-full max-w-[420px] space-y-5">
          <div className="space-y-1.5 text-center">
            <h1 className="text-[22px] font-semibold leading-7 tracking-tight">{title}</h1>
            <p className="text-sm text-[var(--text-secondary)]">{subtitle}</p>
          </div>

          <Card>
            <CardContent className="p-6">{children}</CardContent>
          </Card>

          {footer && <div className="text-center text-sm text-[var(--text-secondary)]">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
