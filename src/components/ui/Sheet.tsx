import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from 'react';
import { cn } from '@/lib/cn';
import { DialogOverlay } from './Dialog';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export const SheetTitle = DialogPrimitive.Title;
export const SheetDescription = DialogPrimitive.Description;

interface SheetContentProps extends ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  side?: 'bottom' | 'right';
}

export const SheetContent = forwardRef<
  ElementRef<typeof DialogPrimitive.Content>,
  SheetContentProps
>(({ className, children, side = 'bottom', ...props }, ref) => (
  <DialogPrimitive.Portal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        'fixed z-50 border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-floating)] focus:outline-none',
        side === 'bottom' &&
          'animate-sheet-bottom-in safe-bottom inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-[20px] border-t p-5',
        side === 'right' &&
          'animate-sheet-right-in inset-y-0 right-0 w-full max-w-[480px] overflow-y-auto border-l p-6',
        className,
      )}
      {...props}
    >
      {side === 'bottom' && (
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1 w-10 rounded-full bg-[var(--border-hairline)]"
        />
      )}
      {children}
      <DialogPrimitive.Close
        aria-label="Close panel"
        className="pressable hover-surface absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[var(--text-secondary)]"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
));
SheetContent.displayName = 'SheetContent';
