import type { ReportOptions, ReportType } from '@shared/domain';
import { Check, Plus, Sparkles, Trash2, Wand2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export interface CustomDtrTemplate {
  id: string;
  name: string;
  headerTitle: string;
  reportType: ReportType;
  options: ReportOptions;
}

const STORAGE_PREFIX = 'ojt-flow-custom-templates:';

function loadTemplates(userId: string | undefined): CustomDtrTemplate[] {
  if (!userId || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomDtrTemplate[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTemplates(userId: string | undefined, list: CustomDtrTemplate[]): void {
  if (!userId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function CustomTemplateBuilder({
  userId,
  currentReportType,
  currentHeaderTitle,
  currentOptions,
  activeCustomId,
  onApply,
}: {
  userId: string | undefined;
  currentReportType: ReportType;
  currentHeaderTitle: string;
  currentOptions: ReportOptions;
  activeCustomId: string | null;
  onApply: (tpl: CustomDtrTemplate | null) => void;
}) {
  const [templates, setTemplates] = useState<CustomDtrTemplate[]>(() => loadTemplates(userId));
  const [openCreator, setOpenCreator] = useState(false);
  const [name, setName] = useState('');
  const [headerTitle, setHeaderTitle] = useState(currentHeaderTitle);

  useEffect(() => {
    setTemplates(loadTemplates(userId));
  }, [userId]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanTitle = headerTitle.trim() || currentHeaderTitle;
    if (!cleanName) {
      toast.error('Give your custom template a name.');
      return;
    }

    const nextTpl: CustomDtrTemplate = {
      id: `custom-${Date.now()}`,
      name: cleanName,
      headerTitle: cleanTitle,
      reportType: currentReportType,
      options: { ...currentOptions },
    };

    const nextList = [nextTpl, ...templates].slice(0, 8);
    setTemplates(nextList);
    saveTemplates(userId, nextList);
    onApply(nextTpl);
    setName('');
    setOpenCreator(false);
    toast.success(`Saved custom template "${cleanName}"`);
  };

  const handleDelete = (id: string) => {
    const nextList = templates.filter((t) => t.id !== id);
    setTemplates(nextList);
    saveTemplates(userId, nextList);
    if (activeCustomId === id) {
      onApply(null);
    }
    toast.success('Custom template removed');
  };

  return (
    <div className="space-y-3 border-t border-[var(--border-hairline)] pt-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
          <Wand2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          Custom DTR Template Builder
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            setHeaderTitle(currentHeaderTitle);
            setOpenCreator((v) => !v);
          }}
        >
          {openCreator ? (
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {openCreator ? 'Close Builder' : 'Save Current as Template'}
        </Button>
      </div>

      {openCreator && (
        <form
          onSubmit={handleSave}
          className="animate-panel-in grid gap-2.5 rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 sm:grid-cols-12"
        >
          <div className="space-y-1 sm:col-span-5">
            <label htmlFor="custom-tpl-name" className="block text-[11px] font-medium text-[var(--text-secondary)]">
              Preset Name
            </label>
            <Input
              id="custom-tpl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., PUP BSCS CSC-48"
              required
            />
          </div>
          <div className="space-y-1 sm:col-span-5">
            <label htmlFor="custom-tpl-title" className="block text-[11px] font-medium text-[var(--text-secondary)]">
              Custom Document Header Title
            </label>
            <Input
              id="custom-tpl-title"
              value={headerTitle}
              onChange={(e) => setHeaderTitle(e.target.value)}
              placeholder="DAILY TIME RECORD — COLLEGE OF COMPUTER STUDIES"
              required
            />
          </div>
          <div className="flex items-end sm:col-span-2">
            <Button type="submit" className="w-full">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Save
            </Button>
          </div>
        </form>
      )}

      {templates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {templates.map((tpl) => {
            const active = activeCustomId === tpl.id;
            return (
              <div
                key={tpl.id}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--status-self-bg)] text-[var(--status-self-fg)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApply(active ? null : tpl)}
                  className="inline-flex items-center gap-1 font-medium"
                >
                  {active && <Check className="h-3 w-3" aria-hidden="true" />}
                  {tpl.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete template ${tpl.name}`}
                  onClick={() => handleDelete(tpl.id)}
                  className="ml-0.5 rounded-full p-0.5 opacity-65 transition-opacity hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
