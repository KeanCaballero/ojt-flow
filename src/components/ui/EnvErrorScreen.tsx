import { AlertTriangle } from 'lucide-react';
import { Card, CardContent } from './Card';

export interface EnvErrorScreenProps {
  missingKeys: string[];
  reason?: string;
}

export function EnvErrorScreen({ missingKeys, reason }: EnvErrorScreenProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-[var(--status-pending-bg)] text-[var(--status-pending-fg)]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-[var(--text-primary)]">
                Environment setup required
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">OJT Flow configuration check</p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {reason ??
              'OJT Flow needs your public Supabase project URL and publishable key before connecting.'}
          </p>

          <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 text-xs">
            <p className="mb-2 font-medium text-[var(--text-primary)]">
              Missing or invalid keys in <code className="font-mono">.env.local</code>:
            </p>
            <ul className="space-y-1 font-mono text-[var(--text-secondary)]">
              {missingKeys.map((key) => (
                <li key={key}>{key}=</li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            Copy <code className="font-mono">.env.example</code> to{' '}
            <code className="font-mono">.env.local</code>, add your public Supabase credentials,
            and restart the dev server. Never place server secret keys in client env files.
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
