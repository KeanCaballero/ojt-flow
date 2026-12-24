export const DEFAULT_TIMEZONE = 'Asia/Manila';

export function isValidIanaTimezone(timezone: string): boolean {
  if (!timezone || timezone.trim().length === 0) {
    return false;
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

export function toLocalDateString(isoUtc: string, timezone: string = DEFAULT_TIMEZONE): string {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) {
    throw new RangeError(`Invalid ISO timestamp: ${isoUtc}`);
  }
  if (!isValidIanaTimezone(timezone)) {
    throw new RangeError(`Invalid IANA timezone: ${timezone}`);
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;

  if (!year || !month || !day) {
    throw new Error('Failed to format local date parts');
  }
  return `${year}-${month}-${day}`;
}

export function formatLocalTimeShort(isoUtc: string, timezone: string = DEFAULT_TIMEZONE): string {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) {
    throw new RangeError(`Invalid ISO timestamp: ${isoUtc}`);
  }
  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);
}

/**
 * Converts a local calendar date (YYYY-MM-DD) + time (HH:MM or HH:MM:SS) in a given
 * IANA timezone (e.g. Asia/Manila) to an exact UTC ISO string, independent of the
 * user's browser or OS timezone.
 */
export function localDateTimeToUtcIso(
  dateStr: string,
  timeStr: string,
  timezone: string = DEFAULT_TIMEZONE,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}(:\d{2})?$/.test(timeStr)) {
    return null;
  }
  if (!isValidIanaTimezone(timezone)) {
    return null;
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm, ss = 0] = timeStr.split(':').map(Number);
  if (!y || !m || !d || hh === undefined || mm === undefined) {
    return null;
  }

  const targetAsUtcMs = Date.UTC(y, m - 1, d, hh, mm, ss);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const getRenderedUtcMs = (utcMs: number) => {
    const parts = fmt.formatToParts(new Date(utcMs));
    const py = Number(parts.find((p) => p.type === 'year')?.value ?? '0');
    const pm = Number(parts.find((p) => p.type === 'month')?.value ?? '1');
    const pd = Number(parts.find((p) => p.type === 'day')?.value ?? '1');
    let ph = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    if (ph === 24) ph = 0;
    const pmin = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const psec = Number(parts.find((p) => p.type === 'second')?.value ?? '0');
    return Date.UTC(py, pm - 1, pd, ph, pmin, psec);
  };

  // Two-pass offset convergence (handles DST transitions cleanly)
  let estimate = targetAsUtcMs;
  for (let i = 0; i < 2; i++) {
    const rendered = getRenderedUtcMs(estimate);
    const diff = targetAsUtcMs - rendered;
    estimate += diff;
  }

  return new Date(estimate).toISOString();
}
