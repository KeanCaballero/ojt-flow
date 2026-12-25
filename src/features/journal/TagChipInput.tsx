import { normalizeTagList } from '@shared/domain';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';

export interface TagChipInputProps {
  id: string;
  label: string;
  placeholder: string;
  values: string[];
  onChange: (next: string[]) => void;
  suggestions?: readonly string[];
}

export function TagChipInput({
  id,
  label,
  placeholder,
  values,
  onChange,
  suggestions = [],
}: TagChipInputProps) {
  const [draft, setDraft] = useState('');

  const addTag = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    onChange(normalizeTagList([...values, trimmed]));
    setDraft('');
  };

  const removeTag = (tagToRemove: string) => {
    onChange(values.filter((v) => v !== tagToRemove));
  };

  const unusedSuggestions = suggestions.filter(
    (s) => !values.some((v) => v.toLowerCase() === s.toLowerCase()),
  );

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-[var(--text-secondary)]">
        {label}
      </label>

      <div className="flex flex-wrap items-center gap-1.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 focus-within:border-[var(--accent-primary)]">
        {values.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] pl-3 pr-1.5 py-1 text-xs font-medium text-[var(--text-primary)]"
          >
            {tag}
            <button
              type="button"
              onClick={() => removeTag(tag)}
              aria-label={`Remove ${tag}`}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </span>
        ))}

        <input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              addTag(draft);
            } else if (e.key === 'Backspace' && draft === '' && values.length > 0) {
              removeTag(values[values.length - 1]!);
            }
          }}
          onBlur={() => {
            if (draft.trim()) addTag(draft);
          }}
          placeholder={values.length === 0 ? placeholder : 'Add more…'}
          className="min-w-[120px] flex-1 bg-transparent px-1 py-1 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />
      </div>

      {unusedSuggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {unusedSuggestions.slice(0, 5).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => addTag(s)}
              className="pressable inline-flex min-h-9 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-xs text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
