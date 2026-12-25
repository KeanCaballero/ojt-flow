import { AlertTriangle, Building2, CheckCircle2, Link2, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { usePlacements } from '@/features/placements/api';
import { useAcceptInviteMutation, usePreviewInvite } from './api';

export function JoinOrgPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { data: preview, isLoading, error } = usePreviewInvite(token);
  const { data: placements = [] } = usePlacements();
  const acceptMutation = useAcceptInviteMutation();

  const personalPlacements = placements.filter(
    (p) => p.organization_id === null && p.status === 'active',
  );

  const [modeTouched, setModeTouched] = useState(false);
  const [placementMode, setPlacementMode] = useState<'link_existing' | 'create_new'>(
    personalPlacements.length > 0 ? 'link_existing' : 'create_new',
  );
  const [selectedPlacementId, setSelectedPlacementId] = useState<string>(
    personalPlacements[0]?.id ?? '',
  );
  const [newTitle, setNewTitle] = useState('OJT Intern');
  const [newRequiredHours, setNewRequiredHours] = useState('486');
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  const firstPersonalId = personalPlacements[0]?.id ?? '';
  useEffect(() => {
    if (!modeTouched && firstPersonalId) {
      setPlacementMode('link_existing');
      setSelectedPlacementId((prev) => prev || firstPersonalId);
    }
  }, [modeTouched, firstPersonalId]);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitErr(null);
    try {
      await acceptMutation.mutateAsync({
        token,
        placementMode,
        existingPlacementId:
          placementMode === 'link_existing'
            ? selectedPlacementId || personalPlacements[0]?.id || null
            : null,
        title: newTitle.trim() || 'OJT Intern',
        requiredHours: Number(newRequiredHours) || 486,
      });
      navigate('/app', { replace: true });
    } catch (err) {
      setSubmitErr(err instanceof Error ? err.message : 'Unable to accept invitation.');
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
      <Card className="w-full max-w-lg">
        <CardContent className="space-y-5 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight">Organization Invitation</h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Join a host company while keeping full ownership of your OJT history.
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="skeleton-shimmer h-32 rounded-[10px] bg-[var(--bg-subtle)]" />
          ) : error || !preview ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2 rounded-[10px] bg-[var(--status-flagged-bg)] p-3 text-xs text-[var(--status-flagged-fg)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{error instanceof Error ? error.message : 'Invalid or expired invite link.'}</p>
              </div>
              <Button variant="secondary" asChild className="w-full">
                <Link to="/app/org">Back to Organization Hub</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleAccept(e)} className="space-y-4">
              <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 text-xs">
                <p className="text-base font-semibold text-[var(--text-primary)]">
                  {preview.organization_name}
                </p>
                <p className="mt-1 text-[var(--text-secondary)]">
                  Invited role:{' '}
                  <strong className="capitalize text-[var(--text-primary)]">
                    {preview.invited_role.replace('_', ' ')}
                  </strong>
                </p>
                <p className="mt-0.5 text-[var(--text-secondary)]">
                  Invited email: <strong>{preview.invited_email}</strong>
                </p>
              </div>

              {!preview.email_matches && (
                <div className="flex items-start gap-2 rounded-[10px] bg-[var(--status-pending-bg)] p-3 text-xs text-[var(--status-pending-fg)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>
                    Your signed-in account email does not match <strong>{preview.invited_email}</strong>.
                    Sign in with the invited email to accept.
                  </p>
                </div>
              )}

              {preview.invited_role === 'intern' && (
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">
                    How should your OJT placement be set up?
                  </p>

                  {personalPlacements.length > 0 && (
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs">
                      <input
                        type="radio"
                        name="placementMode"
                        checked={placementMode === 'link_existing'}
                        onChange={() => {
                          setModeTouched(true);
                          setPlacementMode('link_existing');
                        }}
                        className="mt-0.5 accent-[var(--accent-primary)]"
                      />
                      <div className="space-y-1.5">
                        <p className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                          <Link2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                          Link my existing Personal placement
                        </p>
                        <p className="text-[var(--text-secondary)]">
                          All hours logged before today stay preserved as{' '}
                          <strong>Pre-Org Self-Logged</strong>. Future logs enter supervisor review.
                        </p>
                        {placementMode === 'link_existing' && (
                          <select
                            value={selectedPlacementId || personalPlacements[0]?.id}
                            onChange={(e) => setSelectedPlacementId(e.target.value)}
                            className="h-9 w-full rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs"
                          >
                            {personalPlacements.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.company_name} — {p.title} ({p.required_hours}h)
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </label>
                  )}

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs">
                    <input
                      type="radio"
                      name="placementMode"
                      checked={placementMode === 'create_new'}
                      onChange={() => {
                        setModeTouched(true);
                        setPlacementMode('create_new');
                      }}
                      className="mt-0.5 accent-[var(--accent-primary)]"
                    />
                    <div className="w-full space-y-2">
                      <p className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                        <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                        Create a fresh Organization placement
                      </p>
                      {placementMode === 'create_new' && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div>
                            <label htmlFor="join-title" className="block text-[11px] text-[var(--text-muted)]">
                              Role / Title
                            </label>
                            <Input
                              id="join-title"
                              value={newTitle}
                              onChange={(e) => setNewTitle(e.target.value)}
                              className="mt-1 h-9 text-xs"
                            />
                          </div>
                          <div>
                            <label htmlFor="join-hours" className="block text-[11px] text-[var(--text-muted)]">
                              Required hours
                            </label>
                            <Input
                              id="join-hours"
                              type="number"
                              min={10}
                              max={5000}
                              value={newRequiredHours}
                              onChange={(e) => setNewRequiredHours(e.target.value)}
                              className="mt-1 h-9 text-xs"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </label>
                </div>
              )}

              {submitErr && (
                <p
                  role="alert"
                  className="rounded-[10px] bg-[var(--status-flagged-bg)] px-3 py-2 text-xs font-medium text-[var(--status-flagged-fg)]"
                >
                  {submitErr}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="secondary" asChild>
                  <Link to="/app">Cancel</Link>
                </Button>
                <Button
                  type="submit"
                  disabled={!preview.email_matches || acceptMutation.isPending}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {acceptMutation.isPending ? 'Joining…' : 'Accept & Join'}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
