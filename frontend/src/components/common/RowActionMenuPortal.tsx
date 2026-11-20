import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clampViewportRect, getPageZoom, toZoomedCssCoord } from '../../utils/zoomPosition';

export interface RowActionMenuState<T> {
  anchorRect: { top: number; bottom: number; left: number; right: number };
  containerBottom: number;
  item: T;
  key: string | number;
  portalTarget?: Element | null;
}

interface RowActionMenuPortalProps<T> {
  menu: RowActionMenuState<T> | null;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  onClose: () => void;
  fallbackWidth?: number;
  className?: string;
  children: (item: T, requestClose: () => void) => React.ReactNode;
}

/**
 * Portal-based row action dropdown popover with automatic bottom-row upward flip,
 * dynamic origin-aware scale/fade transitions (150ms open / 100ms close), and
 * zoom-adjusted fixed coordinates.
 */
export function RowActionMenuPortal<T>({
  menu,
  scrollContainerRef,
  onClose,
  fallbackWidth = 220,
  className = '',
  children,
}: RowActionMenuPortalProps<T>) {
  const [rendered, setRendered] = useState<RowActionMenuState<T> | null>(menu);
  const [isClosing, setIsClosing] = useState(false);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number; flipped: boolean } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (menu) {
      setRendered(menu);
      setIsClosing(false);
      setMenuPos(null);
      return;
    }

    if (rendered) {
      setIsClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        setRendered(null);
        setIsClosing(false);
        setMenuPos(null);
        closeTimerRef.current = null;
      }, 100);
    }

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
    // Intentionally sync rendered snapshot only when parent `menu` opens, swaps target, or closes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu]);

  useLayoutEffect(() => {
    if (!rendered || !menuRef.current) {
      return;
    }
    const zoom = getPageZoom();
    const width = (menuRef.current.offsetWidth || fallbackWidth) * zoom;
    const height = (menuRef.current.offsetHeight || 180) * zoom;
    const effectiveBottom = Math.min(window.innerHeight - 12, rendered.containerBottom - 8);
    const fitsBelow = rendered.anchorRect.bottom + 6 + height <= effectiveBottom;
    const fitsAbove = rendered.anchorRect.top - 6 - height >= 12;
    const flipped = !fitsBelow && fitsAbove;

    const rawX = rendered.anchorRect.right - width;
    const rawY = flipped
      ? rendered.anchorRect.top - height - 6
      : rendered.anchorRect.bottom + 6;

    const { x, y } = clampViewportRect(rawX, rawY, width, height, 12);
    setMenuPos({ left: x, top: y, flipped });
  }, [rendered, fallbackWidth]);

  useEffect(() => {
    if (!menu) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-row-menu-trigger="true"]')) return;
      if (menuRef.current && !menuRef.current.contains(target)) {
        onClose();
      }
    };
    const handleScrollOrResize = () => onClose();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const scrollEl = scrollContainerRef.current;

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize);
    scrollEl?.addEventListener('scroll', handleScrollOrResize);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize);
      scrollEl?.removeEventListener('scroll', handleScrollOrResize);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menu, onClose, scrollContainerRef]);

  if (!rendered) return null;

  const top = menuPos?.top ?? rendered.anchorRect.bottom + 6;
  const left = menuPos?.left ?? rendered.anchorRect.right - fallbackWidth;
  const transformOrigin = menuPos?.flipped ? 'bottom right' : 'top right';
  const animClass = isClosing ? 'sbu-popover-exit' : menuPos ? 'sbu-popover-enter' : 'opacity-0';

  return createPortal(
    <div
      key={rendered.key}
      ref={menuRef}
      role="menu"
      style={{
        position: 'fixed',
        top: `${toZoomedCssCoord(top)}px`,
        left: `${toZoomedCssCoord(left)}px`,
        transformOrigin,
        maxHeight: 'calc((100dvh / var(--app-zoom)) - 32px)',
      }}
      onClick={(e) => e.stopPropagation()}
      className={`z-50 overflow-y-auto scrollbar-thin ${animClass} ${className}`}
    >
      {children(rendered.item, onClose)}
    </div>,
    rendered.portalTarget ?? document.body
  );
}
