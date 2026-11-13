import React, { useState, useMemo } from 'react';
import {
  FileText,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Eye,
  Camera,
  AlertCircle,
  Calendar,
  Layers,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { ServiceMemo, ProofPhoto } from '../../types/serviceMemo';
import { ServiceMemoDetailsModal } from '../../components/serviceMemos/ServiceMemoDetailsModal';
import { AttendServiceMemoModal } from '../../components/serviceMemos/AttendServiceMemoModal';

interface PersonnelServiceMemoViewProps {
  currentUser: {
    name: string;
    username: string;
    personnel_type?: string;
    is_admin?: boolean;
  };
  memos: ServiceMemo[];
  onAttendMemo: (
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
  ) => Promise<void> | void;
}

export const PersonnelServiceMemoView: React.FC<PersonnelServiceMemoViewProps> = ({
  currentUser,
  memos,
  onAttendMemo,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unattended' | 'attended'>('all');
  const [selectedMemoForDetails, setSelectedMemoForDetails] = useState<ServiceMemo | null>(null);
  const [selectedMemoForAttend, setSelectedMemoForAttend] = useState<ServiceMemo | null>(null);

  // Filter ONLY memos assigned to the current user
  const myMemos = useMemo(() => {
    const currentName = (currentUser.name || '').toLowerCase();
    const currentUsername = (currentUser.username || '').toLowerCase();

    return memos.filter((memo) =>
      memo.assigned_personnel.some((p) => {
        const pLower = p.toLowerCase();
        return (
          (currentName && pLower.includes(currentName)) ||
          (currentUsername && pLower.includes(currentUsername)) ||
          currentName.includes(pLower)
        );
      })
    );
  }, [memos, currentUser]);

  // Apply search and status filter
  const filteredMemos = useMemo(() => {
    return myMemos.filter((memo) => {
      const matchesSearch =
        memo.memo_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
        memo.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        memo.barangays.some((b) => b.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (memo.nature_of_request &&
          memo.nature_of_request.some((n) => n.toLowerCase().includes(searchQuery.toLowerCase())));

      if (!matchesSearch) return false;

      if (statusFilter === 'unattended') {
        return memo.status === 'unattended';
      }
      if (statusFilter === 'attended') {
        return memo.status === 'attended' || memo.status === 'paid';
      }
      return true;
    });
  }, [myMemos, searchQuery, statusFilter]);

  // Statistics
  const totalAssigned = myMemos.length;
  const pendingCount = myMemos.filter((m) => m.status === 'unattended').length;
  const completedCount = myMemos.filter((m) => m.status === 'attended' || m.status === 'paid').length;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xs transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-400 text-xs font-medium border border-teal-200 dark:border-teal-500/20">
              Field Operations Portal
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome, {currentUser.name}
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm max-w-xl">
              Designation: <span className="font-medium text-slate-800 dark:text-slate-200">{currentUser.personnel_type || 'Field Technician'}</span>.
              Here are your assigned service memos and inspection schedules. Record inspection findings to sync automatically with system records.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700/60">
            <div className="text-center px-3">
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                Assigned
              </span>
              <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                {totalAssigned}
              </span>
            </div>
            <div className="text-center px-3 border-x border-slate-200 dark:border-slate-700">
              <span className="block text-xs font-medium text-amber-700 dark:text-amber-400">
                Pending
              </span>
              <span className="text-2xl font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-300">
                {pendingCount}
              </span>
            </div>
            <div className="text-center px-3">
              <span className="block text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Completed
              </span>
              <span className="text-2xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-300">
                {completedCount}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search my memos by Ref #, title, barangay..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Filter size={13} /> Status:
          </span>
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-medium">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All ({totalAssigned})
            </button>
            <button
              onClick={() => setStatusFilter('unattended')}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                statusFilter === 'unattended'
                  ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Pending ({pendingCount})
            </button>
            <button
              onClick={() => setStatusFilter('attended')}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                statusFilter === 'attended'
                  ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Completed ({completedCount})
            </button>
          </div>
        </div>
      </div>

      {/* Assigned Service Memos Table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText size={16} className="text-teal-600 dark:text-teal-400" />
              My Assigned Service Memos
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Click any row to open comprehensive incident details and proof gallery.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-400">
            Showing {filteredMemos.length} of {totalAssigned}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/40 text-xs font-medium text-slate-500 dark:text-slate-400 sticky top-0">
                <th className="py-2.5 px-3">Ref # & Type</th>
                <th className="py-2.5 px-3">Title & Barangay</th>
                <th className="py-2.5 px-3">Nature of Request</th>
                <th className="py-2.5 px-3">Priority</th>
                <th className="py-2.5 px-3 text-center">Units</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              {filteredMemos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    <AlertCircle size={28} className="mx-auto mb-2 opacity-50 text-slate-400" />
                    <p className="font-semibold">No service memos match your search filter.</p>
                    <p className="text-[11px] mt-1 text-slate-400">
                      You will see memos here once an administrator assigns a task to you.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredMemos.map((memo) => {
                  const isAttended = memo.status === 'attended' || memo.status === 'paid';
                  return (
                    <tr
                      key={memo.id}
                      onClick={() => setSelectedMemoForDetails(memo)}
                      className="group hover:bg-teal-500/5 dark:hover:bg-teal-500/10 cursor-pointer transition-colors"
                    >
                      {/* Ref # & Type */}
                      <td className="py-2.5 px-3 font-mono">
                        <div className="font-semibold text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                          {memo.memo_number}
                        </div>
                        <span
                          className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            memo.memo_type === 'menba'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25'
                              : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25'
                          }`}
                        >
                          {memo.memo_type === 'menba' ? 'MENBA Contractor' : 'Staff'}
                        </span>
                      </td>

                      {/* Title & Barangay */}
                      <td className="py-2.5 px-3 max-w-xs">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 line-clamp-1">
                          {memo.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                          <MapPin size={11} className="text-teal-500 shrink-0" />
                          <span className="truncate">{memo.barangays.join(', ')}</span>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span className="text-slate-400 shrink-0">{memo.project_batch}</span>
                        </div>
                      </td>

                      {/* Nature */}
                      <td className="py-2.5 px-3 max-w-[200px]">
                        <div className="flex flex-wrap gap-1">
                          {memo.nature_of_request && memo.nature_of_request.length > 0 ? (
                            memo.nature_of_request.slice(0, 2).map((nature, idx) => (
                              <span
                                key={idx}
                                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-medium truncate"
                              >
                                {nature}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          )}
                          {memo.nature_of_request && memo.nature_of_request.length > 2 && (
                            <span className="text-[10px] text-slate-400 self-center">
                              +{memo.nature_of_request.length - 2}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Priority */}
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-medium capitalize ${
                            memo.priority === 'critical'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                              : memo.priority === 'high'
                              ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30'
                              : memo.priority === 'medium'
                              ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30'
                              : 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/30'
                          }`}
                        >
                          {memo.priority}
                        </span>
                      </td>

                      {/* Units */}
                      <td className="py-2.5 px-3 text-center font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                        {memo.units_for_inspection}
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium ${
                            isAttended
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {isAttended ? (
                            <>
                              <CheckCircle2 size={11} />
                              Attended
                            </>
                          ) : (
                            <>
                              <Clock size={11} />
                              Unattended
                            </>
                          )}
                        </span>
                        {memo.proof_photos && memo.proof_photos.length > 0 && (
                          <span
                            className="inline-flex items-center gap-0.5 ml-1.5 text-[10px] font-bold text-teal-600 dark:text-teal-400"
                            title={`${memo.proof_photos.length} proof photos attached`}
                          >
                            <Camera size={11} />
                            {memo.proof_photos.length}
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td
                        className="py-2.5 px-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedMemoForDetails(memo)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="View Memo Details"
                          >
                            <Eye size={15} />
                          </button>

                          {!isAttended ? (
                            <button
                              onClick={() => setSelectedMemoForAttend(memo)}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs hover:shadow-md transition-all cursor-pointer"
                            >
                              <CheckCircle2 size={13} />
                              Attend Memo
                            </button>
                          ) : (
                            <button
                              onClick={() => setSelectedMemoForDetails(memo)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                            >
                              View Findings
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Details Modal */}
      <ServiceMemoDetailsModal
        isOpen={Boolean(selectedMemoForDetails)}
        onClose={() => setSelectedMemoForDetails(null)}
        memo={selectedMemoForDetails}
        isAdmin={false}
        onAttendMemo={(memo) => {
          setSelectedMemoForDetails(null);
          setSelectedMemoForAttend(memo);
        }}
      />

      {/* Attend Modal */}
      <AttendServiceMemoModal
        isOpen={Boolean(selectedMemoForAttend)}
        onClose={() => setSelectedMemoForAttend(null)}
        memo={selectedMemoForAttend}
        onConfirmAttend={async (memoId, data) => {
          await onAttendMemo(memoId, data);
          setSelectedMemoForAttend(null);
        }}
      />
    </div>
  );
};
