import React from 'react';
import {
  Activity,
  X,
  Calendar,
  Clock,
  CreditCard,
  Hash,
  MapPin,
  User,
  Tag,
} from 'lucide-react';
import {
  ACCOUNT_STATUS_META,
  AccountStatusRecord,
  formatDisplayText,
} from '../../types/accountStatus';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';

interface AccountTelemetryModalProps {
  isOpen: boolean;
  record: AccountStatusRecord | null;
  onClose: () => void;
  onRequestUpdateStatus?: (record: AccountStatusRecord) => void;
  canEdit?: boolean;
}

function formatNumberMetric(val?: number | null, suffix = ''): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const formatted = Number.isInteger(val) ? val.toLocaleString() : val.toFixed(1);
  return suffix ? `${formatted} ${suffix}` : formatted;
}

export const AccountTelemetryModal: React.FC<AccountTelemetryModalProps> = ({
  isOpen,
  record,
  onClose,
  onRequestUpdateStatus,
  canEdit = false,
}) => {
  if (!record) return null;

  const statusMeta = ACCOUNT_STATUS_META[record.AccountStatus] ?? ACCOUNT_STATUS_META['NEVER LOADED'];

  const telemetryCards = [
    {
      label: 'Last Payment Date',
      value: formatDisplayText(record.LastPaymentDate),
      icon: Calendar,
    },
    {
      label: 'Expiration Date',
      value: formatDisplayText(record.ExpirationDate),
      icon: Calendar,
    },
    {
      label: 'Total Load Days',
      value: formatNumberMetric(record.TotalLoadDays, 'days'),
      icon: Clock,
    },
    {
      label: 'Payment Count',
      value: formatNumberMetric(record.PaymentCount),
      icon: CreditCard,
    },
    {
      label: 'Days Since Last Payment',
      value: formatNumberMetric(record.DaysSinceLastPayment, 'days'),
      icon: Hash,
    },
  ];

  return (
    <NativeModalDialog
      isOpen={isOpen}
      onRequestClose={onClose}
      labelledBy="account-telemetry-modal-title"
      maxWidthClass="w-full sm:max-w-lg"
      lightDismiss
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <IconBox variant="teal">
            <Activity className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3
                id="account-telemetry-modal-title"
                className="font-mono text-base font-bold text-teal-700 dark:text-teal-400"
              >
                {record.UserCode}
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.shortLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              Account Telemetry &amp; Tagging Details
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close telemetry details"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-5 space-y-4 overflow-y-auto scrollbar-thin">
        {/* Identity & Address */}
        <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-start gap-2.5 text-xs">
            <User className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                Consumer / User Name
              </span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatDisplayText(record.UserName)}
              </span>
            </div>
          </div>
          <div className="flex items-start gap-2.5 text-xs pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
            <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                Service Address
              </span>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {formatDisplayText(record.ADDRESS)}
              </span>
            </div>
          </div>
        </div>

        {/* Manual Tag Override Audit */}
        {record.isManualOverride && (
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <Tag className="w-3.5 h-3.5" />
                Manual Status Override Active
              </span>
              {record.sheetStatus && (
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300/90">
                  Sheet Status: <span className="font-mono">{record.sheetStatus}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-200">
              {record.tagRemarks ? record.tagRemarks : <span className="italic text-slate-500">No remarks provided.</span>}
            </p>
            {(record.taggedBy || record.taggedAt) && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tagged by <span className="font-medium">{record.taggedBy || 'Authorized User'}</span>
                {record.taggedAt ? ` on ${new Date(record.taggedAt).toLocaleString()}` : ''}
              </p>
            )}
          </div>
        )}

        {/* Telemetry Metrics Grid */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Prepaid Load Telemetry
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {telemetryCards.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="p-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3"
                >
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" strokeWidth={1.85} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.label}
                    </p>
                    <p className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                      {item.value}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 flex items-center justify-end gap-2.5">
        {canEdit && onRequestUpdateStatus && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onRequestUpdateStatus(record);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-teal-200 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100/80 dark:hover:bg-teal-900/50 transition-colors cursor-pointer"
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Update Account Status</span>
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800 dark:hover:bg-slate-600 transition-colors cursor-pointer"
        >
          Close
        </button>
      </div>
    </NativeModalDialog>
  );
};
