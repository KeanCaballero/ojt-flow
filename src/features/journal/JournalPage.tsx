import {
  addDaysToDateString,
  DEFAULT_TIMEZONE,
  toLocalDateString,
  type JournalVisibility,
} from '@shared/domain';
import {
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
  Paperclip,
  Save,
  Search,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { usePlacements } from '@/features/placements/api';
import {
  usePlacementJournalEntries,
  useSaveJournalEntryMutation,
  type JournalEntryWithAttachments,
} from './api';
import { AttachmentUploader } from './AttachmentUploader';
import { TagChipInput } from './TagChipInput';

type JournalTab = 'editor' | 'entries';

const SKILL_SUGGESTIONS = [
  'Communication',
  'Documentation',
  'Teamwork',
  'Problem Solving',
  'Client Service',
  'Data Entry',
  'Technical Skills',
] as const;
const TOOL_SUGGESTIONS = [
  'MS Excel',
  'Google Workspace',
  'Canva',
  'POS / ERP',
  'Lab Equipment',
  'CAD / Design',
  'VS Code',
] as const;

interface DraftPayload {
  tasksPerformed: string;
  projectsHandled: string[];
  skillsLearned: string[];
  technologiesUsed: string[];
  problemsEncountered: string;
  solutionsTaken: string;
  dailyReflections: string;
  visibility: JournalVisibility;
}

function formatJournalDateFriendly(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function getDraftKey(placementId: string, entryDate: string): string {
  return `ojt-flow-journal-draft:${placementId}:${entryDate}`;
}

function readDraft(placementId: string, entryDate: string): DraftPayload | null {
  try {
    const raw = localStorage.getItem(getDraftKey(placementId, entryDate));
    if (!raw) return null;
    return JSON.parse(raw) as DraftPayload;
  } catch {
    return null;
  }
}

function writeDraft(placementId: string, entryDate: string, draft: DraftPayload): void {
  try {
    localStorage.setItem(getDraftKey(placementId, entryDate), JSON.stringify(draft));
  } catch {
    // Ignore quota errors
  }
}

function clearDraft(placementId: string, entryDate: string): void {
  try {
    localStorage.removeItem(getDraftKey(placementId, entryDate));
  } catch {
    // Ignore
  }
}

export function JournalPage() {
  const { data: placements, isLoading: placementsLoading } = usePlacements();
  const activePlacement =
    placements?.find((p) => p.is_primary && p.status !== 'archived') ??
    placements?.find((p) => p.status !== 'archived') ??
    null;

  const timezone = activePlacement?.timezone || DEFAULT_TIMEZONE;
  const todayLocalDate = useMemo(
    () => toLocalDateString(new Date().toISOString(), timezone),
    [timezone],
  );

  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<JournalTab>(() => {
    const t = searchParams.get('tab');
    return t === 'entries' ? 'entries' : 'editor';
  });

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'editor' || t === 'entries') {
      setActiveTab(t);
    }
  }, [searchParams]);
  const [entryDate, setEntryDate] = useState<string>(todayLocalDate);
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  const { data: entries = [], isLoading: entriesLoading } = usePlacementJournalEntries(
    activePlacement?.id ?? null,
  );
  const saveMutation = useSaveJournalEntryMutation(activePlacement?.id ?? null);

  const existingEntry: JournalEntryWithAttachments | null = useMemo(
    () => entries.find((e) => e.entry_date === entryDate) ?? null,
    [entries, entryDate],
  );

  const [tasksPerformed, setTasksPerformed] = useState('');
  const [projectsHandled, setProjectsHandled] = useState<string[]>([]);
  const [skillsLearned, setSkillsLearned] = useState<string[]>([]);
  const [technologiesUsed, setTechnologiesUsed] = useState<string[]>([]);
  const [problemsEncountered, setProblemsEncountered] = useState('');
  const [solutionsTaken, setSolutionsTaken] = useState('');
  const [dailyReflections, setDailyReflections] = useState('');
  const [visibility, setVisibility] = useState<JournalVisibility>('private');
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Hydrate form when entryDate or server entry changes
  useEffect(() => {
    if (!activePlacement) return;
    setFeedback(null);
    const localDraft = readDraft(activePlacement.id, entryDate);
    if (localDraft) {
      setTasksPerformed(localDraft.tasksPerformed);
      setProjectsHandled(localDraft.projectsHandled);
      setSkillsLearned(localDraft.skillsLearned);
      setTechnologiesUsed(localDraft.technologiesUsed);
      setProblemsEncountered(localDraft.problemsEncountered);
      setSolutionsTaken(localDraft.solutionsTaken);
      setDailyReflections(localDraft.dailyReflections);
      setVisibility(localDraft.visibility);
      setDraftSavedAt('Draft restored');
      return;
    }

    if (existingEntry) {
      setTasksPerformed(existingEntry.tasks_performed);
      setProjectsHandled(existingEntry.projects_handled ?? []);
      setSkillsLearned(existingEntry.skills_learned ?? []);
      setTechnologiesUsed(existingEntry.technologies_used ?? []);
      setProblemsEncountered(existingEntry.problems_encountered);
      setSolutionsTaken(existingEntry.solutions_taken);
      setDailyReflections(existingEntry.daily_reflections);
      setVisibility((existingEntry.visibility as JournalVisibility) || 'private');
      setDraftSavedAt(null);
    } else {
      setTasksPerformed('');
      setProjectsHandled([]);
      setSkillsLearned([]);
      setTechnologiesUsed([]);
      setProblemsEncountered('');
      setSolutionsTaken('');
      setDailyReflections('');
      setVisibility('private');
      setDraftSavedAt(null);
    }
  }, [activePlacement, entryDate, existingEntry]);

  // Debounced local draft autosave (Q1) — skip when form matches persisted server entry
  useEffect(() => {
    if (!activePlacement) return;
    const hasContent =
      tasksPerformed.trim().length > 0 ||
      problemsEncountered.trim().length > 0 ||
      solutionsTaken.trim().length > 0 ||
      dailyReflections.trim().length > 0 ||
      projectsHandled.length > 0 ||
      skillsLearned.length > 0 ||
      technologiesUsed.length > 0;

    if (!hasContent) return;

    const matchesPersisted =
      existingEntry !== null &&
      tasksPerformed === existingEntry.tasks_performed &&
      problemsEncountered === existingEntry.problems_encountered &&
      solutionsTaken === existingEntry.solutions_taken &&
      dailyReflections === existingEntry.daily_reflections &&
      visibility === ((existingEntry.visibility as JournalVisibility) || 'private') &&
      JSON.stringify(projectsHandled) === JSON.stringify(existingEntry.projects_handled ?? []) &&
      JSON.stringify(skillsLearned) === JSON.stringify(existingEntry.skills_learned ?? []) &&
      JSON.stringify(technologiesUsed) === JSON.stringify(existingEntry.technologies_used ?? []);

    if (matchesPersisted) return;

    const timer = window.setTimeout(() => {
      writeDraft(activePlacement.id, entryDate, {
        tasksPerformed,
        projectsHandled,
        skillsLearned,
        technologiesUsed,
        problemsEncountered,
        solutionsTaken,
        dailyReflections,
        visibility,
      });
      setDraftSavedAt('Draft saved locally');
    }, 600);

    return () => window.clearTimeout(timer);
  }, [
    activePlacement,
    entryDate,
    existingEntry,
    tasksPerformed,
    projectsHandled,
    skillsLearned,
    technologiesUsed,
    problemsEncountered,
    solutionsTaken,
    dailyReflections,
    visibility,
  ]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      for (const t of [...(e.projects_handled ?? []), ...(e.skills_learned ?? []), ...(e.technologies_used ?? [])]) {
        set.add(t);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      const entryTags = [
        ...(e.projects_handled ?? []),
        ...(e.skills_learned ?? []),
        ...(e.technologies_used ?? []),
      ];
      if (tagFilter && !entryTags.some((t) => t.toLowerCase() === tagFilter.toLowerCase())) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        e.entry_date,
        e.tasks_performed,
        e.problems_encountered,
        e.solutions_taken,
        e.daily_reflections,
        ...entryTags,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [entries, searchQuery, tagFilter]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePlacement) return;
    setFeedback(null);

    try {
      const saved = await saveMutation.mutateAsync({
        data: {
          placementId: activePlacement.id,
          entryDate,
          tasksPerformed,
          projectsHandled,
          skillsLearned,
          technologiesUsed,
          problemsEncountered,
          solutionsTaken,
          dailyReflections,
          visibility,
        },
        existingId: existingEntry?.id ?? null,
        existingVersion: existingEntry?.version ?? null,
      });
      clearDraft(activePlacement.id, entryDate);
      setDraftSavedAt(null);
      setFeedback({
        kind: 'ok',
        text: saved.queuedOffline
          ? `Saved journal for ${saved.entry_date} offline — will sync automatically.`
          : `Saved journal for ${saved.entry_date} (v${saved.version}).`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to save journal entry.',
      });
    }
  };

  if (placementsLoading) {
    return (
      <div className="space-y-4">
        <div className="skeleton-shimmer h-10 w-56 rounded-[10px] bg-[var(--bg-subtle)]" />
        <div className="skeleton-shimmer h-64 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  if (!activePlacement) {
    return (
      <Card>
        <CardContent className="space-y-3 p-6 text-center">
          <Sparkles className="mx-auto h-6 w-6 text-[var(--accent-primary)]" aria-hidden="true" />
          <h1 className="text-lg font-semibold">No active placement yet</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Set up an OJT placement first to keep your daily accomplishment journal.
          </p>
          <Button asChild>
            <Link to="/onboarding">Set up placement</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Accomplishment Journal</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {activePlacement.company_name} • {entries.length}{' '}
            {entries.length === 1 ? 'entry' : 'entries'} logged
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Journal view"
          className="grid w-full grid-cols-2 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 sm:inline-flex sm:w-auto"
        >
          {(
            [
              { id: 'editor', label: 'Daily Entry', icon: BookOpen },
              { id: 'entries', label: `Entries (${entries.length})`, icon: Calendar },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`pressable inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[9px] px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] shadow-[var(--shadow-primary-btn)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* DAILY ENTRY EDITOR */}
      {activeTab === 'editor' && (
        <Card key="journal-editor" className="animate-panel-in">
          <CardContent className="space-y-5 p-4 sm:p-6">
            {/* Date Picker + Privacy Toggle Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label="Previous day"
                    onClick={() => setEntryDate((d) => addDaysToDateString(d, -1))}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <input
                    aria-label="Journal entry date"
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    className="tabular-nums h-9 rounded-[9px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-[border-color,box-shadow] focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label="Next day"
                    onClick={() => setEntryDate((d) => addDaysToDateString(d, 1))}
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
                <span className="hidden rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] sm:inline-flex">
                  {formatJournalDateFriendly(entryDate)}
                </span>
                {entryDate !== todayLocalDate && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setEntryDate(todayLocalDate)}
                  >
                    Jump to Today
                  </Button>
                )}
              </div>

              {/* Q2 Unmistakable Privacy-by-Default Toggle */}
              <div className="flex flex-col items-end gap-1">
                <div
                  role="group"
                  aria-label="Entry visibility"
                  className="inline-flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setVisibility('private')}
                    aria-pressed={visibility === 'private'}
                    className={`pressable inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      visibility === 'private'
                        ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Private
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('shareable')}
                    aria-pressed={visibility === 'shareable'}
                    className={`pressable inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      visibility === 'shareable'
                        ? 'bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Eye className="h-3 w-3" aria-hidden="true" />
                    Shareable
                  </button>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {visibility === 'private'
                    ? 'Only visible to you (hidden from supervisors).'
                    : 'Visible to your assigned supervisor & included in shared reports.'}
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              {/* Tasks Performed */}
              <div className="space-y-1.5">
                <label
                  htmlFor="journal-tasks"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Tasks performed today
                </label>
                <textarea
                  id="journal-tasks"
                  rows={4}
                  value={tasksPerformed}
                  onChange={(e) => setTasksPerformed(e.target.value)}
                  placeholder="List what you worked on, assisted with, or learned today…"
                  className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-[border-color,box-shadow] duration-150 focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none sm:text-sm"
                />
              </div>

              {/* Tag Chips Grid */}
              <div className="grid gap-4 md:grid-cols-3">
                <TagChipInput
                  id="journal-projects"
                  label="Projects / tasks handled"
                  placeholder="e.g., Patient Intake, Audit, Site Report"
                  values={projectsHandled}
                  onChange={setProjectsHandled}
                />
                <TagChipInput
                  id="journal-skills"
                  label="Skills learned"
                  placeholder="e.g., Documentation, Client Care"
                  values={skillsLearned}
                  onChange={setSkillsLearned}
                  suggestions={SKILL_SUGGESTIONS}
                />
                <TagChipInput
                  id="journal-tech"
                  label="Tools / software / equipment"
                  placeholder="e.g., MS Excel, Canva, Lab Tools"
                  values={technologiesUsed}
                  onChange={setTechnologiesUsed}
                  suggestions={TOOL_SUGGESTIONS}
                />
              </div>

              {/* Problems & Solutions */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="journal-problems"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Problems encountered
                  </label>
                  <textarea
                    id="journal-problems"
                    rows={3}
                    value={problemsEncountered}
                    onChange={(e) => setProblemsEncountered(e.target.value)}
                    placeholder="Any challenges, blockers, or issues you ran into…"
                    className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-[border-color,box-shadow] duration-150 focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="journal-solutions"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Solutions taken
                  </label>
                  <textarea
                    id="journal-solutions"
                    rows={3}
                    value={solutionsTaken}
                    onChange={(e) => setSolutionsTaken(e.target.value)}
                    placeholder="How you resolved or escalated them…"
                    className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-[border-color,box-shadow] duration-150 focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              {/* Reflections */}
              <div className="space-y-1.5">
                <label
                  htmlFor="journal-reflections"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Daily reflections (optional)
                </label>
                <textarea
                  id="journal-reflections"
                  rows={2}
                  value={dailyReflections}
                  onChange={(e) => setDailyReflections(e.target.value)}
                  placeholder="Key takeaways for your weekly accomplishment report…"
                  className="w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-[border-color,box-shadow] duration-150 focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none sm:text-sm"
                />
              </div>

              {/* Proof Attachments (Q3) */}
              <AttachmentUploader
                placementId={activePlacement.id}
                accomplishmentId={existingEntry?.id ?? null}
                attachments={existingEntry?.attachments ?? []}
              />

              {/* Feedback + Save Row */}
              {feedback && (
                <p
                  role={feedback.kind === 'err' ? 'alert' : 'status'}
                  className={`rounded-[10px] px-3 py-2 text-xs font-medium ${
                    feedback.kind === 'err'
                      ? 'bg-[var(--status-flagged-bg)] text-[var(--status-flagged-fg)]'
                      : 'bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]'
                  }`}
                >
                  {feedback.text}
                </p>
              )}

              <div className="sticky bottom-[82px] z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 rounded-b-[14px] border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-4 py-3 backdrop-blur-md sm:static sm:mx-0 sm:rounded-none sm:border-t-0 sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-1 sm:backdrop-blur-none">
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  {existingEntry && (
                    <span className="tabular-nums rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-medium text-[var(--text-secondary)]">
                      v{existingEntry.version}
                    </span>
                  )}
                  {draftSavedAt && (
                    <span className="inline-flex items-center gap-1">
                      <Check className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                      {draftSavedAt}
                    </span>
                  )}
                </div>

                <Button type="submit" disabled={saveMutation.isPending} className="min-h-11 flex-1 sm:flex-none">
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {saveMutation.isPending
                    ? 'Saving…'
                    : existingEntry
                      ? 'Update Entry'
                      : 'Save Entry'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* PREVIOUS ENTRIES LIST */}
      {activeTab === 'entries' && (
        <Card key="journal-entries" className="animate-panel-in">
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <Input
                  aria-label="Search journal entries"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks, skills, or dates…"
                  className="pl-9"
                />
              </div>

              {tagFilter && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setTagFilter(null)}
                >
                  Clear tag: {tagFilter}
                </Button>
              )}
            </div>

            {allTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {allTags.slice(0, 12).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTagFilter((prev) => (prev === tag ? null : tag))}
                    className={`pressable rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      tagFilter === tag
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}

            {entriesLoading ? (
              <div className="h-24 rounded-[10px] bg-[var(--bg-subtle)]" />
            ) : filteredEntries.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
                No journal entries match your filter yet.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {filteredEntries.map((entry) => {
                  const tags = [
                    ...(entry.projects_handled ?? []),
                    ...(entry.skills_learned ?? []),
                    ...(entry.technologies_used ?? []),
                  ].slice(0, 4);

                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setEntryDate(entry.entry_date);
                          setActiveTab('editor');
                        }}
                        className="pressable hover-surface flex w-full flex-col gap-1.5 rounded-[10px] px-2 py-3 text-left"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                              {formatJournalDateFriendly(entry.entry_date)}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                entry.visibility === 'shareable'
                                  ? 'bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]'
                                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {entry.visibility === 'shareable' ? (
                                <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                              ) : (
                                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                              )}
                              {entry.visibility === 'shareable' ? 'Shareable' : 'Private'}
                            </span>
                            {entry.attachments.length > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                                <Paperclip className="h-2.5 w-2.5" aria-hidden="true" />
                                {entry.attachments.length}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-[var(--accent-primary)]">
                            Open entry
                          </span>
                        </div>

                        <p className="line-clamp-2 text-xs text-[var(--text-secondary)]">
                          {entry.tasks_performed || 'No tasks summary written yet.'}
                        </p>

                        {tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {tags.map((t) => (
                              <span
                                key={t}
                                className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
