import React, { useState } from 'react';
import { Tag, X, Loader2, Save } from 'lucide-react';
import {
  ACCOUNT_STATUS_META,
  ACCOUNT_STATUS_OPTIONS,
  AccountStatusRecord,
  AccountStatusType,
  formatDisplayText,
} from '../../types/accountStatus';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';
import { RoundedSelect, RoundedSelectOption } from '../common/RoundedSelect';

interface UpdateAccountStatusModalProps {
  isOpen: boolean;
  record: AccountStatusRecord | null;
  onClose: () => void;
  onSubmit: (
    userCode: string,
    accountStatus: AccountStatusType,
    tagRemarks: string | null
  ) => Promise<void>;
}

const STATUS_SELECT_OPTIONS: RoundedSelectOption[] = ACCOUNT_STATUS_OPTIONS.map((status) => ({
  value: status,
  label: ACCOUNT_STATUS_META[status].shortLabel,
  badge: ACCOUNT_STATUS_META[status].label,
}));

interface UpdateAccountStatusFormProps {
  record: AccountStatusRecord;
  onClose: () => void;
  onSubmit: (
    userCode: string,
    accountStatus: AccountStatusType,
    tagRemarks: string | null
  ) => Promise<void>;
}

const UpdateAccountStatusForm: React.FC<UpdateAccountStatusFormProps> = ({
  record,
  onClose,
  onSubmit,
}) => {
  const [status, setStatus] = useState<AccountStatusType>(record.AccountStatus);
  const [tagRemarks, setTagRemarks] = useState(record.tagRemarks ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSaving(true);
      setError(null);
      const cleanRemarks = tagRemarks.trim() ? tagRemarks.trim() : null;
      await onSubmit(record.UserCode, status, cleanRemarks);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update account status.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <IconBox variant="amber">
            <Tag className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="min-w-0">
            <h3
              id="update-account-status-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white truncate"
            >
              Update Account Status
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                {record.UserCode}
              </span>{' '}
              · {formatDisplayText(record.UserName)}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isSaving}
          onClick={onClose}
          aria-label="Close update status modal"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Form Body */}
      <div className="p-5 space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
            Account Status Tag
          </label>
          <RoundedSelect
            value={status}
            options={STATUS_SELECT_OPTIONS}
            onChange={(val) => setStatus(val as AccountStatusType)}
            ariaLabel="Account Status"
            wrapperClassName="w-full"
            triggerClassName="w-full"
            menuWidthClass="w-full min-w-[220px]"
          />
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Manual tags are marked as overrides and can be preserved during future Excel imports.
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="account-tag-remarks"
            className="text-xs font-semibold text-slate-700 dark:text-slate-300 block"
          >
            Tag Remarks <span className="font-normal text-slate-400">(Optional)</span>
          </label>
          <textarea
            id="account-tag-remarks"
            rows={3}
            value={tagRemarks}
            onChange={(e) => setTagRemarks(e.target.value)}
            placeholder="Reason for manual status override (e.g., field inspection confirmed unit active, meter pull-out scheduled)..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 resize-none"
          />
        </div>
      </div>

      {/* Footer */}
      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/80 flex items-center justify-end gap-2.5">
        <button
          type="button"
          disabled={isSaving}
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Saving...</span>
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5" />
              <span>Save Status Tag</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};

export const UpdateAccountStatusModal: React.FC<UpdateAccountStatusModalProps> = ({
  isOpen,
  record,
  onClose,
  onSubmit,
}) => {
  if (!record) return null;

  return (
    <NativeModalDialog
      isOpen={isOpen}
      onRequestClose={onClose}
      labelledBy="update-account-status-title"
      maxWidthClass="w-full sm:max-w-md"
    >
      <UpdateAccountStatusForm
        key={`${record.UserCode}-${record.AccountStatus}-${record.tagRemarks ?? ''}`}
        record={record}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </NativeModalDialog>
  );
};
