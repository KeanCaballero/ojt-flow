import { useEffect, useRef, useState } from 'react';

const EDGE_ZONE_PX = 30;
const TRIGGER_DISTANCE_PX = 76;
const TRIGGER_VELOCITY = 0.35; // px / ms
const MAX_PULL_PX = 110;

export interface EdgeSwipeBackState {
  pullPx: number;
  pullProgress: number; // 0..1
}

/**
 * Left-edge swipe-back gesture for mobile web/PWA navigation.
 * Engages only when a single touch starts within 30px of the left viewport edge
 * and ignores vertical scroll intent.
 */
export function useEdgeSwipeBack({
  enabled,
  onBack,
}: {
  enabled: boolean;
  onBack: () => void;
}): EdgeSwipeBackState {
  const [pullPx, setPullPx] = useState(0);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!enabled) {
      setPullPx(0);
      return;
    }

    let tracking = false;
    let lockedHorizontal = false;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let currentDx = 0;

    const reset = () => {
      tracking = false;
      lockedHorizontal = false;
      currentDx = 0;
      setPullPx(0);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (!touch || touch.clientX > EDGE_ZONE_PX) return;
      tracking = true;
      lockedHorizontal = false;
      startX = touch.clientX;
      startY = touch.clientY;
      startTime = Date.now();
      currentDx = 0;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = Math.abs(touch.clientY - startY);

      if (!lockedHorizontal) {
        if (dx < 8 && dy < 8) return;
        if (dx <= 0 || dy > dx * 0.75) {
          reset();
          return;
        }
        lockedHorizontal = true;
      }

      if (dx <= 0) {
        currentDx = 0;
        setPullPx(0);
        return;
      }

      currentDx = dx;
      setPullPx(Math.min(MAX_PULL_PX, dx));
    };

    const onTouchEnd = () => {
      if (!tracking) return;
      const dx = currentDx;
      const elapsed = Math.max(1, Date.now() - startTime);
      const velocity = dx / elapsed;
      const shouldGoBack =
        lockedHorizontal && (dx >= TRIGGER_DISTANCE_PX || (dx >= 32 && velocity > TRIGGER_VELOCITY));
      reset();
      if (shouldGoBack) {
        onBackRef.current();
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', reset, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', reset);
    };
  }, [enabled]);

  return {
    pullPx,
    pullProgress: Math.min(1, pullPx / TRIGGER_DISTANCE_PX),
  };
}
