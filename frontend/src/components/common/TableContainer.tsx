import React, { useEffect, useState } from 'react';

/**
 * Standard Table Container, Header, Body, Footer, and Sticky Scroll Shadow Conventions.
 */

export const TABLE_FRAME_CLASS =
  'rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden';

export const TABLE_HEAD_CLASS =
  'sticky top-0 z-10 bg-slate-50/80 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200/80 dark:border-slate-800 shadow-[inset_0_-1px_0_0_rgba(226,232,240,0.8)] dark:shadow-[inset_0_-1px_0_0_rgba(30,41,59,1)] font-sans text-xs font-semibold text-slate-600 dark:text-slate-400';

export const TABLE_BODY_CLASS =
  'divide-y divide-slate-100 dark:divide-slate-800/60 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300';

export const TABLE_FOOT_CLASS =
  'sticky bottom-0 z-10 bg-slate-50/90 dark:bg-slate-800/95 border-t border-slate-200/80 dark:border-slate-700 shadow-[inset_0_1px_0_0_rgba(226,232,240,0.8)] dark:shadow-[inset_0_1px_0_0_rgba(51,65,85,1)] font-semibold text-xs text-slate-800 dark:text-slate-100';

export const STICKY_LEFT_SHADOW_CLASS = 'shadow-[4px_0_12px_-4px_rgba(15,23,42,0.06)]';
export const STICKY_RIGHT_SHADOW_CLASS = 'shadow-[-4px_0_12px_-4px_rgba(15,23,42,0.06)]';

export function useHorizontalScrollShadow(
  scrollRef: React.RefObject<HTMLDivElement | null>,
  recheckKey?: unknown
): { canScrollLeft: boolean; canScrollRight: boolean } {
  const [shadows, setShadows] = useState({ canScrollLeft: false, canScrollRight: false });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const update = () => {
      const canScrollLeft = el.scrollLeft > 1;
      const canScrollRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setShadows((prev) =>
        prev.canScrollLeft === canScrollLeft && prev.canScrollRight === canScrollRight
          ? prev
          : { canScrollLeft, canScrollRight }
      );
    };

    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(update);
      observer.observe(el);
      if (el.firstElementChild) {
        observer.observe(el.firstElementChild);
      }
    }

    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      observer?.disconnect();
    };
  }, [scrollRef, recheckKey]);

  return shadows;
}

interface TableContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  maxHeight?: string;
  noVerticalScroll?: boolean;
  children: React.ReactNode;
  className?: string;
  wrapperClassName?: string;
  scrollRef?: React.Ref<HTMLDivElement>;
}

export const TableContainer: React.FC<TableContainerProps> = ({
  maxHeight = 'max-h-[520px]',
  noVerticalScroll = false,
  children,
  className = '',
  wrapperClassName = '',
  scrollRef,
  ...props
}) => {
  const heightAndOverflow = noVerticalScroll
    ? 'overflow-x-auto'
    : `${maxHeight} overflow-y-auto overflow-x-auto`;

  return (
    <div className={`${TABLE_FRAME_CLASS} ${wrapperClassName}`.trim()}>
      <div
        ref={scrollRef}
        className={`${heightAndOverflow} scrollbar-thin focus-visible:outline-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 ${className}`.trim()}
        {...props}
      >
        {children}
      </div>
    </div>
  );
};

export const TableThead: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <thead className={`${TABLE_HEAD_CLASS} ${className}`.trim()} {...props}>
      {children}
    </thead>
  );
};

export interface TableCellStyleOptions {
  selected?: boolean;
  /** Retained for backward-compatibility with existing callers; vertical borders are never rendered. */
  edge?: 'auto' | 'first' | 'last' | 'none';
  /** Use opaque background for sticky columns so scrolling content does not bleed through. */
  stickyOpaque?: boolean;
}

export function getTableRowClass(interactive = true, selected = false): string {
  const cursor = interactive
    ? 'cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600 dark:focus-visible:outline-teal-400 '
    : '';
  const hoverAndSelected = selected
    ? 'bg-teal-50/60 dark:bg-teal-950/35 hover:bg-teal-50/80 dark:hover:bg-teal-950/50'
    : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/50';
  return `group ${cursor}${hoverAndSelected} transition-colors`;
}

export function getClickableRowProps(
  onActivate: () => void
): Pick<React.HTMLAttributes<HTMLTableRowElement>, 'tabIndex' | 'onKeyDown'> {
  return {
    tabIndex: 0,
    onKeyDown: (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        target !== e.currentTarget &&
        target.closest('button, a, input, select, textarea, [role="button"]')
      ) {
        return;
      }
      e.preventDefault();
      onActivate();
    },
  };
}

export function getTableCellClass({
  selected = false,
  stickyOpaque = false,
}: TableCellStyleOptions = {}): string {
  if (!stickyOpaque) {
    return selected ? 'bg-teal-50/60 dark:bg-teal-950/35 transition-colors' : '';
  }

  return selected
    ? 'bg-teal-50 dark:bg-teal-950 group-hover:bg-teal-50 dark:group-hover:bg-teal-950 transition-colors'
    : 'bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 transition-colors';
}
