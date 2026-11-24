import React, { useState } from 'react';
import {
  X,
  Check,
  ChevronRight,
  ChevronLeft,
  Search,
  MapPin,
  AlertTriangle,
  FileCheck2,
  Receipt,
  Plus,
  Minus,
  Briefcase,
  HardHat,
} from 'lucide-react';
import { IconBox } from '../common/IconBox';
import {
  ServiceMemo,
  ServiceMemoType,
  ServiceMemoPriority,
  PersonnelUser,
} from '../../types/serviceMemo';
import { ProjectBatch, BarangayItem } from '../../types/auth';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface CreateServiceMemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (memo: Omit<ServiceMemo, 'id' | 'findings_operational' | 'findings_tampered' | 'findings_battery_replacement' | 'findings_unit_replacement' | 'findings_fire_damaged' | 'findings_other'>) => void;
  onUpdate?: (memoId: string, updated: Partial<ServiceMemo>) => void;
  memoToEdit?: ServiceMemo | null;
  nextReferenceNumber: string;
  existingReferenceNumbers?: string[];
  availablePersonnel: PersonnelUser[];
  personnelLoading?: boolean;
  personnelError?: string | null;
}

export const CreateServiceMemoModal: React.FC<CreateServiceMemoModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  onUpdate,
  memoToEdit = null,
  nextReferenceNumber,
  existingReferenceNumbers = [],
  availablePersonnel,
  personnelLoading = false,
  personnelError = null,
}) => {
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [stepDirection, setStepDirection] = useState<'forward' | 'backward'>('forward');

  const goToStep = (nextStep: 1 | 2 | 3) => {
    setStepDirection(nextStep >= currentStep ? 'forward' : 'backward');
    setCurrentStep(nextStep);
  };

  // Form State
  const [memoType, setMemoType] = useState<ServiceMemoType>('dasureco');
  const [referenceNo, setReferenceNo] = useState(nextReferenceNumber);
  const [dateCreated, setDateCreated] = useState(new Date().toISOString().split('T')[0]);
  const [assignedPersonnel, setAssignedPersonnel] = useState<string[]>([]);
  const [personnelSearch, setPersonnelSearch] = useState('');
  const [contractorFee, setContractorFee] = useState<number>(3500);

  // Step 2 State
  const [projectBatches, setProjectBatches] = useState<ProjectBatch[]>([]);
  const [barangayList, setBarangayList] = useState<BarangayItem[]>([]);
  const [projectBatch, setProjectBatch] = useState('Window 1');
  const [selectedBarangays, setSelectedBarangays] = useState<string[]>([]);
  const [barangaySearch, setBarangaySearch] = useState('');
  const [priority, setPriority] = useState<ServiceMemoPriority>('medium');

  // Step 3 State
  const [selectedNature, setSelectedNature] = useState<string[]>([]);
  const [customNature, setCustomNature] = useState('');
  const [unitsForInspection, setUnitsForInspection] = useState<number>(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Sync state whenever modal opens or memoToEdit changes
  React.useEffect(() => {
    const fetchBatchAndBarangay = async () => {
      try {
        const [resBatches, resBgys] = await Promise.all([
          authFetch(`${API_BASE}/api/reference/project-batches`),
          authFetch(`${API_BASE}/api/reference/barangays`),
        ]);
        if (resBatches.ok && resBgys.ok) {
          const batches: ProjectBatch[] = await resBatches.json();
          const bgys: BarangayItem[] = await resBgys.json();
          setProjectBatches(batches);
          setBarangayList(bgys);
          if (!memoToEdit && batches.length > 0) {
            setProjectBatch(batches[0].name);
          }
        }
      } catch (e) {
        console.error('Failed to load batches/barangays:', e);
      }
    };

    if (isOpen) {
      fetchBatchAndBarangay();
      if (memoToEdit) {
        setReferenceNo(memoToEdit.memo_number);
        setMemoType(memoToEdit.memo_type);
        setDateCreated(memoToEdit.date_created);
        setAssignedPersonnel(memoToEdit.assigned_personnel);
        setContractorFee(memoToEdit.contractor_fee ?? 3500);
        setProjectBatch(memoToEdit.project_batch);
        setSelectedBarangays(memoToEdit.barangays);
        setPriority(memoToEdit.priority);
        setSelectedNature(memoToEdit.nature_of_request);
        setUnitsForInspection(memoToEdit.units_for_inspection);
        setTitle(memoToEdit.title);
        setDescription(memoToEdit.incident_description || '');
      } else {
        setReferenceNo(nextReferenceNumber);
        setMemoType('dasureco');
        setDateCreated(new Date().toISOString().split('T')[0]);
        setAssignedPersonnel([]);
        setContractorFee(3500);
        setProjectBatch('Window 1');
        setSelectedBarangays([]);
        setPriority('medium');
        setSelectedNature([]);
        setUnitsForInspection(1);
        setTitle('');
        setDescription('');
      }
      setStepDirection('forward');
      setCurrentStep(1);
    }
  }, [isOpen, nextReferenceNumber, memoToEdit]);

  // Real-time Reference Number Duplicate Check
  const isDuplicateRef = React.useMemo(() => {
    const clean = referenceNo.trim().toLowerCase();
    if (!clean) return false;
    // When editing, do not flag the current memo's own reference number
    if (memoToEdit && memoToEdit.memo_number.trim().toLowerCase() === clean) {
      return false;
    }
    return existingReferenceNumbers.some((ref) => ref.trim().toLowerCase() === clean);
  }, [referenceNo, existingReferenceNumbers, memoToEdit]);

  const filteredBarangays = React.useMemo(() => {
    const q = barangaySearch.toLowerCase().trim();
    return barangayList.filter((b) => {
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        (b.municipality && b.municipality.toLowerCase().includes(q))
      );
    });
  }, [barangayList, barangaySearch]);

  const filteredPersonnel = React.useMemo(() => {
    return availablePersonnel.filter(
      (p) =>
        p.name.toLowerCase().includes(personnelSearch.toLowerCase()) ||
        p.role.toLowerCase().includes(personnelSearch.toLowerCase()) ||
        p.category.toLowerCase().includes(personnelSearch.toLowerCase())
    );
  }, [availablePersonnel, personnelSearch]);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const commonNatureOptions = [
    'Inverter Intermittent Trip',
    'Battery Deep Discharge / Dead Cells',
    'Tampering / Meter Bypass Inspection',
    'Solar Panel Physical / Fire Damage',
    'Wiring & Charge Controller Fault',
    'Solar Generation Metric Discrepancy',
    'Routine Preventive Audit',
  ];

  // Personnel toggle helper
  const handleTogglePersonnel = (name: string) => {
    if (assignedPersonnel.includes(name)) {
      setAssignedPersonnel(assignedPersonnel.filter((p) => p !== name));
    } else {
      setAssignedPersonnel([...assignedPersonnel, name]);
    }
  };

  // Barangay toggle helper
  const handleToggleBarangay = (bgyName: string) => {
    if (selectedBarangays.includes(bgyName)) {
      setSelectedBarangays(selectedBarangays.filter((b) => b !== bgyName));
    } else {
      setSelectedBarangays([...selectedBarangays, bgyName]);
    }
  };

  // Nature toggle helper
  const handleToggleNature = (nature: string) => {
    if (selectedNature.includes(nature)) {
      setSelectedNature(selectedNature.filter((n) => n !== nature));
    } else {
      setSelectedNature([...selectedNature, nature]);
    }
  };

  const handleAddCustomNature = () => {
    if (customNature.trim() && !selectedNature.includes(customNature.trim())) {
      setSelectedNature([...selectedNature, customNature.trim()]);
      setCustomNature('');
    }
  };

  // Step Validation
  const canGoToStep2 = assignedPersonnel.length > 0 && referenceNo.trim() !== '' && !isDuplicateRef;
  const canGoToStep3 = selectedBarangays.length > 0;
  const canSubmit = selectedNature.length > 0 && unitsForInspection > 0;

  const formatRoleLabel = (role: string) => role.replace(/\s*\(([^)]+)\)\s*$/, ' - $1');

  const allNatureOptions = [
    ...commonNatureOptions,
    ...selectedNature.filter((n) => !commonNatureOptions.includes(n)),
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (memoToEdit && onUpdate) {
      onUpdate(memoToEdit.id, {
        memo_number: referenceNo.trim() || memoToEdit.memo_number,
        memo_type: memoType,
        title: title.trim() || `${selectedNature[0] || 'Inspection'} - ${selectedBarangays.join(', ')}`,
        incident_description: description.trim(),
        assigned_personnel: assignedPersonnel,
        project_batch: projectBatch,
        barangays: selectedBarangays,
        nature_of_request: selectedNature,
        priority,
        units_for_inspection: Number(unitsForInspection) || 1,
        date_created: dateCreated,
        contractor_fee: memoType === 'menba' ? contractorFee : undefined,
      });
    } else {
      onSubmit({
        memo_number: referenceNo.trim() || nextReferenceNumber,
        memo_type: memoType,
        title: title.trim() || `${selectedNature[0] || 'Inspection'} - ${selectedBarangays.join(', ')}`,
        incident_description: description.trim(),
        assigned_personnel: assignedPersonnel,
        project_batch: projectBatch,
        barangays: selectedBarangays,
        nature_of_request: selectedNature,
        priority,
        units_for_inspection: Number(unitsForInspection) || 1,
        date_created: dateCreated,
        status: 'unattended',
        contractor_fee: memoType === 'menba' ? contractorFee : undefined,
        is_paid: false,
      });
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/70 overscroll-contain sbu-backdrop-enter">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-modal sbu-modal-enter">
        {/* ========================================================
            MODAL HEADER & STEP PROGRESS BAR
           ======================================================== */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <IconBox variant="teal">
                <FileCheck2 className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              <div>
                <span className="text-xs font-medium text-teal-600 dark:text-teal-400">
                  {memoToEdit ? 'Modify Service Incident' : 'Technical Incident Dispatch'}
                </span>
                <h2 className="font-display text-lg sm:text-[20px] font-semibold tracking-[-0.015em] text-slate-900 dark:text-white">
                  {memoToEdit ? `Edit Service Memo (${memoToEdit.memo_number})` : 'Create New Service Memo'}
                </h2>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={1.85} />
            </button>
          </div>

          {/* 3-Column Segmented Stepper */}
          <nav aria-label="Service memo creation steps" className="grid grid-cols-3 gap-3">
            {(
              [
                { step: 1, label: '1. Memo Type & Assignees' },
                { step: 2, label: '2. Scope & Barangays' },
                { step: 3, label: '3. Nature & Units' },
              ] as const
            ).map(({ step, label }) => {
              const isCompleted = currentStep > step;
              const isActive = currentStep === step;
              return (
                <button
                  key={step}
                  type="button"
                  disabled={!isCompleted}
                  onClick={() => isCompleted && goToStep(step)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`flex flex-col gap-1.5 text-left rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 ${
                    isCompleted ? 'cursor-pointer group' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] sm:text-xs truncate transition-colors ${
                      isCompleted
                        ? 'text-slate-800 dark:text-slate-200 font-semibold group-hover:text-[#006784] dark:group-hover:text-teal-400'
                        : isActive
                        ? 'text-[#006784] dark:text-teal-400 font-semibold'
                        : 'text-slate-500 dark:text-slate-400 font-medium'
                    }`}
                  >
                    {isCompleted && (
                      <Check className="w-3 h-3 shrink-0 text-[#006784] dark:text-teal-400" strokeWidth={2} />
                    )}
                    <span className="truncate">{label}</span>
                  </span>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-[#006784] dark:bg-teal-500 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] origin-left ${
                        isCompleted || isActive ? 'w-full' : 'w-0'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* ========================================================
            MODAL STEP CONTENT
           ======================================================== */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-6 space-y-5">
          {/* ----------------------------------------------------
              STEP 1: MEMO TYPE & SEARCHABLE ASSIGNEES
             ---------------------------------------------------- */}
          {currentStep === 1 && (
            <div
              key="step-1"
              className={`space-y-5 ${
                stepDirection === 'forward' ? 'sbu-step-forward' : 'sbu-step-backward'
              }`}
            >
              {/* Memo Type Selector */}
              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Select Service Memo Type
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    onClick={() => setMemoType('dasureco')}
                    className={`p-4 rounded-xl border cursor-pointer transition-colors ${
                      memoType === 'dasureco'
                        ? 'border-teal-500 bg-teal-50/50 dark:bg-teal-950/40 ring-1 ring-teal-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <IconBox variant="teal">
                        <HardHat className="w-[18px] h-[18px]" strokeWidth={1.85} />
                      </IconBox>
                      {memoType === 'dasureco' && (
                        <div className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center">
                          <Check className="w-3 h-3" strokeWidth={2} />
                        </div>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      DASURECO Field Coordinators
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Internal cooperative staff & linemen. Regular itinerary dispatch.
                    </p>
                  </div>

                  <div
                    onClick={() => setMemoType('menba')}
                    className={`p-4 rounded-xl border cursor-pointer transition-colors ${
                      memoType === 'menba'
                        ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/40 ring-1 ring-amber-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <IconBox variant="amber">
                        <Briefcase className="w-[18px] h-[18px]" strokeWidth={1.85} />
                      </IconBox>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                        Paid Contractor
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      MENBA Service Provider
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Third-party contracted technical service. Paid and invoiced upon attendance.
                    </p>
                  </div>
                </div>

                {memoType === 'menba' && (
                  <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between gap-3 mt-2">
                    <span className="text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" strokeWidth={2} />
                      Agreed Contractor Memo Fee:
                    </span>
                    <div className="flex items-center gap-1 w-36">
                      <span className="text-xs font-bold text-amber-700 dark:text-amber-300">₱</span>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={contractorFee}
                        onChange={(e) => setContractorFee(Number(e.target.value))}
                        className="w-full px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-amber-500/40 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Reference No & Date Created */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Reference No. (Constant Format)
                  </label>
                  <input
                    type="text"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    placeholder="e.g. SM-00001"
                    className={`w-full px-3.5 py-2 rounded-xl text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800/80 border focus:outline-none focus:ring-1 ${
                      isDuplicateRef
                        ? 'border-rose-500 focus:ring-rose-500 text-rose-600 dark:text-rose-400'
                        : 'border-slate-200 dark:border-slate-700 text-teal-600 dark:text-teal-400 focus:ring-teal-500'
                    }`}
                  />
                  {isDuplicateRef ? (
                    <p className="text-[11px] font-semibold text-rose-500 flex items-center gap-1 mt-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                      Reference number "{referenceNo}" is already in use. Please use a unique number.
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400">
                      Auto-generated sequential. Admin can edit if syncing with existing paper record.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Date Created
                  </label>
                  <input
                    type="date"
                    value={dateCreated}
                    onChange={(e) => setDateCreated(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              {/* Multi-Personnel Searchable Assignee */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Assign To (Personnel may be many)
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {assignedPersonnel.length} assigned
                  </span>
                </div>

                {personnelLoading && <p role="status" className="text-xs text-slate-500">Loading personnel directory...</p>}
                {personnelError && <p role="alert" className="text-xs text-rose-600">{personnelError}</p>}
                {!personnelLoading && !personnelError && availablePersonnel.length === 0 && (
                  <p role="status" className="text-xs text-slate-500">No personnel available in the directory.</p>
                )}
                {/* Selected Personnel Chips */}
                {assignedPersonnel.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60">
                    {assignedPersonnel.map((person) => (
                      <span
                        key={person}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-dasureco-teal dark:text-teal-300 border border-teal-200 dark:border-teal-800"
                      >
                        {person}
                        <button
                          type="button"
                          onClick={() => handleTogglePersonnel(person)}
                          aria-label={`Remove ${person}`}
                          className="rounded-full p-0.5 hover:bg-teal-100 dark:hover:bg-teal-900/70 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" strokeWidth={2} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Search Bar for Personnel Directory */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2} />
                  <input
                    type="text"
                    value={personnelSearch}
                    onChange={(e) => setPersonnelSearch(e.target.value)}
                    placeholder="Search personnel by name, role, or category..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                {/* Categorized Personnel Multi-Select Cards */}
                <div className="max-h-44 overflow-y-auto overscroll-contain space-y-1.5 pr-1 scrollbar-thin">
                  {filteredPersonnel.map((user) => {
                    const isSelected = assignedPersonnel.includes(user.name);
                    return (
                      <div
                        key={user.id}
                        onClick={() => handleTogglePersonnel(user.name)}
                        className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer text-xs transition-colors ${
                          isSelected
                            ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/35 ring-1 ring-teal-500/20 text-slate-900 dark:text-white font-semibold'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-6 h-6 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-teal-500/15 text-dasureco-teal dark:text-teal-300'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {user.avatar_initials}
                          </div>
                          <div className="min-w-0 truncate">
                            <span className="font-bold text-slate-900 dark:text-white">{user.name}</span>
                            <span className="text-[10px] text-slate-400 ml-2">
                              ({formatRoleLabel(user.role)})
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                            {user.category}
                          </span>
                          <div
                            className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                              isSelected
                                ? 'bg-dasureco-teal dark:bg-teal-600 border-dasureco-teal dark:border-teal-600 text-white'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" strokeWidth={2} />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ----------------------------------------------------
              STEP 2: PROJECT BATCH, MULTI-BARANGAYS & PRIORITY
             ---------------------------------------------------- */}
          {currentStep === 2 && (
            <div
              key="step-2"
              className={`space-y-5 ${
                stepDirection === 'forward' ? 'sbu-step-forward' : 'sbu-step-backward'
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Project Batch
                  </label>
                  <select
                    value={projectBatch}
                    onChange={(e) => setProjectBatch(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  >
                    {projectBatches.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name} {b.description ? `(${b.description})` : ''}
                      </option>
                    ))}
                    {projectBatch && !projectBatches.some((b) => b.name === projectBatch) && (
                      <option value={projectBatch}>{projectBatch}</option>
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Level of Priority
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['low', 'medium', 'high', 'critical'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`py-1.5 rounded-xl text-xs font-bold capitalize transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] border ${
                          priority === p
                            ? p === 'critical'
                              ? 'bg-rose-500 text-white border-rose-500'
                              : p === 'high'
                              ? 'bg-orange-500 text-white border-orange-500'
                              : p === 'medium'
                              ? 'bg-amber-500 text-white border-amber-500'
                              : 'bg-teal-600 text-white border-teal-600'
                            : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Multi-Barangay Selection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Covered Barangays (Barangay may be many)
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {selectedBarangays.length} selected
                  </span>
                </div>

                {/* Selected Barangay Chips */}
                {selectedBarangays.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700/60">
                    {selectedBarangays.map((bgy) => (
                      <span
                        key={bgy}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-dasureco-teal dark:text-teal-300 border border-teal-200 dark:border-teal-800"
                      >
                        <MapPin className="w-3 h-3" strokeWidth={2} />
                        {bgy}
                        <button
                          type="button"
                          onClick={() => handleToggleBarangay(bgy)}
                          aria-label={`Remove ${bgy}`}
                          className="rounded-full p-0.5 hover:bg-teal-100 dark:hover:bg-teal-900/70 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" strokeWidth={2} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Barangay Search Bar */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" strokeWidth={2} />
                  <input
                    type="text"
                    value={barangaySearch}
                    onChange={(e) => setBarangaySearch(e.target.value)}
                    placeholder="Search by barangay or municipality..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                {/* Barangay Grid Multi-selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto overscroll-contain p-1 scrollbar-thin">
                  {filteredBarangays.map((b) => {
                    const isSelected = selectedBarangays.includes(b.name);
                    return (
                      <div
                        key={b.id}
                        onClick={() => handleToggleBarangay(b.name)}
                        className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] text-xs ${
                          isSelected
                            ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/35 ring-1 ring-teal-500/20 text-slate-900 dark:text-white font-semibold'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-medium">{b.name}</div>
                          {b.municipality && (
                            <div className="text-[10px] text-slate-400 font-normal truncate">{b.municipality}</div>
                          )}
                        </div>
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-dasureco-teal dark:bg-teal-600 border-dasureco-teal dark:border-teal-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" strokeWidth={2} />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ----------------------------------------------------
              STEP 3: NATURE OF REQUEST, UNITS & DESCRIPTION
             ---------------------------------------------------- */}
          {currentStep === 3 && (
            <div
              key="step-3"
              className={`space-y-5 ${
                stepDirection === 'forward' ? 'sbu-step-forward' : 'sbu-step-backward'
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Incident Title / Summary
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Inverter Trip & Battery Replacement Inspection"
                    className="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 font-semibold"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Units for Inspection
                  </label>
                  <div className="flex items-center rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 overflow-hidden focus-within:ring-1 focus-within:ring-teal-500">
                    <button
                      type="button"
                      disabled={unitsForInspection <= 1}
                      onClick={() => setUnitsForInspection((prev) => Math.max(1, prev - 1))}
                      aria-label="Decrease units for inspection"
                      className="px-2.5 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 disabled:text-slate-300 dark:disabled:text-slate-600 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                    <input
                      type="number"
                      min="1"
                      value={unitsForInspection}
                      onChange={(e) => setUnitsForInspection(Math.max(1, Number(e.target.value)))}
                      className="w-full py-2 text-center text-xs font-mono font-bold tabular-nums bg-transparent text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      onClick={() => setUnitsForInspection((prev) => Math.max(1, prev + 1))}
                      aria-label="Increase units for inspection"
                      className="px-2.5 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Nature of Request Tag Selector */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Nature of Request (Select all that apply)
                </label>
                <div className="flex flex-wrap gap-2">
                  {allNatureOptions.map((opt) => {
                    const isSelected = selectedNature.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleToggleNature(opt)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-[transform,opacity,background-color,border-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] border cursor-pointer ${
                          isSelected
                            ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={2} />}
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {/* Add Custom Nature Tag */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={customNature}
                    onChange={(e) => setCustomNature(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddCustomNature())}
                    placeholder="Add other nature of request..."
                    className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomNature}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Incident Description / Instructions */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Incident Details & Field Inspection Instructions
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detail the reported malfunction, consumer complaints, physical location landmarks, or specific diagnostic steps..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>
            </div>
          )}
        </div>

        {/* ========================================================
            MODAL FOOTER & NAVIGATION BUTTONS
           ======================================================== */}
        <div className="py-4 px-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-between shrink-0">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={() => goToStep((currentStep - 1) as 1 | 2 | 3)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98] transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.85} /> Back
            </button>
          ) : (
            <div />
          )}

          {currentStep < 3 ? (
            <button
              type="button"
              disabled={currentStep === 1 ? !canGoToStep2 : !canGoToStep3}
              onClick={() => goToStep((currentStep + 1) as 1 | 2 | 3)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold active:scale-[0.98] transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                (currentStep === 1 ? canGoToStep2 : canGoToStep3)
                  ? 'bg-dasureco-teal hover:bg-dasureco-teal-dark dark:bg-teal-600 dark:hover:bg-teal-500 text-white shadow-xs cursor-pointer'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              Next Step <ChevronRight className="w-4 h-4" strokeWidth={1.85} />
            </button>
          ) : (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className={`flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-semibold active:scale-[0.98] transition-[transform,opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                canSubmit
                  ? 'bg-dasureco-teal hover:bg-dasureco-teal-dark dark:bg-teal-600 dark:hover:bg-teal-500 text-white shadow-xs cursor-pointer'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              <Check className="w-4 h-4" strokeWidth={1.85} /> {memoToEdit ? 'Save Changes' : 'Create Service Memo'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
