import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, QrCode, RefreshCw, ShieldOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import type { Database } from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';

type QrSessionRow = Database['public']['Tables']['qr_sessions']['Row'];

interface MintResponse {
  qr_string: string;
  rotation_seconds: number;
  seconds_remaining: number;
  error?: string;
}

export function QrKioskPanel({ organizationId }: { organizationId: string }) {
  const queryClient = useQueryClient();
  const [label, setLabel] = useState('Main Office Entrance');
  const [rotationSeconds, setRotationSeconds] = useState('45');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrString, setQrString] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: sessions = [] } = useQuery<QrSessionRow[]>({
    queryKey: ['qr-sessions', organizationId],
    queryFn: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('qr_sessions')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const selectedSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;

  const createMutation = useMutation({
    mutationFn: async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{
        session?: QrSessionRow;
        error?: string;
      }>('qr-session-manage', {
        body: {
          action: 'create',
          organization_id: organizationId,
          label: label.trim() || 'Office Kiosk',
          rotation_seconds: Math.max(30, Math.min(300, Number(rotationSeconds) || 45)),
          duration_hours: 12,
        },
      });
      if (error) throw new Error(error.message);
      if (data?.error || !data?.session) throw new Error(data?.error ?? 'Failed to start kiosk.');
      return data.session;
    },
    onSuccess: async (sess) => {
      setActiveSessionId(sess.id);
      await queryClient.invalidateQueries({ queryKey: ['qr-sessions', organizationId] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (sessionId: string) => {
      const supabase = getSupabaseClient();
      const { error } = await supabase.functions.invoke('qr-session-manage', {
        body: { action: 'revoke', qr_session_id: sessionId },
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: async () => {
      setQrDataUrl(null);
      setQrString(null);
      setActiveSessionId(null);
      await queryClient.invalidateQueries({ queryKey: ['qr-sessions', organizationId] });
    },
  });

  const mintNext = useCallback(async (sessionId: string) => {
    setErrorMsg(null);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.functions.invoke<MintResponse>('qr-session-manage', {
      body: { action: 'mint_token', qr_session_id: sessionId },
    });
    if (error || data?.error || !data?.qr_string) {
      setErrorMsg(data?.error ?? error?.message ?? 'Failed to rotate QR code.');
      return;
    }
    setQrString(data.qr_string);
    setSecondsLeft(data.seconds_remaining);

    // Lazily load qrcode renderer ONLY when Kiosk is actively displaying a QR
    const QRCode = await import('qrcode');
    const url = await QRCode.toDataURL(data.qr_string, {
      width: 240,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    setQrDataUrl(url);
  }, []);

  useEffect(() => {
    if (!selectedSession) return;
    void mintNext(selectedSession.id);
  }, [selectedSession, mintNext]);

  useEffect(() => {
    if (!selectedSession || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void mintNext(selectedSession.id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [selectedSession, secondsLeft, mintNext]);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Start Rotating HMAC QR Kiosk</h2>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <Input
                aria-label="Kiosk label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Main Entrance Kiosk"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label="Rotation interval"
                value={rotationSeconds}
                onChange={(e) => setRotationSeconds(e.target.value)}
                className="h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs"
              >
                <option value="30">Rotate every 30s</option>
                <option value="45">Rotate every 45s</option>
                <option value="60">Rotate every 60s</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <Button
                type="button"
                className="w-full"
                onClick={() => void createMutation.mutateAsync()}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending ? 'Starting…' : 'Start Kiosk'}
              </Button>
            </div>
          </div>

          {errorMsg && (
            <p className="rounded-[10px] bg-[var(--status-flagged-bg)] px-3 py-2 text-xs text-[var(--status-flagged-fg)]">
              {errorMsg}
            </p>
          )}
        </CardContent>
      </Card>

      {selectedSession && (
        <Card>
          <CardContent className="flex flex-col items-center space-y-4 p-6 text-center">
            <div>
              <p className="text-base font-semibold">{selectedSession.label}</p>
              <p className="tabular-nums text-xs text-[var(--text-secondary)]">
                HMAC-SHA256 rotating kiosk • Next rotation in <strong>{secondsLeft}s</strong>
              </p>
            </div>

            {qrDataUrl ? (
              <div className="rounded-[16px] border border-[var(--border-hairline)] bg-white p-3 shadow-xs">
                <img src={qrDataUrl} alt="Rotating attendance QR code" className="h-56 w-56" />
              </div>
            ) : (
              <div className="h-60 w-60 rounded-[16px] bg-[var(--bg-subtle)]" />
            )}

            <div className="flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => void mintNext(selectedSession.id)}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Rotate Now
              </Button>
              {qrString && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    void navigator.clipboard.writeText(qrString);
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1800);
                  }}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {copied ? 'Copied Code' : 'Copy QR Token'}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => void revokeMutation.mutateAsync(selectedSession.id)}
                disabled={revokeMutation.isPending}
              >
                <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                Revoke Kiosk
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
