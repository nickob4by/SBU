import React from 'react';

export type IconBoxVariant = 'teal' | 'amber' | 'rose' | 'emerald' | 'slate';

interface IconBoxProps {
  variant?: IconBoxVariant;
  className?: string;
  children: React.ReactNode;
}

const VARIANT_CLASSES: Record<IconBoxVariant, string> = {
  teal: 'bg-teal-50 dark:bg-teal-950/50 text-[#006784] dark:text-teal-400 border-teal-500/15 dark:border-teal-400/20',
  amber:
    'bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/15 dark:border-amber-400/20',
  rose: 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/15 dark:border-rose-400/20',
  emerald:
    'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/15 dark:border-emerald-400/20',
  slate:
    'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/60',
};

/**
 * Uniform w-9 h-9 rounded-xl icon container for modal headers, KPI cards,
 * and primary section titles.
 */
export const IconBox: React.FC<IconBoxProps> = ({
  variant = 'teal',
  className = '',
  children,
}) => {
  return (
    <div
      className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border ${VARIANT_CLASSES[variant]} ${className}`.trim()}
    >
      {children}
    </div>
  );
};
