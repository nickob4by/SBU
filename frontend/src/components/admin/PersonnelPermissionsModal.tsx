import React from 'react';
import {
  X,
  SlidersHorizontal,
  ShieldCheck,
  User,
  CheckCircle2,
  Lock,
  Pencil,
} from 'lucide-react';
import {
  PersonnelAccount,
  SYSTEM_MODULES,
  ALL_SUBTAB_IDS,
  ACTION_PERMISSION_FLAGS,
} from '../../types/auth';
import { NativeModalDialog } from '../common/NativeModalDialog';
import { IconBox } from '../common/IconBox';

interface PersonnelPermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  personnel: PersonnelAccount | null;
  onEditPermissions?: (personnel: PersonnelAccount) => void;
}

export const PersonnelPermissionsModal: React.FC<PersonnelPermissionsModalProps> = ({
  isOpen,
  onClose,
  personnel,
  onEditPermissions,
}) => {
  if (!personnel) return null;

  const allowedSet = new Set(personnel.allowed_subtabs || []);
  const visibleSubtabs = (personnel.allowed_subtabs || []).filter(
    (id) => ALL_SUBTAB_IDS.includes(id) && !(ACTION_PERMISSION_FLAGS as readonly string[]).includes(id)
  );
  const isActive = personnel.is_active !== false;

  const canInputMovements = allowedSet.has('tech-movements-edit');
  const canEncodeVisits = allowedSet.has('tech-barangay-edit');
  const canEditTagging = allowedSet.has('tech-tagging-edit');
  const canInputLoadCollection = allowedSet.has('fin-load-collection-edit');
  const canApproveAllowances = allowedSet.has('req-travel-allowance-approve');
  const canEditCalendar =
    allowedSet.has('general-calendar-edit') || allowedSet.has('general-deliverables-edit');
  const isSecretary =
    Boolean(personnel.is_secretary) || allowedSet.has('general-calendar-secretary');

  const getCapabilityBadge = (subtabId: string) => {
    if (
      subtabId !== 'general-calendar' &&
      subtabId !== 'general-my-tasks' &&
      !allowedSet.has(subtabId)
    ) {
      return null;
    }

    if (subtabId === 'tech-movements') {
      const label = personnel.is_admin
        ? 'Movements: Full Access'
        : canInputMovements
          ? 'Movements: Can Input'
          : 'Movements: View Only';
      const activeTone = personnel.is_admin || canInputMovements;
      return (
        <span
          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
            activeTone
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          {label}
        </span>
      );
    }

    if (subtabId === 'tech-barangay') {
      const label = personnel.is_admin
        ? 'Visits: Full Access'
        : canEncodeVisits
          ? 'Visits: Can Encode'
          : 'Visits: View Only';
      const activeTone = personnel.is_admin || canEncodeVisits;
      return (
        <span
          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
            activeTone
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          {label}
        </span>
      );
    }

    if (subtabId === 'tech-tagging') {
      const label = personnel.is_admin
        ? 'Tagging: Full Access'
        : canEditTagging
          ? 'Tagging: Can Upload & Tag'
          : 'Tagging: View Only';
      const activeTone = personnel.is_admin || canEditTagging;
      return (
        <span
          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
            activeTone
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          {label}
        </span>
      );
    }

    if (subtabId === 'fin-load-collection') {
      const label = personnel.is_admin
        ? 'Load Collection: Full Access'
        : canInputLoadCollection
          ? 'Load Collection: Can Input'
          : 'Load Collection: View Only';
      const activeTone = personnel.is_admin || canInputLoadCollection;
      return (
        <span
          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
            activeTone
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          {label}
        </span>
      );
    }

    if (subtabId === 'req-travel-allowance') {
      const label = personnel.is_admin
        ? 'Allowances: Admin Approver'
        : canApproveAllowances
          ? 'Allowances: Approver'
          : 'Allowances: Requester';
      const activeTone = personnel.is_admin || canApproveAllowances;
      return (
        <span
          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
            activeTone
              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          {label}
        </span>
      );
    }

    if (subtabId === 'general-calendar') {
      const label = personnel.is_admin
        ? 'Calendar: Full Access'
        : isSecretary && canEditCalendar
          ? 'Calendar: Secretary + Event Editor'
          : isSecretary
            ? 'Calendar: Secretary (Assign Tasks)'
            : canEditCalendar
              ? 'Calendar: Create & Edit Events'
              : 'Calendar: View Only';
      const activeTone = personnel.is_admin || canEditCalendar || isSecretary;
      return (
        <span
          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
            activeTone
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          }`}
        >
          {label}
        </span>
      );
    }

    if (subtabId === 'general-my-tasks') {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60">
          My Tasks: Personal Workspace
        </span>
      );
    }

    return null;
  };

  return (
    <NativeModalDialog
      isOpen={isOpen}
      onRequestClose={onClose}
      labelledBy="permissions-breakdown-title"
      maxWidthClass="w-full sm:max-w-2xl"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
        <div className="flex items-start gap-3 min-w-0">
          <IconBox variant={personnel.is_admin ? 'amber' : 'teal'}>
            <SlidersHorizontal className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="permissions-breakdown-title"
                className="text-base font-semibold text-slate-900 dark:text-white tracking-tight"
              >
                Permissions Breakdown
              </h2>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  personnel.is_admin
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                {personnel.is_admin ? (
                  <ShieldCheck className="w-3 h-3" strokeWidth={2} />
                ) : (
                  <User className="w-3 h-3" strokeWidth={2} />
                )}
                {personnel.is_admin ? 'Admin' : 'Member'}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                  isActive
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-rose-500'}`}
                />
                {isActive ? 'Active' : 'Suspended'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{personnel.name}</span>{' '}
              &middot; <span className="font-mono text-teal-700 dark:text-teal-400">@{personnel.username}</span>{' '}
              &middot; {personnel.personnel_type}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close permissions breakdown"
          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" strokeWidth={1.85} />
        </button>
      </div>

      {/* Summary Bar */}
      <div className="px-5 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
        <span className="font-medium text-slate-600 dark:text-slate-300 tabular-nums">
          <strong className="text-slate-900 dark:text-white">{visibleSubtabs.length}</strong> of{' '}
          {ALL_SUBTAB_IDS.length} sections authorized
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {getCapabilityBadge('tech-movements')}
          {getCapabilityBadge('tech-barangay')}
          {getCapabilityBadge('fin-load-collection')}
          {getCapabilityBadge('req-travel-allowance')}
          {getCapabilityBadge('general-calendar')}
        </div>
      </div>

      {/* Grouped Feature Area Breakdown */}
      <div className="p-5 overflow-y-auto overscroll-contain space-y-3 scrollbar-thin">
        {SYSTEM_MODULES.map((module) => {
          const grantedCount = module.subtabs.filter(
            (s) =>
              allowedSet.has(s.id) ||
              s.id === 'general-calendar' ||
              s.id === 'general-my-tasks'
          ).length;
          const hasAny = grantedCount > 0;

          return (
            <div
              key={module.key}
              className={`rounded-xl border p-3.5 transition-colors ${
                hasAny
                  ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  : 'bg-slate-50/60 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {module.name}
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                    {module.badge}
                  </span>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                    hasAny
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/60'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {grantedCount}/{module.subtabs.length} Enabled
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {module.subtabs.map((subtab) => {
                  const isAllowed =
                    allowedSet.has(subtab.id) ||
                    subtab.id === 'general-calendar' ||
                    subtab.id === 'general-my-tasks';
                  const capabilityBadge = getCapabilityBadge(subtab.id);

                  return (
                    <div
                      key={subtab.id}
                      className={`p-2.5 rounded-lg border text-xs flex items-start gap-2 ${
                        isAllowed
                          ? 'bg-teal-50/35 dark:bg-teal-950/20 border-teal-200/80 dark:border-teal-800/50'
                          : 'bg-slate-50/80 dark:bg-slate-800/30 border-slate-200/60 dark:border-slate-800 opacity-65'
                      }`}
                    >
                      {isAllowed ? (
                        <CheckCircle2
                          className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5"
                          strokeWidth={2}
                        />
                      ) : (
                        <Lock
                          className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5"
                          strokeWidth={2}
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`font-semibold leading-tight ${
                              isAllowed
                                ? 'text-slate-900 dark:text-slate-100'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {subtab.name}
                          </span>
                          {!isAllowed && (
                            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 shrink-0">
                              Restricted
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                          {subtab.description}
                        </p>
                        {capabilityBadge && <div className="pt-0.5">{capabilityBadge}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          Close
        </button>
        {onEditPermissions && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onEditPermissions(personnel);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Edit Profile &amp; Access</span>
          </button>
        )}
      </div>
    </NativeModalDialog>
  );
};
