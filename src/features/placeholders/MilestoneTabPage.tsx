import { BookOpen, Clock, FileSpreadsheet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { usePlacements } from '@/features/placements/api';

type MilestoneTabKind = 'attendance' | 'journal' | 'reports';

const TAB_CONFIG: Record<
  MilestoneTabKind,
  {
    title: string;
    milestone: string;
    description: string;
    icon: typeof Clock;
  }
> = {
  attendance: {
    title: 'Attendance & Audit Timeline',
    milestone: 'M3 — Attendance Engine',
    description:
      'Server-timestamped Time In / Break / Time Out, overnight shift anchoring, calendar view, tamper-evident Audit Timeline Drawer, and audited Personal self-adjustments arrive in M3.',
    icon: Clock,
  },
  journal: {
    title: 'Accomplishment Journal',
    milestone: 'M4 — Accomplishment Journal',
    description:
      'Daily task notes, project/skill/tech tags, post-Time-Out reflection nudges, private-by-default visibility, and compressed private attachments arrive in M4.',
    icon: BookOpen,
  },
  reports: {
    title: 'DTR & Report Exports',
    milestone: 'M5 — Reports & DTR',
    description:
      'Print-ready Philippine CSC Form 48-style DTR PDFs, Weekly Accomplishment Reports, styled Excel (.xlsx), and UTF-8 CSV exports arrive in M5.',
    icon: FileSpreadsheet,
  },
};

export function MilestoneTabPage({ kind }: { kind: MilestoneTabKind }) {
  const { data: placements = [] } = usePlacements();
  const activePlacement =
    placements.find((p) => p.is_primary && p.status !== 'archived') ??
    placements.find((p) => p.status !== 'archived') ??
    null;

  const cfg = TAB_CONFIG[kind];
  const Icon = cfg.icon;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-[22px] font-semibold tracking-tight">{cfg.title}</h1>
        <span className="rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
          Launching in {cfg.milestone}
        </span>
      </div>

      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
            {cfg.description}
          </p>
          {activePlacement ? (
            <p className="text-xs text-[var(--text-muted)]">
              Active placement ready:{' '}
              <strong className="text-[var(--text-primary)]">{activePlacement.company_name}</strong>{' '}
              ({activePlacement.required_hours}h target)
            </p>
          ) : (
            <Button asChild size="sm" className="min-h-11 px-4">
              <Link to="/onboarding">Set up your OJT placement first</Link>
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
