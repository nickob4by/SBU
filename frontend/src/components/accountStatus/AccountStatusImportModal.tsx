import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ShieldAlert,
  Upload,
  Calendar,
} from 'lucide-react';
import {
  ACCOUNT_STATUS_META,
  ACCOUNT_STATUS_OPTIONS,
  AccountStatusParsePreview,
  LONG_MONTHS,
  formatLongPeriod,
} from '../../types/accountStatus';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';
import { RoundedSelect, RoundedSelectOption } from '../common/RoundedSelect';

interface AccountStatusImportModalProps {
  isOpen: boolean;
  preview: AccountStatusParsePreview | null;
  existingPeriods: string[];
  defaultPeriod?: string | null;
  isImporting: boolean;
  onClose: () => void;
  onConfirmImport: (period: string, preserveManualOverrides: boolean) => Promise<void>;
}

const MONTH_OPTIONS: RoundedSelectOption[] = LONG_MONTHS.map((label, idx) => ({
  value: String(idx + 1).padStart(2, '0'),
  label,
}));

export const AccountStatusImportModal: React.FC<AccountStatusImportModalProps> = ({
  isOpen,
  preview,
  existingPeriods,
  defaultPeriod,
  isImporting,
  onClose,
  onConfirmImport,
}) => {
  const [initialDefault] = useState(() => {
    if (defaultPeriod && /^\d{4}-\d{2}$/.test(defaultPeriod)) {
      return { year: defaultPeriod.slice(0, 4), month: defaultPeriod.slice(5, 7) };
    }
    const now = new Date();
    return {
      year: String(now.getFullYear()),
      month: String(now.getMonth() + 1).padStart(2, '0'),
    };
  });

  const [selectedYear, setSelectedYear] = useState(initialDefault.year);
  const [selectedMonth, setSelectedMonth] = useState(initialDefault.month);
  const [preserveManualOverrides, setPreserveManualOverrides] = useState(true);

  const [currentYr] = useState(() => new Date().getFullYear());

  const yearOptions: RoundedSelectOption[] = useMemo(() => {
    const yrs = new Set<number>([currentYr - 1, currentYr, currentYr + 1]);
    for (const p of existingPeriods) {
      const y = Number(p.slice(0, 4));
      if (Number.isFinite(y)) yrs.add(y);
    }
    yrs.add(Number(selectedYear));
    return Array.from(yrs)
      .sort((a, b) => b - a)
      .map((y) => ({ value: String(y), label: String(y) }));
  }, [currentYr, existingPeriods, selectedYear]);

  if (!preview) return null;

  const targetPeriod = `${selectedYear}-${selectedMonth}`;
  const periodExists = existingPeriods.includes(targetPeriod);
  const manualConflicts = preview.overrideConflictsByPeriod?.[targetPeriod] ?? 0;

  const { summaryCounts } = preview;
  const countForStatus = (status: string) => {
    if (status === 'ACTIVE') return summaryCounts.active;
    if (status === 'EXPIRED') return summaryCounts.expired;
    if (status === 'DORMANT') return summaryCounts.dormant;
    return summaryCounts.neverLoaded;
  };

  return (
    <NativeModalDialog
      isOpen={isOpen}
      onRequestClose={() => {
        if (!isImporting) onClose();
      }}
      labelledBy="account-status-import-title"
      maxWidthClass="w-full sm:max-w-xl"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <IconBox variant="teal">
            <FileSpreadsheet className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="min-w-0">
            <h3
              id="account-status-import-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white truncate"
            >
              Confirm Monthly Snapshot Import
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {preview.filename} · Sheet:{' '}
              <span className="font-mono font-medium text-teal-700 dark:text-teal-400">
                {preview.sheetName}
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isImporting}
          onClick={onClose}
          aria-label="Close import preview"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-5 space-y-4 overflow-y-auto scrollbar-thin">
        {/* Reporting Period Selection */}
        <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/90 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Target Reporting Period</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Reporting Month
              </label>
              <RoundedSelect
                value={selectedMonth}
                options={MONTH_OPTIONS}
                onChange={setSelectedMonth}
                ariaLabel="Reporting Month"
                wrapperClassName="w-full"
                triggerClassName="w-full"
                menuWidthClass="w-full min-w-[180px]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Reporting Year
              </label>
              <RoundedSelect
                value={selectedYear}
                options={yearOptions}
                onChange={setSelectedYear}
                ariaLabel="Reporting Year"
                wrapperClassName="w-full"
                triggerClassName="w-full"
                menuWidthClass="w-full min-w-[140px]"
              />
            </div>
          </div>

          {periodExists && (
            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200/90 dark:border-amber-800/70 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <span>
                A workbook already exists for <strong>{formatLongPeriod(targetPeriod)}</strong>. Confirming will replace that month&apos;s snapshot.
              </span>
            </div>
          )}
        </div>

        {/* Detected Row Summary Banner */}
        <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
            <div>
              <p className="text-xs font-semibold text-teal-900 dark:text-teal-200">
                Workbook schema validated
              </p>
              <p className="text-[11px] text-teal-700 dark:text-teal-300/90">
                Snapshot period:{' '}
                <span className="font-mono font-semibold">{targetPeriod}</span>
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="font-display text-xl font-bold text-teal-800 dark:text-teal-200 tabular-nums">
              {preview.totalRows.toLocaleString()}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-700/80 dark:text-teal-400">
              Detected Rows
            </div>
          </div>
        </div>

        {/* 4-Status Breakdown Grid */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Detected Account Status Breakdown
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {ACCOUNT_STATUS_OPTIONS.map((status) => {
              const meta = ACCOUNT_STATUS_META[status];
              const count = countForStatus(status);
              const pct =
                preview.totalRows > 0
                  ? ((count / preview.totalRows) * 100).toFixed(1)
                  : '0.0';
              return (
                <div
                  key={status}
                  className="p-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
                >
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.badgeClass}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                    {meta.shortLabel}
                  </span>
                  <div className="flex items-baseline justify-between gap-1 pt-0.5">
                    <span className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                      {count.toLocaleString()}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      {pct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Manual Override Preservation Option (shown when replacing an existing snapshot) */}
        {periodExists && (
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={preserveManualOverrides}
                onChange={(e) => setPreserveManualOverrides(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded text-teal-600 focus:ring-teal-500 cursor-pointer"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 block">
                  Preserve manual status overrides in {formatLongPeriod(targetPeriod)}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  Keeps any manual <span className="font-mono">AccountStatus</span> tags and remarks recorded for this month while refreshing telemetry from the workbook.
                </span>
              </div>
            </label>

            {manualConflicts > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 text-[11px] text-amber-700 dark:text-amber-300">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>
                  <strong>{manualConflicts.toLocaleString()}</strong>{' '}
                  account{manualConflicts === 1 ? '' : 's'} in {formatLongPeriod(targetPeriod)} currently have manual status overrides.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Parser Warnings */}
        {preview.warnings.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Workbook Notes</span>
            </div>
            <ul className="list-disc pl-5 text-[11px] text-amber-800/90 dark:text-amber-200/90 space-y-0.5">
              {preview.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 flex items-center justify-end gap-2.5">
        <button
          type="button"
          disabled={isImporting}
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={isImporting}
          onClick={() => void onConfirmImport(targetPeriod, preserveManualOverrides)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
        >
          {isImporting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Saving {formatLongPeriod(targetPeriod)}...</span>
            </>
          ) : (
            <>
              <Upload className="w-3.5 h-3.5" />
              <span>
                {periodExists ? `Replace ${formatLongPeriod(targetPeriod)}` : `Save ${formatLongPeriod(targetPeriod)}`} ({preview.totalRows.toLocaleString()})
              </span>
            </>
          )}
        </button>
      </div>
    </NativeModalDialog>
  );
};
