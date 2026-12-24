import { parseQrPayloadString, type EventType } from '@shared/domain';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, CameraOff, CheckCircle2, Keyboard, QrCode, SwitchCamera } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { cn } from '@/lib/cn';
import { getSupabaseClient } from '@/lib/supabase';

interface QrPreviewResult {
  valid: boolean;
  organization_name: string;
  kiosk_label: string;
  placement_id: string;
  suggested_action: EventType;
  error?: string;
}

type BarcodeDetectorLike = {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
};

export function QrScannerModal({
  open,
  onOpenChange,
  placementId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  placementId: string;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'camera' | 'manual'>('camera');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const [rawCode, setRawCode] = useState('');
  const [preview, setPreview] = useState<QrPreviewResult | null>(null);
  const [selectedAction, setSelectedAction] = useState<EventType>('time_in');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectedLockRef = useRef(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const verifyPayload = useCallback(async (payloadText: string) => {
    setErrorMsg(null);
    setDoneMsg(null);
    const parsed = parseQrPayloadString(payloadText);
    if (!parsed) {
      setErrorMsg('Invalid QR token format. Scan or paste a valid OJT Flow kiosk QR code.');
      return;
    }

    setRawCode(payloadText);
    setLoading(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<QrPreviewResult>('qr-validate-scan', {
        body: {
          action: 'preview',
          sid: parsed.sid,
          slot: parsed.slot,
          exp: parsed.exp,
          sig: parsed.sig,
        },
      });
      if (error || data?.error || !data?.valid) {
        setErrorMsg(data?.error ?? error?.message ?? 'QR verification failed.');
        setPreview(null);
      } else {
        setPreview(data);
        setSelectedAction(data.suggested_action);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Manage live getUserMedia stream + BarcodeDetector / lazy jsQR decode loop
  useEffect(() => {
    if (!open || mode !== 'camera' || preview) {
      stopCamera();
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastDecodeMs = 0;
    detectedLockRef.current = false;
    setCameraError(null);

    const start = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is not available in this browser. Switch to Paste Token.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 640 }, height: { ideal: 640 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setCameraActive(true);

        // Prefer native hardware BarcodeDetector; lazy-load jsQR only if unavailable
        const BD = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike })
          .BarcodeDetector;
        const detector = BD ? new BD({ formats: ['qr_code'] }) : null;
        let jsQrFn: ((data: Uint8ClampedArray, w: number, h: number) => { data: string } | null) | null =
          null;

        if (!detector) {
          const mod = await import('jsqr');
          jsQrFn = mod.default;
        }

        const tick = async (ts: number) => {
          if (cancelled || detectedLockRef.current) return;
          const video = videoRef.current;
          if (video && video.readyState >= 2 && ts - lastDecodeMs >= 220) {
            lastDecodeMs = ts;
            let detectedText: string | null = null;

            if (detector) {
              try {
                const hits = await detector.detect(video);
                detectedText = hits[0]?.rawValue ?? null;
              } catch {
                // Ignore transient frame decode error
              }
            } else if (jsQrFn && canvasRef.current) {
              const canvas = canvasRef.current;
              const w = video.videoWidth || 320;
              const h = video.videoHeight || 320;
              if (canvas.width !== w || canvas.height !== h) {
                canvas.width = w;
                canvas.height = h;
              }
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, w, h);
                const img = ctx.getImageData(0, 0, w, h);
                const decoded = jsQrFn(img.data, w, h);
                detectedText = decoded?.data ?? null;
              }
            }

            if (detectedText && parseQrPayloadString(detectedText)) {
              detectedLockRef.current = true;
              stopCamera();
              void verifyPayload(detectedText);
              return;
            }
          }
          rafId = window.requestAnimationFrame((nextTs) => void tick(nextTs));
        };

        rafId = window.requestAnimationFrame((nextTs) => void tick(nextTs));
      } catch {
        if (!cancelled) {
          setCameraError('Camera permission denied or unavailable. Use Paste Token instead.');
        }
      }
    };

    void start();
    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [open, mode, facingMode, preview, stopCamera, verifyPayload]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyPayload(rawCode);
  };

  const handleCommit = async () => {
    const parsed = parseQrPayloadString(rawCode);
    if (!parsed) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.functions.invoke<{
        committed?: boolean;
        error?: string;
      }>('qr-validate-scan', {
        body: {
          action: 'commit',
          sid: parsed.sid,
          slot: parsed.slot,
          exp: parsed.exp,
          sig: parsed.sig,
          event_type: selectedAction,
        },
      });
      if (error || data?.error || !data?.committed) {
        setErrorMsg(data?.error ?? error?.message ?? 'Could not commit QR punch.');
        return;
      }
      setDoneMsg(`Recorded ${selectedAction.replace('_', ' ')} via QR Kiosk!`);
      setPreview(null);
      setRawCode('');
      await queryClient.invalidateQueries({ queryKey: ['attendance', placementId] });
      window.setTimeout(() => onOpenChange(false), 1200);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle className="flex items-center gap-2">
          <QrCode className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
          Scan or Paste Kiosk QR Code
        </DialogTitle>
        <DialogDescription>
          Point your camera at your host organization&apos;s rotating HMAC QR code or paste the
          token below.
        </DialogDescription>

        {/* Sliding Camera / Manual Toggle */}
        <div
          role="tablist"
          aria-label="QR input method"
          className="relative mt-4 grid grid-cols-2 rounded-[11px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1"
        >
          <div
            aria-hidden="true"
            className="tab-indicator pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-8px)/2)] rounded-[8px] bg-[var(--bg-surface)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
            style={{ transform: `translateX(${mode === 'camera' ? 0 : 100}%)` }}
          />
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'camera'}
            onClick={() => {
              setPreview(null);
              setErrorMsg(null);
              setMode('camera');
            }}
            className={cn(
              'pressable relative z-10 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[8px] text-xs font-semibold transition-colors',
              mode === 'camera' ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
            )}
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Live Camera
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'manual'}
            onClick={() => setMode('manual')}
            className={cn(
              'pressable relative z-10 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[8px] text-xs font-semibold transition-colors',
              mode === 'manual' ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
            )}
          >
            <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
            Paste Token
          </button>
        </div>

        {/* Live Camera Viewfinder */}
        {mode === 'camera' && !preview && (
          <div className="animate-panel-in mt-3 space-y-2.5">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[14px] border border-[var(--border-hairline)] bg-[#0E1114]">
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full object-cover"
              />
              <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

              {cameraActive && (
                <>
                  {/* Reticle frame + animated laser sweep */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  >
                    <div className="relative h-48 w-48 rounded-[16px] border-2 border-[#2DD4BF]/85 shadow-[0_0_0_999px_rgba(9,12,14,0.42)]">
                      <div className="animate-qr-scan absolute inset-x-2 top-1 h-0.5 rounded-full bg-[#2DD4BF] shadow-[0_0_8px_#2DD4BF]" />
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Switch camera"
                    onClick={() =>
                      setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                    }
                    className="pressable absolute right-2.5 top-2.5 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/70"
                  >
                    <SwitchCamera className="h-4 w-4" aria-hidden="true" />
                  </button>
                </>
              )}

              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 text-center text-xs text-[#A1A1AA]">
                  <CameraOff className="h-6 w-6 text-[#71717A]" aria-hidden="true" />
                  <p>{cameraError}</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setMode('manual')}
                  >
                    Switch to Paste Token
                  </Button>
                </div>
              )}
            </div>
            <p className="text-center text-[11px] text-[var(--text-secondary)]">
              Align the kiosk QR inside the teal square — verification runs automatically.
            </p>
          </div>
        )}

        {/* Manual Paste Form */}
        {mode === 'manual' && (
          <form onSubmit={(e) => void handleVerify(e)} className="animate-panel-in mt-4 space-y-3">
            <Input
              aria-label="QR code payload"
              value={rawCode}
              onChange={(e) => setRawCode(e.target.value)}
              placeholder="ojtflow:v1:..."
              required
            />
            <Button type="submit" variant="secondary" className="w-full" disabled={loading}>
              {loading ? 'Verifying…' : 'Verify QR Code'}
            </Button>
          </form>
        )}

        {preview && (
          <div className="animate-panel-in mt-4 space-y-3 rounded-[12px] border border-[var(--accent-primary)]/30 bg-[var(--bg-canvas)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              {preview.organization_name} — {preview.kiosk_label}
            </p>
            <div className="space-y-1">
              <label htmlFor="qr-action" className="block text-[var(--text-secondary)]">
                Action to record
              </label>
              <select
                id="qr-action"
                value={selectedAction}
                onChange={(e) => setSelectedAction(e.target.value as EventType)}
                className="h-10 w-full rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs"
              >
                <option value="time_in">Time In</option>
                <option value="break_in">Start Break</option>
                <option value="break_out">Resume Shift</option>
                <option value="time_out">Time Out</option>
              </select>
            </div>
            <Button
              type="button"
              className="w-full"
              onClick={() => void handleCommit()}
              disabled={loading}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Confirm QR Punch
            </Button>
          </div>
        )}

        {errorMsg && (
          <p
            role="alert"
            className="animate-panel-in mt-3 rounded-[10px] bg-[var(--status-flagged-bg)] px-3 py-2 text-xs text-[var(--status-flagged-fg)]"
          >
            {errorMsg}
          </p>
        )}
        {doneMsg && (
          <p
            role="status"
            className="animate-panel-in mt-3 rounded-[10px] bg-[var(--status-approved-bg)] px-3 py-2 text-xs text-[var(--status-approved-fg)]"
          >
            {doneMsg}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
