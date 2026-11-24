import React, { useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  X,
  Upload,
  Eye,
  Trash2,
  MoreVertical,
  Loader2,
  Calendar,
  FolderOpen,
} from 'lucide-react';
import {
  AccountStatusSnapshotSummaryItem,
  formatLongPeriod,
} from '../../types/accountStatus';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
  STICKY_RIGHT_SHADOW_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
  useHorizontalScrollShadow,
} from '../common/TableContainer';
import { RowActionMenuState } from '../common/RowActionMenuPortal';
import { RowActionMenu, RowActionMenuItem } from '../common/RowActionMenu';
import { AdminDeleteConfirmModal } from '../common/AdminDeleteConfirmModal';

interface AccountStatusWorkbooksModalProps {
  isOpen: boolean;
  snapshots: AccountStatusSnapshotSummaryItem[];
  selectedPeriod: string | null;
  canEdit: boolean;
  isParsingWorkbook?: boolean;
  onClose: () => void;
  onSwitchToMonth: (period: string) => void;
  onRequestUpload: () => void;
  onRequestReplace: (period: string) => void;
  onDeleteSnapshot: (period: string, adminPassword: string) => Promise<void>;
}

function formatUploadedDate(iso?: string | null): string {
  if (!iso) return 'Unknown date';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AccountStatusWorkbooksModal: React.FC<AccountStatusWorkbooksModalProps> = ({
  isOpen,
  snapshots,
  selectedPeriod,
  canEdit,
  isParsingWorkbook = false,
  onClose,
  onSwitchToMonth,
  onRequestUpload,
  onRequestReplace,
  onDeleteSnapshot,
}) => {
  const [actionMenu, setActionMenu] =
    useState<RowActionMenuState<AccountStatusSnapshotSummaryItem> | null>(null);
  const [deletingSnapshot, setDeletingSnapshot] =
    useState<AccountStatusSnapshotSummaryItem | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  const sortedSnapshots = useMemo(
    () => [...snapshots].sort((a, b) => b.period.localeCompare(a.period)),
    [snapshots]
  );

  const { canScrollRight } = useHorizontalScrollShadow(
    tableScrollRef,
    `${isOpen}-${sortedSnapshots.length}`
  );

  const openActionMenu = (
    buttonEl: HTMLButtonElement,
    item: AccountStatusSnapshotSummaryItem
  ) => {
    if (actionMenu?.item.period === item.period) {
      setActionMenu(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const containerRect = tableScrollRef.current?.getBoundingClientRect();
    setActionMenu({
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      },
      containerBottom:
        containerRect && containerRect.height > 0 ? containerRect.bottom : window.innerHeight,
      item,
      key: item.period,
      portalTarget: buttonEl.closest('dialog'),
    });
  };

  const getRowMenuItems = (item: AccountStatusSnapshotSummaryItem): RowActionMenuItem[] => [
    {
      key: 'switch',
      label: 'Switch to Month',
      icon: Eye,
      tone: 'view',
      onClick: () => {
        onSwitchToMonth(item.period);
        onClose();
      },
    },
    {
      key: 'replace',
      label: 'Replace Workbook',
      icon: Upload,
      tone: 'edit',
      disabled: !canEdit || isParsingWorkbook,
      title: !canEdit ? 'View-Only permission: workbook upload disabled' : undefined,
      onClick: () => onRequestReplace(item.period),
    },
    {
      key: 'remove',
      label: 'Remove Upload',
      icon: Trash2,
      tone: 'danger',
      dividerBefore: true,
      disabled: !canEdit,
      title: !canEdit ? 'View-Only permission: deletion disabled' : undefined,
      onClick: () => setDeletingSnapshot(item),
    },
  ];

  return (
    <>
      <NativeModalDialog
        isOpen={isOpen}
        onRequestClose={() => {
          setActionMenu(null);
          onClose();
        }}
        labelledBy="account-status-workbooks-title"
        maxWidthClass="w-full sm:max-w-4xl"
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <IconBox variant="teal">
              <FileSpreadsheet className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  id="account-status-workbooks-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  Uploaded Excel Workbooks
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 tabular-nums">
                  {sortedSnapshots.length} Snapshot{sortedSnapshots.length === 1 ? '' : 's'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage monthly account status snapshots, upload new periods, or remove outdated files
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            {canEdit && (
              <button
                type="button"
                disabled={isParsingWorkbook}
                onClick={onRequestUpload}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {isParsingWorkbook ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Reading Workbook...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>Upload Excel (.xlsx)</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActionMenu(null);
                onClose();
              }}
              aria-label="Close workbook manager"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto scrollbar-thin">
          {sortedSnapshots.length === 0 ? (
            <div className="py-14 px-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400 border border-teal-200/70 dark:border-teal-800/60 flex items-center justify-center mx-auto">
                <FolderOpen className="w-5 h-5" strokeWidth={1.85} />
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  No Uploaded Workbooks Stored
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Upload a <span className="font-mono">vw_account_status.xlsx</span> workbook to create your first monthly snapshot.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  disabled={isParsingWorkbook}
                  onClick={onRequestUpload}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isParsingWorkbook ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Reading Workbook...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>Upload First Excel (.xlsx)</span>
                    </>
                  )}
                </button>
              )}
            </div>
          ) : (
            <TableContainer scrollRef={tableScrollRef} maxHeight="max-h-[420px]">
              <table className="w-full text-left text-xs border-collapse">
                <TableThead>
                  <tr>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Reporting Period</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Uploaded File</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Status Breakdown</th>
                    <th
                      className={`py-3 px-3 text-right sticky right-0 z-20 bg-slate-50/95 dark:bg-slate-900/95 w-14 ${
                        canScrollRight ? STICKY_RIGHT_SHADOW_CLASS : ''
                      }`}
                    >
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </TableThead>
                <tbody className={TABLE_BODY_CLASS}>
                  {sortedSnapshots.map((item) => {
                    const isViewing = item.period === selectedPeriod;
                    const isMenuOpen = actionMenu?.item.period === item.period;
                    const cellClass = getTableCellClass({ selected: isViewing || isMenuOpen });
                    const stickyCellClass = getTableCellClass({
                      selected: isViewing || isMenuOpen,
                      stickyOpaque: true,
                    });

                    return (
                      <tr
                        key={item.period}
                        onClick={() => {
                          onSwitchToMonth(item.period);
                          onClose();
                        }}
                        {...getClickableRowProps(() => {
                          onSwitchToMonth(item.period);
                          onClose();
                        })}
                        className={getTableRowClass(true, isViewing || isMenuOpen)}
                      >
                        <td className={`py-3 px-4 whitespace-nowrap ${cellClass}`}>
                          <div className="flex flex-col items-start gap-1">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {formatLongPeriod(item.period)}
                              </span>
                              {isViewing && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/90 dark:border-teal-800/70">
                                  Viewing
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 pl-5.5">
                              {item.period}
                            </span>
                          </div>
                        </td>

                        <td className={`py-3 px-4 min-w-[220px] ${cellClass}`}>
                          <div className="flex flex-col items-start gap-1">
                            <span className="font-mono text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700/70">
                              {item.fileName || 'vw_account_status.xlsx'}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              Uploaded on {formatUploadedDate(item.uploadedAt)} by{' '}
                              <strong className="font-medium text-slate-700 dark:text-slate-200">
                                {item.uploadedBy || 'Authorized User'}
                              </strong>
                            </span>
                          </div>
                        </td>

                        <td className={`py-3 px-4 min-w-[260px] ${cellClass}`}>
                          <div className="flex flex-col items-start gap-1.5">
                            <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                              {item.totalAccounts.toLocaleString()} Total Accounts
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                              <span className="px-2 py-0.5 rounded-full font-semibold bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/60">
                                Active {item.activeCount.toLocaleString()}
                              </span>
                              <span className="px-2 py-0.5 rounded-full font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
                                Expired {item.expiredCount.toLocaleString()}
                              </span>
                              <span className="px-2 py-0.5 rounded-full font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/60">
                                Dormant {item.dormantCount.toLocaleString()}
                              </span>
                              <span className="px-2 py-0.5 rounded-full font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                                Never Loaded {item.neverLoadedCount.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td
                          onClick={(e) => e.stopPropagation()}
                          className={`py-2 px-3 text-right sticky right-0 z-10 ${stickyCellClass} ${
                            canScrollRight ? STICKY_RIGHT_SHADOW_CLASS : ''
                          }`}
                        >
                          <button
                            type="button"
                            data-row-menu-trigger="true"
                            aria-label={`Workbook actions for ${item.period}`}
                            aria-haspopup="menu"
                            aria-expanded={isMenuOpen}
                            onClick={(e) => {
                              e.stopPropagation();
                              openActionMenu(e.currentTarget, item);
                            }}
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-colors cursor-pointer ${
                              isMenuOpen
                                ? 'bg-teal-100/80 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300'
                                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableContainer>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 flex items-center justify-end">
          <button
            type="button"
            onClick={() => {
              setActionMenu(null);
              onClose();
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 dark:hover:bg-slate-600 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>

        <RowActionMenu
          menu={actionMenu}
          scrollContainerRef={tableScrollRef}
          onClose={() => setActionMenu(null)}
          getMenu={(item) => ({
            code: item.period,
            status: `${item.totalAccounts.toLocaleString()} rows`,
            items: getRowMenuItems(item),
          })}
        />
      </NativeModalDialog>

      <AdminDeleteConfirmModal
        isOpen={Boolean(deletingSnapshot)}
        title="Remove Monthly Account Snapshot"
        targetBadge={
          deletingSnapshot
            ? `${formatLongPeriod(deletingSnapshot.period)} (${deletingSnapshot.period})`
            : ''
        }
        subtitle={deletingSnapshot?.fileName || 'vw_account_status.xlsx'}
        warningMessage={
          deletingSnapshot
            ? `Removing this snapshot permanently deletes the ${deletingSnapshot.totalAccounts.toLocaleString()} stored account records and manual status overrides for ${formatLongPeriod(deletingSnapshot.period)}. Other uploaded months will remain intact.`
            : ''
        }
        confirmLabel="Remove Upload"
        onClose={() => setDeletingSnapshot(null)}
        onConfirmDelete={async (adminPassword) => {
          if (!deletingSnapshot) return;
          await onDeleteSnapshot(deletingSnapshot.period, adminPassword);
        }}
      />
    </>
  );
};
