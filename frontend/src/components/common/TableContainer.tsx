import React from 'react';

/**
 * Standard Table Container & Header Conventions for SBU System.
 * 
 * STANDARD BEHAVIORS FOR ALL EXISTING AND FUTURE TABLES:
 * 1. Viewport Container: max-h-[520px] (or [420px]/[380px] for compact cards), scrollable X and Y, rounded-xl, bordered.
 * 2. Sticky Header: sticky top-0, background blur backdrop, subtle shadow, clean font-medium header text.
 * 3. Uniform Cell Scale: py-2.5 px-3 padding, text-xs font, row hover transitions.
 */

interface TableContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  maxHeight?: string;
  children: React.ReactNode;
  className?: string;
}

export const TableContainer: React.FC<TableContainerProps> = ({
  maxHeight = 'max-h-[520px]',
  children,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`${maxHeight} overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const TableThead: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  children,
  className = '',
  ...props
}) => {
  return (
    <thead
      className={`sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800 ${className}`}
      {...props}
    >
      {children}
    </thead>
  );
};
