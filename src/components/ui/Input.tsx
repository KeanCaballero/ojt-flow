import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, hasError = false, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      className={cn(
        'min-h-11 w-full rounded-[10px] border bg-[var(--bg-surface)] px-3.5 py-2.5 text-base text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.02)] sm:text-[15px]',
        'placeholder:text-[var(--text-muted)]',
        'transition-[border-color,box-shadow] duration-150 ease-[var(--ease-out)]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        hasError
          ? 'border-[var(--status-flagged-fg)] focus:ring-[3px] focus:ring-[var(--status-flagged-fg)]/20 focus:outline-none'
          : 'border-[var(--border-hairline)] focus:border-[var(--accent-primary)] focus:ring-[3px] focus:ring-[var(--focus-ring)] focus:outline-none',
        className,
      )}
      {...props}
    />
  ),
);

Input.displayName = 'Input';
