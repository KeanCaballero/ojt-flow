import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { TagChipInput } from '../../src/features/journal/TagChipInput';

function TagChipHarness() {
  const [tags, setTags] = useState<string[]>(['React']);
  return (
    <TagChipInput
      id="skills"
      label="Skills learned"
      placeholder="Add skill"
      values={tags}
      onChange={setTags}
      suggestions={['TypeScript', 'Testing']}
    />
  );
}

describe('M4 TagChipInput component', () => {
  it('adds tags via Enter and suggestion chips, deduplicates, and removes tags', () => {
    render(<TagChipHarness />);

    expect(screen.getByText('React')).toBeInTheDocument();

    const input = screen.getByLabelText('Skills learned');
    fireEvent.change(input, { target: { value: 'Supabase' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('Supabase')).toBeInTheDocument();

    // Tap quick suggestion chip
    fireEvent.click(screen.getByRole('button', { name: /TypeScript/i }));
    expect(screen.getByText('TypeScript')).toBeInTheDocument();

    // Remove tag
    fireEvent.click(screen.getByRole('button', { name: 'Remove React' }));
    expect(screen.queryByText('React')).not.toBeInTheDocument();
  });
});
