import { DEFAULT_TIMEZONE, toLocalDateString } from '@shared/domain';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, Flag, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import type { Database } from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';
import type { PeerProfileRow } from './api';

type CorrectionRow = Database['public']['Tables']['correction_requests']['Row'];
type PlacementRow = Database['public']['Tables']['ojt_placements']['Row'];

export function SupervisorQueuePanel({
  organizationId,
  peers,
}: {
  organizationId: string;
  peers: PeerProfileRow[];
}) {
  const queryClient = useQueryClient();
  const [commentById, setCommentById] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const { data: corrections = [] } = useQuery<CorrectionRow[]>({
    queryKey: ['org-corrections', organizationId],
    queryFn: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('correction_requests')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: internPlacements = [] } = useQuery<PlacementRow[]>({
    queryKey: ['org-review-placements', organizationId],
    queryFn: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('ojt_placements')
        .select('*')
        .eq('organization_id', organizationId)
        .is('org_detached_at', null);
      if (error) throw error;
      return data ?? [];
    },
  });

  const reviewCorrectionMutation = useMutation({
    mutationFn: async (input: {
      requestId: string;
      decision: 'approved' | 'rejected';
      comment?: string;
    }) => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{ error?: string }>(
        'supervisor-review-action',
        {
          body: {
            action: 'review_correction',
            correction_request_id: input.requestId,
            decision: input.decision,
            review_comment: input.comment?.trim() || null,
          },
        },
      );
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: async (_d, vars) => {
      setStatusMsg(`Correction request ${vars.decision}.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['org-corrections', organizationId] }),
        queryClient.invalidateQueries({ queryKey: ['attendance'] }),
      ]);
    },
    onError: (err) => {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to review correction.');
    },
  });

  const reviewAttendanceMutation = useMutation({
    mutationFn: async (input: {
      placement: PlacementRow;
      decision: 'approved' | 'flagged';
      comment?: string;
    }) => {
      const today = toLocalDateString(
        new Date().toISOString(),
        input.placement.timezone || DEFAULT_TIMEZONE,
      );
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{ error?: string }>(
        'supervisor-review-action',
        {
          body: {
            action: 'review_attendance',
            organization_id: organizationId,
            placement_id: input.placement.id,
            intern_user_id: input.placement.user_id,
            scope_type: 'day',
            period_start: today,
            period_end: today,
            decision: input.decision,
            comment: input.comment?.trim() || null,
            snapshot_minutes: 480,
          },
        },
      );
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: async (_d, vars) => {
      setStatusMsg(`Today's attendance ${vars.decision} for ${vars.placement.title}.`);
      await queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
    onError: (err) => {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to record approval.');
    },
  });

  const peerName = (uid: string) => peers.find((p) => p.id === uid)?.full_name ?? uid.slice(0, 8);

  return (
    <div className="space-y-4">
      {statusMsg && (
        <p
          role="status"
          className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
        >
          {statusMsg}
        </p>
      )}

      {/* Pending Correction Requests */}
      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold">
              Pending Correction Requests ({corrections.length})
            </h2>
          </div>

          {corrections.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              No pending intern correction requests right now.
            </p>
          ) : (
            <ul className="space-y-3">
              {corrections.map((req) => (
                <li
                  key={req.id}
                  className="space-y-2.5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      {peerName(req.user_id)} • {req.business_date}
                    </span>
                    <span className="rounded-full bg-[var(--status-pending-bg)] px-2 py-0.5 text-[10px] font-medium capitalize text-[var(--status-pending-fg)]">
                      {req.requested_type.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-[var(--text-secondary)]">{req.reason}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      aria-label="Review comment"
                      value={commentById[req.id] ?? ''}
                      onChange={(e) =>
                        setCommentById((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="Optional note (required to reject)"
                      className="h-9 min-w-[180px] flex-1 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        void reviewCorrectionMutation.mutateAsync({
                          requestId: req.id,
                          decision: 'approved',
                          comment: commentById[req.id],
                        })
                      }
                      disabled={reviewCorrectionMutation.isPending}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        void reviewCorrectionMutation.mutateAsync({
                          requestId: req.id,
                          decision: 'rejected',
                          comment: commentById[req.id],
                        })
                      }
                      disabled={reviewCorrectionMutation.isPending}
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Intern Attendance Day Approvals */}
      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="text-sm font-semibold">
            Intern Attendance Quick Approval ({internPlacements.length})
          </h2>
          {internPlacements.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">
              No active organization placements assigned yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] text-xs">
              {internPlacements.map((pl) => (
                <li key={pl.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-semibold">{peerName(pl.user_id)}</p>
                    <p className="text-[var(--text-secondary)]">{pl.title}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        void reviewAttendanceMutation.mutateAsync({
                          placement: pl,
                          decision: 'approved',
                        })
                      }
                      disabled={reviewAttendanceMutation.isPending}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve Today
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        void reviewAttendanceMutation.mutateAsync({
                          placement: pl,
                          decision: 'flagged',
                          comment: 'Please clarify today’s shift log',
                        })
                      }
                      disabled={reviewAttendanceMutation.isPending}
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      Flag
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
