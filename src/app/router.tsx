import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { LandingPage } from '@/features/auth/LandingPage';
import { AuthGate } from './AuthGate';

const LoginPage = lazy(() =>
  import('@/features/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('@/features/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('@/features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = lazy(() =>
  import('@/features/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
);
const PrivacyPage = lazy(() =>
  import('@/features/legal/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import('@/features/legal/TermsPage').then((m) => ({ default: m.TermsPage })),
);
const OnboardingPage = lazy(() =>
  import('@/features/onboarding/OnboardingPage').then((m) => ({ default: m.OnboardingPage })),
);
const AppShell = lazy(() =>
  import('@/components/layout/AppShell').then((m) => ({ default: m.AppShell })),
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const AttendancePage = lazy(() =>
  import('@/features/attendance/AttendancePage').then((m) => ({ default: m.AttendancePage })),
);
const JournalPage = lazy(() =>
  import('@/features/journal/JournalPage').then((m) => ({ default: m.JournalPage })),
);
const ReportsPage = lazy(() =>
  import('@/features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
const OrgHubPage = lazy(() =>
  import('@/features/org/OrgHubPage').then((m) => ({ default: m.OrgHubPage })),
);
const JoinOrgPage = lazy(() =>
  import('@/features/org/JoinOrgPage').then((m) => ({ default: m.JoinOrgPage })),
);
const PublicVerifyPage = lazy(() =>
  import('@/features/reports/PublicVerifyPage').then((m) => ({ default: m.PublicVerifyPage })),
);
const PlacementFormPage = lazy(() =>
  import('@/features/placements/PlacementFormPage').then((m) => ({ default: m.PlacementFormPage })),
);
const ProfilePage = lazy(() =>
  import('@/features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);

function RouteSkeleton() {
  return (
    <div
      aria-busy="true"
      className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4"
    >
      <div className="h-32 w-full max-w-md rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
    </div>
  );
}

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
      <Suspense fallback={<RouteSkeleton />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth/login" element={<LoginPage />} />
          <Route path="/auth/register" element={<RegisterPage />} />
          <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/verify/:token" element={<PublicVerifyPage />} />

          <Route
            path="/onboarding"
            element={
              <AuthGate>
                <OnboardingPage />
              </AuthGate>
            }
          />
          <Route
            path="/join/:token"
            element={
              <AuthGate>
                <JoinOrgPage />
              </AuthGate>
            }
          />

          <Route
            path="/app"
            element={
              <AuthGate>
                <AppShell />
              </AuthGate>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="attendance" element={<AttendancePage />} />
            <Route path="journal" element={<JournalPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="org" element={<OrgHubPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="settings" element={<ProfilePage />} />
            <Route path="placements/new" element={<PlacementFormPage />} />
            <Route path="placements/:id/edit" element={<PlacementFormPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
