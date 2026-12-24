import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import {
  forwardRef,
  useRef,
  type ComponentPropsWithoutRef,
  type ElementRef,
  type PointerEvent as ReactPointerEvent,
} from 'react';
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

const SWIPE_DISMISS_DISTANCE = 92;
const SWIPE_DISMISS_VELOCITY = 0.11;

export const SheetContent = forwardRef<
  ElementRef<typeof DialogPrimitive.Content>,
  SheetContentProps
>(({ className, children, side = 'bottom', ...props }, forwardedRef) => {
  const localRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragState = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startTime: number;
    currentY: number;
  }>({ active: false, pointerId: null, startY: 0, startTime: 0, currentY: 0 });

  const setRefs = (node: HTMLDivElement | null) => {
    localRef.current = node;
    if (typeof forwardedRef === 'function') {
      forwardedRef(node);
    } else if (forwardedRef) {
      forwardedRef.current = node;
    }
  };

  // Emil Kowalski Vaul-style swipe-to-dismiss with momentum & upward boundary damping
  const onHandlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (side !== 'bottom' || dragState.current.active) return;
    dragState.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startTime: Date.now(),
      currentY: 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (localRef.current) {
      localRef.current.style.transition = 'none';
    }
  };

  const onHandlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragState.current;
    if (!state.active || state.pointerId !== e.pointerId || !localRef.current) return;
    const rawDelta = e.clientY - state.startY;
    // Rubber-band friction when dragging upward past top boundary
    const damped = rawDelta < 0 ? -Math.pow(Math.abs(rawDelta), 0.65) : rawDelta;
    state.currentY = rawDelta;
    localRef.current.style.transform = `translateY(${damped}px)`;
  };

  const onHandlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragState.current;
    if (!state.active || state.pointerId !== e.pointerId || !localRef.current) return;
    state.active = false;
    state.pointerId = null;

    const elapsed = Math.max(1, Date.now() - state.startTime);
    const velocity = state.currentY / elapsed;
    const shouldDismiss =
      state.currentY >= SWIPE_DISMISS_DISTANCE ||
      (state.currentY > 24 && velocity > SWIPE_DISMISS_VELOCITY);

    if (shouldDismiss) {
      localRef.current.style.transition = 'transform 190ms var(--ease-drawer)';
      localRef.current.style.transform = 'translateY(100%)';
      window.setTimeout(() => {
        closeBtnRef.current?.click();
      }, 150);
    } else {
      localRef.current.style.transition = 'transform 220ms var(--ease-drawer)';
      localRef.current.style.transform = 'translateY(0)';
    }
  };

  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={setRefs}
        className={cn(
          'fixed z-50 border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-floating)] focus:outline-none',
          side === 'bottom' &&
            'animate-sheet-bottom-in inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[22px] border-t px-5 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)] sm:max-w-[460px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[20px] sm:border sm:p-6 sm:animate-dialog-in',
          side === 'right' &&
            'animate-sheet-right-in inset-y-0 right-0 w-full max-w-[480px] overflow-y-auto border-l p-6',
          className,
        )}
        {...props}
      >
        {side === 'bottom' && (
          <div
            onPointerDown={onHandlePointerDown}
            onPointerMove={onHandlePointerMove}
            onPointerUp={onHandlePointerEnd}
            onPointerCancel={onHandlePointerEnd}
            aria-hidden="true"
            className="mx-auto mb-2 flex h-7 w-full cursor-grab items-center justify-center touch-none active:cursor-grabbing sm:hidden"
          >
            <span className="h-1.5 w-11 rounded-full bg-[var(--border-hairline)]" />
          </div>
        )}
        {children}
        <DialogPrimitive.Close
          ref={closeBtnRef}
          aria-label="Close panel"
          className="pressable hover-surface absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[var(--text-secondary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
});
SheetContent.displayName = 'SheetContent';
