import React, { useState, useRef } from 'react';
import {
  X,
  CheckCircle2,
  Calendar,
  AlertTriangle,
  BatteryCharging,
  RefreshCw,
  Flame,
  HelpCircle,
  Receipt,
  FileCheck,
  Camera,
  Upload,
  Trash2,
  Image as ImageIcon,
} from 'lucide-react';
import { ServiceMemo, ProofPhoto } from '../../types/serviceMemo';

const PHOTO_LABELS = [
  'Site Arrival',
  'Damaged/Replaced Equipment',
  'Completed Repair',
  'MCO Sign-off Slip',
  'General On-site Photo',
];

interface AttendServiceMemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  memo: ServiceMemo | null;
  onConfirmAttend: (
    memoId: string,
    data: {
      date_attended: string;
      findings_operational: number;
      findings_tampered: number;
      findings_battery_replacement: number;
      findings_unit_replacement: number;
      findings_fire_damaged: number;
      findings_other: number;
      findings_notes?: string;
      proof_photos?: ProofPhoto[];
      contractor_fee?: number;
      contractor_receipt_no?: string;
      is_paid?: boolean;
    }
  ) => void;
}

export const AttendServiceMemoModal: React.FC<AttendServiceMemoModalProps> = ({
  isOpen,
  onClose,
  memo,
  onConfirmAttend,
}) => {
  if (!isOpen || !memo) return null;

  const [dateAttended, setDateAttended] = useState(
    memo.date_attended || new Date().toISOString().split('T')[0]
  );
  const [operational, setOperational] = useState<number>(memo.findings_operational || 0);
  const [tampered, setTampered] = useState<number>(memo.findings_tampered || 0);
  const [batteryRep, setBatteryRep] = useState<number>(memo.findings_battery_replacement || 0);
  const [unitRep, setUnitRep] = useState<number>(memo.findings_unit_replacement || 0);
  const [fireDamaged, setFireDamaged] = useState<number>(memo.findings_fire_damaged || 0);
  const [otherFindings, setOtherFindings] = useState<number>(memo.findings_other || 0);
  const [findingsNotes, setFindingsNotes] = useState(memo.findings_notes || '');

  // Proof Photos
  const [proofPhotos, setProofPhotos] = useState<ProofPhoto[]>(memo.proof_photos || []);
  const [selectedLabel, setSelectedLabel] = useState<string>(PHOTO_LABELS[0]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Contractor Payment
  const [contractorFee, setContractorFee] = useState<number>(memo.contractor_fee || 3500);
  const [receiptNo, setReceiptNo] = useState(memo.contractor_receipt_no || '');
  const [isPaid, setIsPaid] = useState<boolean>(memo.is_paid || false);

  const totalAccountedUnits =
    operational + tampered + batteryRep + unitRep + fireDamaged + otherFindings;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    if (proofPhotos.length >= 3) {
      alert('Maximum of 3 proof photos allowed per service memo.');
      return;
    }

    const file = files[0];
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      const newPhoto: ProofPhoto = {
        id: `PHOTO-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        label: selectedLabel,
        photo_url: base64String,
        timestamp: new Date().toISOString().replace('T', ' ').substring(0, 16),
      };
      setProofPhotos((prev) => [...prev, newPhoto].slice(0, 3));
      // Reset input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = (id: string) => {
    setProofPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirmAttend(memo.id, {
      date_attended: dateAttended,
      findings_operational: Number(operational) || 0,
      findings_tampered: Number(tampered) || 0,
      findings_battery_replacement: Number(batteryRep) || 0,
      findings_unit_replacement: Number(unitRep) || 0,
      findings_fire_damaged: Number(fireDamaged) || 0,
      findings_other: Number(otherFindings) || 0,
      findings_notes: findingsNotes.trim(),
      proof_photos: proofPhotos,
      contractor_fee: memo.memo_type === 'menba' ? Number(contractorFee) || 0 : undefined,
      contractor_receipt_no: memo.memo_type === 'menba' ? receiptNo.trim() : undefined,
      is_paid: memo.memo_type === 'menba' ? isPaid : undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold text-teal-600 dark:text-teal-400">
                {memo.memo_number}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
                  memo.memo_type === 'menba'
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                    : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                }`}
              >
                {memo.memo_type === 'menba' ? 'MENBA (Paid Contractor)' : 'DASURECO Staff'}
              </span>
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-1">
              Record Attendance & Unit Findings
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Memo Overview Pill */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>Covered Barangays:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {memo.barangays.join(', ')}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>Assigned Personnel:</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {memo.assigned_personnel.join(', ')}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>Scope of Units to Inspect:</span>
              <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                {memo.units_for_inspection} Units
              </span>
            </div>
          </div>

          {/* Date Attended */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Calendar size={14} className="text-teal-600 dark:text-teal-400" />
              Date Attended (When field personnel executed the memo)
            </label>
            <input
              type="date"
              required
              value={dateAttended}
              onChange={(e) => setDateAttended(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          {/* Unit Findings Breakdown Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Unit Findings Breakdown (Will update Barangay Summary)
              </label>
              <span className="text-[11px] font-mono font-bold text-slate-400">
                Accounted: {totalAccountedUnits} / {memo.units_for_inspection}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {/* Operational */}
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 space-y-1">
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 size={13} /> Operational
                </span>
                <input
                  type="number"
                  min="0"
                  value={operational}
                  onChange={(e) => setOperational(Math.max(0, Number(e.target.value)))}
                  className="w-full px-2 py-1 rounded-lg text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-emerald-500/30 text-slate-900 dark:text-white"
                />
              </div>

              {/* Tampered */}
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 space-y-1">
                <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1">
                  <AlertTriangle size={13} /> Tampered
                </span>
                <input
                  type="number"
                  min="0"
                  value={tampered}
                  onChange={(e) => setTampered(Math.max(0, Number(e.target.value)))}
                  className="w-full px-2 py-1 rounded-lg text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-rose-500/30 text-slate-900 dark:text-white"
                />
              </div>

              {/* Battery Replacement */}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-1">
                <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                  <BatteryCharging size={13} /> Battery Rep.
                </span>
                <input
                  type="number"
                  min="0"
                  value={batteryRep}
                  onChange={(e) => setBatteryRep(Math.max(0, Number(e.target.value)))}
                  className="w-full px-2 py-1 rounded-lg text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-amber-500/30 text-slate-900 dark:text-white"
                />
              </div>

              {/* Unit Replacement */}
              <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 space-y-1">
                <span className="text-[11px] font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1">
                  <RefreshCw size={13} /> Unit Rep.
                </span>
                <input
                  type="number"
                  min="0"
                  value={unitRep}
                  onChange={(e) => setUnitRep(Math.max(0, Number(e.target.value)))}
                  className="w-full px-2 py-1 rounded-lg text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-purple-500/30 text-slate-900 dark:text-white"
                />
              </div>

              {/* Fire-Damaged */}
              <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/20 space-y-1">
                <span className="text-[11px] font-bold text-orange-700 dark:text-orange-300 flex items-center gap-1">
                  <Flame size={13} /> Fire-Damaged
                </span>
                <input
                  type="number"
                  min="0"
                  value={fireDamaged}
                  onChange={(e) => setFireDamaged(Math.max(0, Number(e.target.value)))}
                  className="w-full px-2 py-1 rounded-lg text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-orange-500/30 text-slate-900 dark:text-white"
                />
              </div>

              {/* Other Findings */}
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <HelpCircle size={13} /> Other Findings
                </span>
                <input
                  type="number"
                  min="0"
                  value={otherFindings}
                  onChange={(e) => setOtherFindings(Math.max(0, Number(e.target.value)))}
                  className="w-full px-2 py-1 rounded-lg text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Proof Photos Upload Section (Up to 3 Photos) */}
          <div className="space-y-2.5 p-4 rounded-2xl bg-teal-500/5 border border-teal-500/20">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                <Camera size={15} className="text-teal-600 dark:text-teal-400" />
                Proof of Inspection Photos ({proofPhotos.length}/3)
              </label>
              <span className="text-[11px] text-slate-400 dark:text-slate-400">
                Max 3 labeled photos
              </span>
            </div>

            {/* Existing / Staged Photos Preview Grid */}
            {proofPhotos.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {proofPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="relative group rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shadow-xs"
                  >
                    <div className="aspect-video w-full overflow-hidden bg-slate-900 flex items-center justify-center">
                      <img
                        src={photo.photo_url}
                        alt={photo.label}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    </div>
                    <div className="p-2 bg-white dark:bg-slate-900 text-[10px]">
                      <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                        {photo.label}
                      </p>
                      <p className="text-slate-400 text-[9px]">{photo.timestamp}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(photo.id)}
                      className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-rose-600/90 hover:bg-rose-700 text-white shadow transition-all"
                      title="Remove Photo"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Photo Upload Controls */}
            {proofPhotos.length < 3 && (
              <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                <select
                  value={selectedLabel}
                  onChange={(e) => setSelectedLabel(e.target.value)}
                  className="w-full sm:w-auto flex-1 px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  {PHOTO_LABELS.map((lbl) => (
                    <option key={lbl} value={lbl}>
                      {lbl}
                    </option>
                  ))}
                </select>

                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="proof-photo-file-input"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition-colors"
                >
                  <Upload size={13} />
                  Choose Image
                </button>
              </div>
            )}
          </div>

          {/* Findings Notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Resolution Remarks & Technician Observations
            </label>
            <textarea
              rows={2}
              value={findingsNotes}
              onChange={(e) => setFindingsNotes(e.target.value)}
              placeholder="e.g. Inverter replaced with refurbished unit #INV-042; MCO re-oriented on battery overload warnings..."
              className="w-full px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>

          {/* MENBA Payment Settlement Section */}
          {memo.memo_type === 'menba' && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-3">
              <h4 className="text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <Receipt size={15} />
                MENBA Contractor Billing Settlement
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-medium text-slate-700 dark:text-slate-300">
                    Contractor Fee (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={contractorFee}
                    onChange={(e) => setContractorFee(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-lg text-xs font-mono font-semibold bg-white dark:bg-slate-900 border border-amber-500/40 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-slate-700 dark:text-slate-300">
                    Voucher / Official Receipt #
                  </label>
                  <input
                    type="text"
                    value={receiptNo}
                    onChange={(e) => setReceiptNo(e.target.value)}
                    placeholder="e.g. OR-884920 or CV-2026-10"
                    className="w-full px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-amber-500/40 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPaid}
                    onChange={(e) => setIsPaid(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-teal-600 focus:ring-teal-500"
                  />
                  Mark Contractor as Paid & Disbursed
                </label>
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded-md ${
                    isPaid
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {isPaid ? 'Paid' : 'Pending Billing'}
                </span>
              </div>
            </div>
          )}

          {/* Submit Action */}
          <div className="pt-2">
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs shadow-xs transition-colors cursor-pointer"
            >
              <FileCheck size={16} />
              Save Attendance & Update Barangay Monitoring
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
