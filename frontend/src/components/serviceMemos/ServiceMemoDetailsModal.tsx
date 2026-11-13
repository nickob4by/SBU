import React, { useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  MapPin,
  Users,
  AlertCircle,
  FileText,
  CheckCircle2,
  AlertTriangle,
  BatteryCharging,
  RefreshCw,
  Flame,
  HelpCircle,
  Receipt,
  Camera,
  Printer,
  Edit,
  ExternalLink,
  ZoomIn,
} from 'lucide-react';
import { ServiceMemo, ProofPhoto } from '../../types/serviceMemo';

interface ServiceMemoDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  memo: ServiceMemo | null;
  isAdmin?: boolean;
  onEditMemo?: (memo: ServiceMemo) => void;
  onAttendMemo?: (memo: ServiceMemo) => void;
}

export const ServiceMemoDetailsModal: React.FC<ServiceMemoDetailsModalProps> = ({
  isOpen,
  onClose,
  memo,
  isAdmin = false,
  onEditMemo,
  onAttendMemo,
}) => {
  const [lightboxPhoto, setLightboxPhoto] = useState<ProofPhoto | null>(null);

  if (!isOpen || !memo) return null;

  // Turnaround calculation
  let turnaroundDays: number | null = null;
  if (memo.date_attended && memo.date_created) {
    const created = new Date(memo.date_created).getTime();
    const attended = new Date(memo.date_attended).getTime();
    turnaroundDays = Math.max(0, Math.round((attended - created) / (1000 * 60 * 60 * 24)));
  }

  const totalAccountedUnits =
    (memo.findings_operational || 0) +
    (memo.findings_tampered || 0) +
    (memo.findings_battery_replacement || 0) +
    (memo.findings_unit_replacement || 0) +
    (memo.findings_fire_damaged || 0) +
    (memo.findings_other || 0);

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
        <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-start justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-base font-semibold text-teal-600 dark:text-teal-400">
                  {memo.memo_number}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${
                    memo.memo_type === 'menba'
                      ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                      : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                  }`}
                >
                  {memo.memo_type === 'menba' ? 'MENBA Contractor' : 'DASURECO Staff'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium capitalize ${
                    memo.status === 'attended' || memo.status === 'paid'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {memo.status}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium capitalize ${
                    memo.priority === 'critical'
                      ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                      : memo.priority === 'high'
                      ? 'bg-orange-500/20 text-orange-700 dark:text-orange-300'
                      : memo.priority === 'medium'
                      ? 'bg-blue-500/20 text-blue-700 dark:text-blue-300'
                      : 'bg-slate-500/20 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {memo.priority} priority
                </span>
              </div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white mt-1.5 leading-snug">
                {memo.title}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X size={18} />
            </button>
          </div>

          {/* Content Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Incident Narrative */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2">
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <FileText size={14} className="text-teal-600 dark:text-teal-400" />
                Incident Narrative & Context
              </h4>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                {memo.incident_description || 'No detailed narrative provided.'}
              </p>
              {memo.nature_of_request && memo.nature_of_request.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {memo.nature_of_request.map((nature, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20 text-[10px] font-semibold"
                    >
                      {nature}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Scope & Assignees Info Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Scope & Location */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/30 border border-slate-200 dark:border-slate-800 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <MapPin size={14} className="text-teal-600 dark:text-teal-400" />
                  Target Project & Barangays
                </h4>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Project Batch:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {memo.project_batch}
                    </span>
                  </div>
                  <div className="flex justify-between items-start">
                    <span className="text-slate-500">Barangays:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 text-right">
                      {memo.barangays.join(', ')}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Units for Inspection:</span>
                    <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                      {memo.units_for_inspection} Units
                    </span>
                  </div>
                </div>
              </div>

              {/* Personnel & Timeline */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/30 border border-slate-200 dark:border-slate-800 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Users size={14} className="text-teal-600 dark:text-teal-400" />
                  Assigned Team & Timeline
                </h4>
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-slate-500 block mb-1">Assigned Personnel:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {memo.assigned_personnel.map((person, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700/80 text-slate-800 dark:text-slate-200 text-[11px] font-bold border border-slate-200 dark:border-slate-600"
                        >
                          {person}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500 flex items-center gap-1">
                      <Calendar size={12} /> Date Issued:
                    </span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {memo.date_created}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 flex items-center gap-1">
                      <Clock size={12} /> Date Attended:
                    </span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {memo.date_attended || 'Pending Inspection'}
                    </span>
                  </div>
                  {turnaroundDays !== null && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Turnaround Duration:</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {turnaroundDays} {turnaroundDays === 1 ? 'day' : 'days'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Inspection Findings Breakdown */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-teal-600 dark:text-teal-400" />
                  Recorded Unit Breakdown Findings
                </h4>
                <span className="text-xs font-mono font-medium text-slate-500 tabular-nums">
                  Accounted: {totalAccountedUnits} / {memo.units_for_inspection}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-center">
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                  <p className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                    Operational
                  </p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {memo.findings_operational || 0}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20">
                  <p className="text-[10px] font-medium text-rose-700 dark:text-rose-300">Tampered</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                    {memo.findings_tampered || 0}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                  <p className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                    Battery Rep.
                  </p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                    {memo.findings_battery_replacement || 0}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/20">
                  <p className="text-[10px] font-medium text-purple-700 dark:text-purple-300">
                    Unit Rep.
                  </p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-purple-600 dark:text-purple-400 mt-0.5">
                    {memo.findings_unit_replacement || 0}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-orange-500/10 border border-orange-500/20">
                  <p className="text-[10px] font-medium text-orange-700 dark:text-orange-300">
                    Fire-Damaged
                  </p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-orange-600 dark:text-orange-400 mt-0.5">
                    {memo.findings_fire_damaged || 0}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <p className="text-[10px] font-medium text-slate-700 dark:text-slate-300">Other</p>
                  <p className="text-lg font-semibold font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                    {memo.findings_other || 0}
                  </p>
                </div>
              </div>

              {memo.findings_notes && (
                <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                    Resolution Remarks & Observations:
                  </span>
                  <p className="text-slate-600 dark:text-slate-400 italic">
                    "{memo.findings_notes}"
                  </p>
                </div>
              )}
            </div>

            {/* Proof Photos Gallery */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Camera size={14} className="text-teal-600 dark:text-teal-400" />
                Proof of Inspection Photos ({memo.proof_photos?.length || 0})
              </h4>

              {memo.proof_photos && memo.proof_photos.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {memo.proof_photos.map((photo) => (
                    <div
                      key={photo.id}
                      onClick={() => setLightboxPhoto(photo)}
                      className="group relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer shadow-xs hover:shadow-md transition-all"
                    >
                      <div className="aspect-video w-full overflow-hidden bg-slate-900 flex items-center justify-center">
                        <img
                          src={photo.photo_url}
                          alt={photo.label}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-slate-950/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <span className="p-2 rounded-full bg-white/90 text-slate-900 shadow">
                            <ZoomIn size={16} />
                          </span>
                        </div>
                      </div>
                      <div className="p-2.5 bg-white dark:bg-slate-900">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                          {photo.label}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {photo.timestamp}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-xs text-slate-400">
                  No proof of inspection photos uploaded yet.
                </div>
              )}
            </div>

            {/* MENBA Payment Details (if applicable) */}
            {memo.memo_type === 'menba' && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Receipt size={14} />
                  MENBA Contractor Billing Settlement
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
                  <div>
                    <span className="text-slate-500 block">Contractor Fee:</span>
                    <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-sm">
                      ₱{(memo.contractor_fee || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Voucher / OR #:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                      {memo.contractor_receipt_no || 'Unassigned'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Payment Status:</span>
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase mt-0.5 ${
                        memo.is_paid
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {memo.is_paid ? 'Paid & Disbursed' : 'Pending Billing'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between gap-3">
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Printer size={14} />
              Print Memo
            </button>

            <div className="flex items-center gap-2">
              {isAdmin && onEditMemo && (
                <button
                  onClick={() => {
                    onClose();
                    onEditMemo(memo);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Edit size={14} />
                  Edit Memo
                </button>
              )}

              {isAdmin && memo.status === 'unattended' && onAttendMemo && (
                <button
                  onClick={() => {
                    onClose();
                    onAttendMemo(memo);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-md transition-colors cursor-pointer"
                >
                  <CheckCircle2 size={14} />
                  Record Attendance
                </button>
              )}

              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox Zoom Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-150"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-slate-900 rounded-3xl overflow-hidden border border-slate-800 shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-800 flex items-center justify-between text-white">
              <div>
                <h4 className="text-sm font-bold">{lightboxPhoto.label}</h4>
                <p className="text-xs text-slate-400 font-mono">{lightboxPhoto.timestamp}</p>
              </div>
              <button
                onClick={() => setLightboxPhoto(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-4 flex items-center justify-center overflow-auto max-h-[75vh]">
              <img
                src={lightboxPhoto.photo_url}
                alt={lightboxPhoto.label}
                className="max-h-[70vh] w-auto object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
