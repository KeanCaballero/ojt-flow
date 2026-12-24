import {
  findProgramOption,
  OTHER_PROGRAM_VALUE,
  PROGRAM_CATEGORIES,
} from '@shared/domain';
import { useState } from 'react';
import { Input } from '@/components/ui/Input';

export interface CourseProgramSelectProps {
  id: string;
  value: string;
  onChange: (value: string, suggestedHours?: number) => void;
  placeholder?: string;
}

export function CourseProgramSelect({
  id,
  value,
  onChange,
  placeholder = 'Select your course / program (optional)',
}: CourseProgramSelectProps) {
  const matchedOption = findProgramOption(value);
  const [customMode, setCustomMode] = useState(false);

  const isOtherSelected = customMode || (value.trim().length > 0 && !matchedOption);
  const selectValue = isOtherSelected
    ? OTHER_PROGRAM_VALUE
    : (matchedOption?.name ?? '');

  const handleSelectChange = (next: string) => {
    if (next === OTHER_PROGRAM_VALUE) {
      setCustomMode(true);
      if (matchedOption) {
        onChange('');
      }
      return;
    }

    setCustomMode(false);
    if (!next) {
      onChange('');
      return;
    }

    const found = findProgramOption(next);
    onChange(next, found?.suggestedHours);
  };

  return (
    <div className="space-y-2">
      <select
        id={id}
        value={selectValue}
        onChange={(e) => handleSelectChange(e.target.value)}
        className="min-h-11 w-full rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-base text-[var(--text-primary)] transition-[border-color,box-shadow] duration-150 focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none sm:text-sm"
      >
        <option value="">{placeholder}</option>
        {PROGRAM_CATEGORIES.map((category) => (
          <optgroup key={category.id} label={category.label}>
            {category.programs.map((program) => (
              <option key={program.name} value={program.name}>
                {program.name}
              </option>
            ))}
          </optgroup>
        ))}
        <option value={OTHER_PROGRAM_VALUE}>Other (specify your program)</option>
      </select>

      {isOtherSelected && (
        <Input
          id={`${id}-custom`}
          aria-label="Custom course or program"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type your course or program (e.g., BS Aviation, AB Economics)"
        />
      )}
    </div>
  );
}
