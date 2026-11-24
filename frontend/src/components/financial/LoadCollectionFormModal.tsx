import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Wallet,
  Calendar,
  Briefcase,
  MapPin,
  Receipt,
  UserCheck,
  Tag,
  FileText,
  Hash,
  Loader2,
  AlertTriangle,
  Check,
} from 'lucide-react';
import { IconBox } from '../common/IconBox';
import { RoundedSelect, RoundedSelectOption } from '../common/RoundedSelect';
import { BarangayItem, ProjectBatch } from '../../types/auth';
import {
  LoadCollectionParticulars,
  LoadCollectionPayload,
  LoadCollectionRecord,
  PARTICULARS_LIST,
  getLocalDateISO,
} from '../../types/loadCollection';
import { SearchableLocationSelect } from '../serviceMemos/SearchableLocationSelect';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface LoadCollectionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (payload: LoadCollectionPayload) => Promise<{ ok: boolean; error?: string }>;
  initialData?: LoadCollectionRecord | null;
  existingRecords: LoadCollectionRecord[];
  projectBatches: ProjectBatch[];
  barangays: BarangayItem[];
}

interface AgentSuggestion {
  code: string;
  barangay: string;
  lastDate: string;
  matchesSelectedBarangay: boolean;
}

export const LoadCollectionFormModal: React.FC<LoadCollectionFormModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  existingRecords,
  projectBatches,
  barangays,
}) => {
  const isEditing = Boolean(initialData);

  const [refNo, setRefNo] = useState('');
  const [projectBatch, setProjectBatch] = useState('');
  const [barangay, setBarangay] = useState('');
  const [agentCode, setAgentCode] = useState('');
  const [agentManuallyEdited, setAgentManuallyEdited] = useState(false);
  const [isAgentMenuOpen, setIsAgentMenuOpen] = useState(false);
  const [datePaid, setDatePaid] = useState('');
  const [siNumber, setSiNumber] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [particulars, setParticulars] = useState<LoadCollectionParticulars>('Load');
  const [loadReference, setLoadReference] = useState('');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const agentBoxRef = useRef<HTMLDivElement | null>(null);

  const nextGeneratedRef = useMemo(() => {
    const maxNum = existingRecords.reduce((max, rec) => {
      const match = rec.refNo.match(/LC-(\d+)/i);
      const parsed = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, parsed);
    }, 0);
    return `LC-${String(Math.max(maxNum + 1, existingRecords.length + 1)).padStart(5, '0')}`;
  }, [existingRecords]);

  // Dependent barangay prioritization: barangays observed in existing records for the selected Project Batch appear first
  const batchPrioritizedBarangays = useMemo(() => {
    if (!projectBatch.trim()) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const rec of existingRecords) {
      if (rec.projectBatch === projectBatch && rec.barangay && !seen.has(rec.barangay)) {
        seen.add(rec.barangay);
        list.push(rec.barangay);
      }
    }
    return list.sort((a, b) => a.localeCompare(b));
  }, [existingRecords, projectBatch]);

  const projectBatchOptions: RoundedSelectOption[] = useMemo(() => {
    const opts: RoundedSelectOption[] = projectBatches.map((pb) => ({
      value: pb.name,
      label: pb.name,
    }));
    if (projectBatch && !projectBatches.some((p) => p.name === projectBatch)) {
      opts.push({ value: projectBatch, label: projectBatch });
    }
    return opts;
  }, [projectBatches, projectBatch]);

  // Unique historical agent codes sorted with matches for the selected Barangay first
  const agentSuggestions = useMemo<AgentSuggestion[]>(() => {
    const sortedRecords = [...existingRecords].sort(
      (a, b) => b.datePaid.localeCompare(a.datePaid) || b.refNo.localeCompare(a.refNo)
    );
    const byCode = new Map<string, AgentSuggestion>();
    const selectedBgyLower = barangay.trim().toLowerCase();

    for (const rec of sortedRecords) {
      const code = rec.agentCode.trim();
      if (!code) continue;
      const key = code.toLowerCase();
      const matchesBgy =
        Boolean(selectedBgyLower) && rec.barangay.trim().toLowerCase() === selectedBgyLower;
      const existing = byCode.get(key);
      if (!existing) {
        byCode.set(key, {
          code,
          barangay: rec.barangay,
          lastDate: rec.datePaid,
          matchesSelectedBarangay: matchesBgy,
        });
      } else if (matchesBgy && !existing.matchesSelectedBarangay) {
        existing.matchesSelectedBarangay = true;
        existing.barangay = rec.barangay;
      }
    }

    return Array.from(byCode.values()).sort((a, b) => {
      if (a.matchesSelectedBarangay !== b.matchesSelectedBarangay) {
        return a.matchesSelectedBarangay ? -1 : 1;
      }
      return b.lastDate.localeCompare(a.lastDate) || a.code.localeCompare(b.code);
    });
  }, [existingRecords, barangay]);

  const filteredAgentSuggestions = useMemo(() => {
    const q = agentCode.trim().toLowerCase();
    if (!q) return agentSuggestions;
    return agentSuggestions.filter(
      (s) => s.code.toLowerCase().includes(q) || s.barangay.toLowerCase().includes(q)
    );
  }, [agentSuggestions, agentCode]);

  // Non-blocking duplicate SI Number check
  const duplicateSiMatch = useMemo(() => {
    const normalizedSi = siNumber.trim().toLowerCase();
    if (!normalizedSi) return null;
    return (
      existingRecords.find(
        (r) => r.id !== initialData?.id && r.siNumber.trim().toLowerCase() === normalizedSi
      ) || null
    );
  }, [existingRecords, siNumber, initialData?.id]);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setIsSaving(false);
    setIsAgentMenuOpen(false);

    if (initialData) {
      setRefNo(initialData.refNo);
      setProjectBatch(initialData.projectBatch);
      setBarangay(initialData.barangay);
      setAgentCode(initialData.agentCode);
      setAgentManuallyEdited(true);
      setDatePaid(initialData.datePaid);
      setSiNumber(initialData.siNumber);
      setAmountInput(String(initialData.amount));
      setParticulars(initialData.particulars);
      setLoadReference(initialData.loadReference || '');
      setRemarks(initialData.remarks || '');
    } else {
      setRefNo(nextGeneratedRef);
      setProjectBatch(projectBatches[0]?.name || 'Window 1');
      setBarangay('');
      setAgentCode('');
      setAgentManuallyEdited(false);
      setDatePaid(getLocalDateISO());
      setSiNumber('');
      setAmountInput('');
      setParticulars('Load');
      setLoadReference('');
      setRemarks('');
    }
  }, [isOpen, initialData, nextGeneratedRef, projectBatches]);

  useEffect(() => {
    if (!isAgentMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (agentBoxRef.current && !agentBoxRef.current.contains(e.target as Node)) {
        setIsAgentMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isAgentMenuOpen]);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const isLoadParticulars = particulars === 'Load';

  const handleBarangayChange = (nextBarangay: string) => {
    setBarangay(nextBarangay);
    if (!isEditing && !agentManuallyEdited) {
      const targetLower = nextBarangay.trim().toLowerCase();
      const latestForBgy = [...existingRecords]
        .sort((a, b) => b.datePaid.localeCompare(a.datePaid) || b.refNo.localeCompare(a.refNo))
        .find((r) => r.barangay.trim().toLowerCase() === targetLower && r.agentCode.trim());
      if (latestForBgy) {
        setAgentCode(latestForBgy.agentCode);
      }
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(amountInput);
    const checks: Array<[string, string]> = [
      ['Project Batch', projectBatch],
      ['Barangay', barangay],
      ['Agent Code', agentCode],
      ['Date Paid', datePaid],
      ['SI Number', siNumber],
    ];

    if (isLoadParticulars) {
      checks.push(['Load Reference', loadReference]);
    }

    for (const [label, val] of checks) {
      if (!val.trim()) {
        setError(`${label} is required and cannot be blank.`);
        return;
      }
    }

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Amount (₱) must be a valid number greater than zero.');
      return;
    }

    setIsSaving(true);
    const res = await onSubmit({
      refNo: refNo.trim() || undefined,
      projectBatch: projectBatch.trim(),
      barangay: barangay.trim(),
      agentCode: agentCode.trim(),
      datePaid: datePaid.trim(),
      siNumber: siNumber.trim(),
      amount: Math.round(parsedAmount * 100) / 100,
      particulars,
      loadReference: loadReference.trim(),
      remarks: remarks.trim(),
    });
    setIsSaving(false);

    if (res.ok) {
      onClose();
    } else if (res.error) {
      setError(res.error);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-h-modal sm:max-w-2xl bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden sbu-modal-enter">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
          <div className="flex items-center gap-3">
            <IconBox variant="teal">
              <Wallet className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <h3 className="font-display text-lg sm:text-[20px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
                {isEditing
                  ? `Edit Load Collection (${initialData?.refNo})`
                  : 'Record Daily Load Collection'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Encode Sales Invoice remittances for prepaid load, user cards, loan payments, or other fees.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.85} />
          </button>
        </div>

        {/* Scrollable Form */}
        <form
          id="load-collection-form"
          onSubmit={handleFormSubmit}
          className="flex-1 overflow-y-auto overscroll-contain p-5 pb-6 space-y-4 scrollbar-thin"
        >
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Section 1: Batch, Location & Reference */}
          <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 space-y-3">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              1. Project Batch &amp; Barangay Site
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Hash className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                  Ref No.
                </label>
                <input
                  type="text"
                  readOnly
                  tabIndex={-1}
                  value={refNo}
                  aria-readonly="true"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed select-all focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                  Date Paid <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  value={datePaid}
                  onChange={(e) => setDatePaid(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                  Project Batch <span className="text-rose-500">*</span>
                </label>
                <RoundedSelect
                  ariaLabel="Select Project Batch"
                  value={projectBatch}
                  options={projectBatchOptions}
                  onChange={setProjectBatch}
                  wrapperClassName="w-full"
                  menuWidthClass="w-full min-w-[200px]"
                  triggerClassName="w-full min-h-[42px] text-xs font-medium bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                  Barangay <span className="text-rose-500">*</span>
                </label>
                <SearchableLocationSelect
                  value={barangay}
                  onChange={handleBarangayChange}
                  memoBarangays={batchPrioritizedBarangays}
                  allBarangays={barangays}
                  hasError={!barangay.trim() && Boolean(error)}
                  placeholder="Select Barangay / Load Center..."
                  allOptionsLabel="All Configured Barangays"
                />
              </div>

              <div ref={agentBoxRef} className="space-y-1.5 relative">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                    Agent Code <span className="text-rose-500">*</span>
                  </span>
                  {!isEditing && !agentManuallyEdited && agentCode && (
                    <span className="text-[10px] font-medium text-teal-700 dark:text-teal-400">
                      Auto-suggested
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  value={agentCode}
                  onFocus={() => setIsAgentMenuOpen(true)}
                  onChange={(e) => {
                    setAgentCode(e.target.value);
                    setAgentManuallyEdited(true);
                    setIsAgentMenuOpen(true);
                  }}
                  placeholder="e.g. AGT-DIG-01"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />

                {isAgentMenuOpen && filteredAgentSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg p-1 space-y-0.5 scrollbar-thin">
                    {filteredAgentSuggestions.map((s) => {
                      const isSelected = agentCode.trim().toLowerCase() === s.code.toLowerCase();
                      return (
                        <button
                          key={s.code}
                          type="button"
                          onClick={() => {
                            setAgentCode(s.code);
                            setAgentManuallyEdited(true);
                            setIsAgentMenuOpen(false);
                          }}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 font-semibold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-semibold block truncate">{s.code}</span>
                            <span className="text-[10px] text-slate-400 truncate block">
                              {s.barangay}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {s.matchesSelectedBarangay && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-teal-500/15 text-teal-700 dark:text-teal-300">
                                Recent
                              </span>
                            )}
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: Receipt, Particulars & Amount */}
          <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200/70 dark:border-slate-800 space-y-3">
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              2. Receipt &amp; Collection Breakdown
            </h4>

            {/* Particulars Segmented Pill Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                Particulars <span className="text-rose-500">*</span>
              </label>
              <div
                role="radiogroup"
                aria-label="Particulars"
                className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700"
              >
                {PARTICULARS_LIST.map((p) => {
                  const active = particulars === p.value;
                  return (
                    <button
                      key={p.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setParticulars(p.value)}
                      className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                        active
                          ? `${p.pillClass} shadow-xs`
                          : 'bg-transparent border-transparent text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700/60'
                      }`}
                    >
                      {p.value}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                  SI Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={siNumber}
                  onChange={(e) => setSiNumber(e.target.value)}
                  placeholder="e.g. SI-2026-4412"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                />
                {duplicateSiMatch && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      Duplicate SI # in ledger ({duplicateSiMatch.refNo})
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                  Amount (₱) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    ₱
                  </span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="0.00"
                    className="w-full min-h-[42px] pl-7 pr-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={2} />
                Load Reference{' '}
                {isLoadParticulars ? (
                  <span className="text-rose-500">*</span>
                ) : (
                  <span className="text-[11px] font-normal text-slate-400">(Optional)</span>
                )}
              </label>
              <input
                type="text"
                value={loadReference}
                onChange={(e) => setLoadReference(e.target.value)}
                placeholder={
                  isLoadParticulars
                    ? 'Required for Load (e.g., LD-REF-88401)'
                    : 'Optional reference (e.g., UC-BATCH-116)'
                }
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs font-mono font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Remarks / Collection Notes
              </label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional remittance notes, deposit reference, or coverage details..."
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500 resize-none"
              />
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/40 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-[38px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="load-collection-form"
            disabled={isSaving}
            className="min-h-[38px] px-5 rounded-xl bg-dasureco-teal hover:bg-dasureco-teal-dark dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-60 cursor-pointer"
          >
            {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />}
            <span>{isEditing ? 'Save Changes' : 'Record Collection'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
