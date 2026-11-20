import React, { useId } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { AllowanceRateConfig } from '../../types/travelAllowance';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';
import { AdminAllowanceRatesPanel } from './AdminAllowanceRatesPanel';

interface AdminAllowanceRatesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (updated: AllowanceRateConfig) => void;
}

export const AdminAllowanceRatesModal: React.FC<AdminAllowanceRatesModalProps> = ({
  isOpen,
  onClose,
  onSaved,
}) => {
  const headingId = useId();

  return (
    <NativeModalDialog
      isOpen={isOpen}
      onRequestClose={onClose}
      labelledBy={headingId}
      maxWidthClass="w-full sm:max-w-3xl"
    >
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
        <div className="flex items-center gap-3">
          <IconBox variant="teal">
            <SlidersHorizontal className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div>
            <h3
              id={headingId}
              className="font-display text-base sm:text-lg font-semibold tracking-[-0.015em] text-slate-900 dark:text-white"
            >
              Configure Travel Allowance Rates
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Admin policy rates for base daily allowance, overnight, Via-Gensan, and location multipliers
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Close rate settings"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-5 overflow-y-auto overscroll-contain scrollbar-thin">
        <AdminAllowanceRatesPanel
          compact
          onCancel={onClose}
          onSaved={(updated) => {
            onSaved?.(updated);
            onClose();
          }}
        />
      </div>
    </NativeModalDialog>
  );
};
