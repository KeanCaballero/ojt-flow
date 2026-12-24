import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Link2, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/app/auth-context';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import type { Database } from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';

type ShareLinkRow = Database['public']['Tables']['verification_share_links']['Row'];

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateRawToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function ShareLinksPanel({
  placementId,
  rangeStart,
  rangeEnd,
}: {
  placementId: string;
  rangeStart: string;
  rangeEnd: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [label, setLabel] = useState('OJT Coordinator Verification');
  const [expiryDays, setExpiryDays] = useState('14');
  const [includeSharedJournal, setIncludeSharedJournal] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: links = [] } = useQuery<ShareLinkRow[]>({
    queryKey: ['share-links', placementId],
    enabled: Boolean(user && placementId),
    queryFn: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('verification_share_links')
        .select('*')
        .eq('placement_id', placementId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sign in required.');
      const rawToken = generateRawToken();
      const tokenHash = await sha256Hex(rawToken);
      const expiresAt = new Date(
        Date.now() + Math.max(1, Number(expiryDays) || 14) * 24 * 3600 * 1000,
      ).toISOString();

      const supabase = getSupabaseClient();
      const { error } = await supabase.from('verification_share_links').insert({
        placement_id: placementId,
        user_id: user.id,
        token_hash: tokenHash,
        label: label.trim() || 'OJT Verification Link',
        period_start: rangeStart,
        period_end: rangeEnd >= rangeStart ? rangeEnd : rangeStart,
        include_shared_journal: includeSharedJournal,
        expires_at: expiresAt,
      });
      if (error) throw new Error(error.message);
      return `${window.location.origin}/verify/${rawToken}`;
    },
    onSuccess: async (url) => {
      setErrorMsg(null);
      setGeneratedUrl(url);
      await queryClient.invalidateQueries({ queryKey: ['share-links', placementId] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create share link.');
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (linkId: string) => {
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('verification_share_links')
        .update({ revoked_at: new Date().toISOString() })
        .eq('id', linkId);
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['share-links', placementId] });
    },
  });

  return (
    <Card className="no-print">
      <CardContent className="space-y-4 p-5">
        <div className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold">Read-Only Verification Share Links</h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)]">
          Share a live, revocable verification page with your school OJT coordinator or HR — no
          login required. Private journal entries are never exposed.
        </p>

        <div className="grid gap-2.5 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <Input
              aria-label="Share link label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Midterm OJT Coordinator Check"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Link expiration"
              value={expiryDays}
              onChange={(e) => setExpiryDays(e.target.value)}
              className="h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs"
            >
              <option value="7">Expires in 7 days</option>
              <option value="14">Expires in 14 days</option>
              <option value="30">Expires in 30 days</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <Button
              type="button"
              className="w-full"
              onClick={() => void createMutation.mutateAsync()}
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? 'Creating…' : 'Create Link'}
            </Button>
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={includeSharedJournal}
            onChange={(e) => setIncludeSharedJournal(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent-primary)]"
          />
          Include <strong>Shareable</strong> journal entries (Private entries always remain hidden)
        </label>

        {errorMsg && (
          <p className="rounded-[10px] bg-[var(--status-flagged-bg)] px-3 py-2 text-xs text-[var(--status-flagged-fg)]">
            {errorMsg}
          </p>
        )}

        {generatedUrl && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--status-approved-bg)] p-3 text-xs text-[var(--status-approved-fg)]">
            <span className="truncate font-mono">{generatedUrl}</span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard.writeText(generatedUrl);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              }}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </Button>
          </div>
        )}

        {links.length > 0 && (
          <ul className="divide-y divide-[var(--border-hairline)] text-xs">
            {links.slice(0, 6).map((item) => {
              const isRevoked = item.revoked_at !== null;
              const isExpired = Date.parse(item.expires_at) <= Date.now();
              return (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">{item.label}</p>
                    <p className="tabular-nums text-[11px] text-[var(--text-secondary)]">
                      {item.period_start} → {item.period_end} •{' '}
                      {isRevoked ? 'Revoked' : isExpired ? 'Expired' : 'Active'}
                    </p>
                  </div>
                  {!isRevoked && !isExpired && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => void revokeMutation.mutateAsync(item.id)}
                    >
                      <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                      Revoke
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
