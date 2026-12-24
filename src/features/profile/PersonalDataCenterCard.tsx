import { isValidAccountDeleteConfirmation } from '@shared/domain';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Database,
  Download,
  Loader2,
  LogOut,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { clearUserOfflineData } from '@/features/offline/outbox';
import { useLeaveOrgMutation, useMyOrganizations, type MyOrganizationMembership } from '@/features/org/api';
import { getSupabaseClient } from '@/lib/supabase';

interface DataCounts {
  placements: number;
  attendanceEvents: number;
  journalEntries: number;
}

function usePersonalDataCounts() {
  const { user } = useAuth();
  return useQuery<DataCounts>({
    queryKey: ['personal-data-counts', user?.id],
    enabled: Boolean(user),
    staleTime: 30_000,
    queryFn: async () => {
      if (!user) return { placements: 0, attendanceEvents: 0, journalEntries: 0 };
      const supabase = getSupabaseClient();
      const [pl, ev, jn] = await Promise.all([
        supabase
          .from('ojt_placements')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id),
        supabase
          .from('attendance_events')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id),
        supabase
          .from('daily_accomplishments')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id),
      ]);
      return {
        placements: pl.count ?? 0,
        attendanceEvents: ev.count ?? 0,
        journalEntries: jn.count ?? 0,
      };
    },
  });
}

export function PersonalDataCenterCard() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: counts } = usePersonalDataCounts();
  const { data: myOrgs = [] } = useMyOrganizations();
  const leaveOrgMutation = useLeaveOrgMutation();

  const [exporting, setExporting] = useState(false);
  const [exportedRecently, setExportedRecently] = useState(false);

  const [leaveTarget, setLeaveTarget] = useState<MyOrganizationMembership | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const canDelete = isValidAccountDeleteConfirmation(deleteConfirmText);

  const handleExportAll = async () => {
    setExporting(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<Record<string, unknown>>(
        'privacy-manage',
        { body: { action: 'export_all' } },
      );

      if (error || (data && typeof data.error === 'string')) {
        throw new Error((data?.error as string | undefined) ?? error?.message ?? 'Export failed.');
      }

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `ojt-flow-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setExportedRecently(true);
      toast.success('Full personal data backup downloaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to export personal data.');
    } finally {
      setExporting(false);
    }
  };

  const handleLeaveOrg = async () => {
    if (!leaveTarget) return;
    try {
      const res = await leaveOrgMutation.mutateAsync(leaveTarget.organization.id);
      toast.success(
        `Left ${leaveTarget.organization.name}. ${
          res.detached_placements > 0
            ? `${res.detached_placements} placement(s) detached to Personal Mode with all hours intact.`
            : 'All personal hours remain intact.'
        }`,
      );
      setLeaveTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not leave organization.');
    }
  };

  const handleDeleteAccount = async () => {
    if (!canDelete) return;
    setDeleting(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{
        deleted?: boolean;
        error?: string;
      }>('privacy-manage', {
        body: { action: 'delete_account', confirm_text: deleteConfirmText.trim() },
      });

      if (error || data?.error || !data?.deleted) {
        throw new Error(data?.error ?? error?.message ?? 'Account deletion failed.');
      }

      if (user?.id) {
        await clearUserOfflineData(user.id);
      }
      queryClient.clear();
      await signOut();
      toast.success('Your account and all personal data have been permanently deleted.');
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <Card className="card-interactive">
        <CardContent className="space-y-5 p-4 sm:p-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold tracking-tight">Personal Data Center</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  You own your internship history. Export a full JSON backup, leave an organization,
                  or permanently delete your account anytime.
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleExportAll()}
              disabled={exporting}
              className="min-h-10 shrink-0"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : exportedRecently ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-approved-fg)]" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {exporting ? 'Preparing JSON…' : exportedRecently ? 'Backup Downloaded' : 'Export All Data'}
            </Button>
          </div>

          {/* Live Data Inventory Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { label: 'Placements', value: counts?.placements ?? 0 },
              { label: 'Attendance Punches', value: counts?.attendanceEvents ?? 0 },
              { label: 'Journal Entries', value: counts?.journalEntries ?? 0 },
              { label: 'Organizations', value: myOrgs.length },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 transition-colors hover-surface"
              >
                <p className="text-[11px] font-medium text-[var(--text-secondary)]">{stat.label}</p>
                <p className="tabular-nums mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          {/* Connected Organizations — Leave Organization */}
          {myOrgs.length > 0 && (
            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Building2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                Connected Organizations
              </div>
              <ul className="space-y-2">
                {myOrgs.map((membership) => (
                  <li
                    key={membership.organization.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {membership.organization.name}
                      </p>
                      <p className="text-xs capitalize text-[var(--text-secondary)]">
                        Role: {membership.role.replace('_', ' ')} • Leaving keeps 100% of your hours
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setLeaveTarget(membership)}
                      className="min-h-9"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      Leave Organization
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Danger Zone: Permanent Account Deletion */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--status-flagged-fg)]/25 bg-[var(--status-flagged-bg)]/35 px-4 py-3">
            <div className="min-w-0 space-y-0.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--status-flagged-fg)]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Permanent Account Deletion
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Immediately erases your profile, placements, attendance logs, journals, and uploaded
                files.
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                setDeleteConfirmText('');
                setDeleteOpen(true);
              }}
              className="min-h-10 shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete Account
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Leave Organization Confirmation Dialog */}
      <Dialog open={Boolean(leaveTarget)} onOpenChange={(o) => !o && setLeaveTarget(null)}>
        <DialogContent>
          <DialogTitle>Leave {leaveTarget?.organization.name}?</DialogTitle>
          <DialogDescription>
            Your membership will end and any linked OJT placement will switch back to{' '}
            <strong>Personal Mode</strong>. All logged hours, DTR records, and private journals stay
            100% intact.
          </DialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setLeaveTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleLeaveOrg()}
              disabled={leaveOrgMutation.isPending}
            >
              {leaveOrgMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Confirm Leave
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Permanent Account Deletion Dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <div className="flex items-start gap-2.5 pr-8">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--status-flagged-bg)] text-[var(--status-flagged-fg)]">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <DialogTitle>Permanently delete your account?</DialogTitle>
              <DialogDescription>
                This action is immediate and cannot be undone. Every placement, shift punch, DTR,
                and journal entry will be permanently erased.
              </DialogDescription>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <Database className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
              Want a copy first?
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleExportAll()}
              disabled={exporting}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download JSON Backup
            </Button>
          </div>

          <div className="mt-4 space-y-1.5">
            <label htmlFor="delete-confirm-input" className="block text-xs font-medium">
              Type <span className="font-mono font-bold text-[var(--status-flagged-fg)]">DELETE</span>{' '}
              to confirm
            </label>
            <Input
              id="delete-confirm-input"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              className={
                canDelete
                  ? 'border-[var(--status-flagged-fg)] ring-2 ring-[var(--status-flagged-fg)]/20'
                  : undefined
              }
            />
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!canDelete || deleting}
              onClick={() => void handleDeleteAccount()}
            >
              {deleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {deleting ? 'Deleting…' : 'Permanently Delete'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
