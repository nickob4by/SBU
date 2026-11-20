import { useEffect } from 'react';

let activeLockCount = 0;
let prevBodyOverflow = '';
let prevBodyPaddingRight = '';

/**
 * Ref-counted scroll lock for modals and overlays.
 * Locks `document.body` only while an overlay is open and compensates for any
 * disappearing scrollbar width via temporary `padding-right` (avoiding permanent
 * root `scrollbar-gutter: stable` overhead during normal scrolling).
 */
export function useBodyScrollLock(isLocked: boolean): void {
  useEffect(() => {
    if (!isLocked || typeof document === 'undefined') return;

    if (activeLockCount === 0) {
      prevBodyOverflow = document.body.style.overflow;
      prevBodyPaddingRight = document.body.style.paddingRight;

      const rawGap = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
      if (rawGap > 0) {
        const zoomFactor =
          Number.parseFloat(getComputedStyle(document.documentElement).zoom || '1') || 1;
        const compensatedPx = Math.round((rawGap / zoomFactor) * 100) / 100;
        const computedPaddingRight = Number.parseFloat(
          getComputedStyle(document.body).paddingRight || '0'
        );
        document.body.style.paddingRight = `${computedPaddingRight + compensatedPx}px`;
      }

      document.body.style.overflow = 'hidden';
    }
    activeLockCount += 1;

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        document.body.style.overflow = prevBodyOverflow;
        document.body.style.paddingRight = prevBodyPaddingRight;
      }
    };
  }, [isLocked]);
}
