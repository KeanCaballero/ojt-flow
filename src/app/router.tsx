import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AppShellPlaceholder } from '@/features/auth/AppShellPlaceholder';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LandingPage } from '@/features/auth/LandingPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { PrivacyPage } from '@/features/legal/PrivacyPage';
import { TermsPage } from '@/features/legal/TermsPage';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { AuthGate } from './AuthGate';

function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4">
      <Card className="w-full max-w-md text-center">
        <CardContent className="space-y-4 p-6">
          <p className="tabular-nums text-xs font-semibold uppercase tracking-widest text-[var(--text-muted)]">
            404
          </p>
          <h1 className="text-xl font-semibold text-[var(--text-primary)]">Page not found</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            The screen you requested doesn&apos;t exist or moved.
          </p>
          <Button asChild className="w-full">
            <Link to="/">Return to Home</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/auth/login" element={<LoginPage />} />
        <Route path="/auth/register" element={<RegisterPage />} />
        <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route
          path="/app/*"
          element={
            <AuthGate>
              <AppShellPlaceholder />
            </AuthGate>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
