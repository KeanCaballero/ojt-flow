import { Slot } from '@radix-ui/react-slot';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
export type ButtonSize = 'md' | 'sm' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] border border-transparent shadow-[var(--shadow-primary-btn)] hover:bg-[var(--accent-primary-hover)]',
  secondary:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover-surface',
  ghost:
    'bg-transparent text-[var(--text-secondary)] border border-transparent hover-surface hover:text-[var(--text-primary)]',
  destructive:
    'bg-[var(--status-flagged-fg)] text-white border border-transparent shadow-[0_1px_2px_rgba(190,18,60,0.2)] hover:opacity-90',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-11 px-4 py-2.5 text-sm font-medium rounded-[10px]',
  sm: 'min-h-9 px-3 py-1.5 text-xs font-medium rounded-[8px]',
  icon: 'min-h-11 min-w-11 p-0 rounded-[10px]',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(
          'pressable inline-flex items-center justify-center gap-2 whitespace-nowrap select-none',
          'transition-[transform,background-color,color,opacity] duration-150 ease-[var(--ease-out)]',
          'disabled:pointer-events-none disabled:opacity-50',
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className,
        )}
        {...props}
      />
    );
  },
);

Button.displayName = 'Button';
