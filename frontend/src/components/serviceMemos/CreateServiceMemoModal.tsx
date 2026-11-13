import React, { useState } from 'react';
import {
  X,
  Check,
  ChevronRight,
  ChevronLeft,
  Search,
  Building2,
  Users,
  MapPin,
  Calendar,
  AlertTriangle,
  FileText,
  Receipt,
  Plus,
  ShieldCheck,
  Briefcase,
} from 'lucide-react';
import {
  ServiceMemo,
  ServiceMemoType,
  ServiceMemoPriority,
  PersonnelUser,
} from '../../types/serviceMemo';
import { ProjectBatch, BarangayItem } from '../../types/auth';
import { API_BASE } from '../../config/apiConfig';

interface CreateServiceMemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (memo: Omit<ServiceMemo, 'id' | 'findings_operational' | 'findings_tampered' | 'findings_battery_replacement' | 'findings_unit_replacement' | 'findings_fire_damaged' | 'findings_other'>) => void;
  onUpdate?: (memoId: string, updated: Partial<ServiceMemo>) => void;
  memoToEdit?: ServiceMemo | null;
  nextReferenceNumber: string;
  existingReferenceNumbers?: string[];
  availablePersonnel: PersonnelUser[];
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
}) => {
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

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
          fetch(`${API_BASE}/api/admin/project-batches`),
          fetch(`${API_BASE}/api/admin/barangays`),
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
        {/* ========================================================
            MODAL HEADER & STEP PROGRESS BAR
           ======================================================== */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40">
          <div className="flex items-center justify-between mb-3">
            <div>
              <span className="text-xs font-medium text-teal-600 dark:text-teal-400">
                {memoToEdit ? 'Modify Service Incident' : 'Technical Incident Dispatch'}
              </span>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText size={18} className="text-teal-600 dark:text-teal-400" />
                {memoToEdit ? `Edit Service Memo (${memoToEdit.memo_number})` : 'Create New Service Memo'}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          {/* Stepper Progress Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span
                className={
                  currentStep >= 1 ? 'text-teal-600 dark:text-teal-400 font-bold' : 'text-slate-400'
                }
              >
                1. Memo Type & Assignees
              </span>
              <span
                className={
                  currentStep >= 2 ? 'text-teal-600 dark:text-teal-400 font-bold' : 'text-slate-400'
                }
              >
                2. Scope & Barangays
              </span>
              <span
                className={
                  currentStep >= 3 ? 'text-teal-600 dark:text-teal-400 font-bold' : 'text-slate-400'
                }
              >
                3. Nature & Units
              </span>
            </div>

            <div className="h-2 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-600 dark:bg-teal-400 transition-all duration-300 ease-out"
                style={{
                  width: currentStep === 1 ? '33.3%' : currentStep === 2 ? '66.6%' : '100%',
                }}
              />
            </div>
          </div>
        </div>

        {/* ========================================================
            MODAL STEP CONTENT
           ======================================================== */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* ----------------------------------------------------
              STEP 1: MEMO TYPE & SEARCHABLE ASSIGNEES
             ---------------------------------------------------- */}
          {currentStep === 1 && (
            <div className="space-y-5 animate-in fade-in duration-150">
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
                      <div className="p-2 rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
                        <Building2 size={18} />
                      </div>
                      {memoType === 'dasureco' && (
                        <div className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center">
                          <Check size={12} />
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
                      <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                        <Briefcase size={18} />
                      </div>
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
                      <Receipt size={15} className="text-amber-600" />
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
                      <AlertTriangle size={12} />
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

                {/* Selected Personnel Chips */}
                {assignedPersonnel.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                    {assignedPersonnel.map((person) => (
                      <span
                        key={person}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30"
                      >
                        {person}
                        <button
                          type="button"
                          onClick={() => handleTogglePersonnel(person)}
                          className="hover:text-rose-500 transition-colors"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Search Bar for Personnel Directory */}
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={personnelSearch}
                    onChange={(e) => setPersonnelSearch(e.target.value)}
                    placeholder="Search personnel by name, role, or category..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                {/* Categorized Personnel Dropdown / List */}
                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredPersonnel.map((user) => {
                    const isSelected = assignedPersonnel.includes(user.name);
                    return (
                      <div
                        key={user.id}
                        onClick={() => handleTogglePersonnel(user.name)}
                        className={`p-2.5 flex items-center justify-between cursor-pointer text-xs transition-colors ${
                          isSelected
                            ? 'bg-teal-500/10 text-teal-800 dark:text-teal-200 font-semibold'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] font-extrabold flex items-center justify-center">
                            {user.avatar_initials}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white">{user.name}</span>
                            <span className="text-[10px] text-slate-400 ml-2">({user.role})</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                            {user.category}
                          </span>
                          <div
                            className={`w-4 h-4 rounded border flex items-center justify-center ${
                              isSelected
                                ? 'bg-teal-600 border-teal-600 text-white'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {isSelected && <Check size={10} />}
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
            <div className="space-y-5 animate-in fade-in duration-150">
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
                        className={`py-1.5 rounded-xl text-xs font-bold capitalize transition-all border ${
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
                  <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
                    {selectedBarangays.map((bgy) => (
                      <span
                        key={bgy}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                      >
                        <MapPin size={11} />
                        {bgy}
                        <button
                          type="button"
                          onClick={() => handleToggleBarangay(bgy)}
                          className="hover:text-rose-500 transition-colors"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Barangay Search Bar */}
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={barangaySearch}
                    onChange={(e) => setBarangaySearch(e.target.value)}
                    placeholder="Search by barangay or municipality..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>

                {/* Barangay Grid Multi-selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-1">
                  {filteredBarangays.map((b) => {
                    const isSelected = selectedBarangays.includes(b.name);
                    return (
                      <div
                        key={b.id}
                        onClick={() => handleToggleBarangay(b.name)}
                        className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all text-xs ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-500 text-amber-900 dark:text-amber-200 font-bold'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-medium">{b.name}</div>
                          {b.municipality && (
                            <div className="text-[10px] text-slate-400 font-normal truncate">{b.municipality}</div>
                          )}
                        </div>
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-amber-500 border-amber-500 text-slate-950'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {isSelected && <Check size={10} />}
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
            <div className="space-y-5 animate-in fade-in duration-150">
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
                  <input
                    type="number"
                    min="1"
                    value={unitsForInspection}
                    onChange={(e) => setUnitsForInspection(Math.max(1, Number(e.target.value)))}
                    className="w-full px-3.5 py-2 rounded-xl text-xs font-mono font-bold bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              {/* Nature of Request Tag Selector */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Nature of Request (Select all that apply)
                </label>
                <div className="flex flex-wrap gap-2">
                  {commonNatureOptions.map((opt) => {
                    const isSelected = selectedNature.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleToggleNature(opt)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                          isSelected
                            ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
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
        <div className="p-4 px-6 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-between">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={() => setCurrentStep((prev) => (prev - 1) as 1 | 2 | 3)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronLeft size={16} /> Back
            </button>
          ) : (
            <div />
          )}

          {currentStep < 3 ? (
            <button
              type="button"
              disabled={currentStep === 1 ? !canGoToStep2 : !canGoToStep3}
              onClick={() => setCurrentStep((prev) => (prev + 1) as 1 | 2 | 3)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-xs transition-colors cursor-pointer"
            >
              Next Step <ChevronRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-medium bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white shadow-xs transition-colors cursor-pointer"
            >
              <Check size={16} /> {memoToEdit ? 'Save Changes' : 'Create Service Memo'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
