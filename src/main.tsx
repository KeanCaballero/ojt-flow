import './styles/globals.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AppProviders } from '@/app/providers';
import { AppRouter } from '@/app/router';
import { EnvErrorScreen } from '@/components/ui/EnvErrorScreen';
import { parseClientEnv } from '@/lib/env';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

const envResult = parseClientEnv(import.meta.env as Record<string, string | boolean | undefined>);

createRoot(rootEl).render(
  <StrictMode>
    {envResult.ok ? (
      <AppProviders>
        <AppRouter />
      </AppProviders>
    ) : (
      <EnvErrorScreen missingKeys={envResult.missingKeys} reason={envResult.reason} />
    )}
  </StrictMode>,
);
