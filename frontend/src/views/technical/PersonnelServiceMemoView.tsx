import React, { useState, useMemo } from 'react';
import {
  FileCheck2,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Eye,
  Plus,
  Camera,
  AlertCircle,
  MapPin,
  PlayCircle,
  Lock,
} from 'lucide-react';
import { IconBox } from '../../components/common/IconBox';
import {
  TableThead,
  TABLE_BODY_CLASS,
  getClickableRowProps,
  getTableCellClass,
  getTableRowClass,
} from '../../components/common/TableContainer';
import { ServiceMemo, getAllMemoProofPhotos } from '../../types/serviceMemo';
import { ServiceMemoDetailsModal } from '../../components/serviceMemos/ServiceMemoDetailsModal';
import {
  AttendServiceMemoModal,
  AttendSubmissionData,
} from '../../components/serviceMemos/AttendServiceMemoModal';

interface PersonnelServiceMemoViewProps {
  currentUser: {
    name: string;
    username: string;
    personnel_type?: string;
    is_admin?: boolean;
  };
  memos: ServiceMemo[];
  onAttendMemo: (memoId: string, data: AttendSubmissionData) => Promise<void> | void;
}

type PriorityFilterValue = 'all' | 'high' | 'medium' | 'low';

export const PersonnelServiceMemoView: React.FC<PersonnelServiceMemoViewProps> = ({
  currentUser,
  memos,
  onAttendMemo,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'attended'>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilterValue>('all');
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

  // Apply search, priority, and status filter
  const filteredMemos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return myMemos
      .filter((memo) => {
        if (q) {
          const matchesSearch =
            memo.memo_number.toLowerCase().includes(q) ||
            memo.title.toLowerCase().includes(q) ||
            memo.project_batch.toLowerCase().includes(q) ||
            memo.barangays.some((b) => b.toLowerCase().includes(q)) ||
            (memo.nature_of_request &&
              memo.nature_of_request.some((n) => n.toLowerCase().includes(q)));
          if (!matchesSearch) return false;
        }

        if (priorityFilter !== 'all' && memo.priority !== priorityFilter) {
          return false;
        }

        const isAttended = memo.status === 'attended' || memo.status === 'paid';
        if (statusFilter === 'pending') return !isAttended;
        if (statusFilter === 'attended') return isAttended;
        return true;
      })
      .sort((a, b) => b.date_created.localeCompare(a.date_created));
  }, [myMemos, searchQuery, priorityFilter, statusFilter]);

  const totalAssigned = myMemos.length;
  const pendingCount = myMemos.filter(
    (m) => m.status !== 'attended' && m.status !== 'paid'
  ).length;
  const attendedCount = myMemos.filter(
    (m) => m.status === 'attended' || m.status === 'paid'
  ).length;

  const getLoggedCount = (memo: ServiceMemo) => {
    if (memo.unit_findings && memo.unit_findings.length > 0) {
      return memo.unit_findings.length;
    }
    return (
      (memo.findings_operational || 0) +
      (memo.findings_tampered || 0) +
      (memo.findings_battery_replacement || 0) +
      (memo.findings_unit_replacement || 0) +
      (memo.findings_fire_damaged || 0) +
      (memo.findings_other || 0)
    );
  };

  const renderPriorityBadge = (priority: ServiceMemo['priority']) => (
    <span
      className={`px-2 py-0.5 rounded text-[10px] font-medium capitalize ${
        priority === 'critical'
          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
          : priority === 'high'
          ? 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30'
          : priority === 'medium'
          ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30'
          : 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/30'
      }`}
    >
      {priority}
    </span>
  );

  const renderStatusPill = (memo: ServiceMemo) => {
    const isAttended = memo.status === 'attended' || memo.status === 'paid';
    const isInProgress = memo.status === 'in_progress';
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
          isAttended
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
            : isInProgress
            ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30'
            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
        }`}
      >
        {isAttended ? (
          <>
            <CheckCircle2 className="w-3 h-3" strokeWidth={2} /> Attended
          </>
        ) : isInProgress ? (
          <>
            <PlayCircle className="w-3 h-3" strokeWidth={2} /> In Progress
          </>
        ) : (
          <>
            <Clock className="w-3 h-3" strokeWidth={2} /> Pending
          </>
        )}
      </span>
    );
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Welcome Banner */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-xs transition-colors">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-400 text-xs font-medium border border-teal-200 dark:border-teal-500/20">
              Field Operations Portal
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Welcome, {currentUser.name}
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm max-w-xl">
              Designation:{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {currentUser.personnel_type || 'Field Technician'}
              </span>
              . Log required unit details (Owner, Item, Serial #, Location, Photo, Remarks) for
              every assigned unit to complete each Service Memo.
            </p>
          </div>

          {/* Quick Metrics (Aligned with Status Filter & Table Pills) */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200 dark:border-slate-700/60 shrink-0">
            <div className="text-center px-2 sm:px-3">
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Assigned
              </span>
              <span className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                {totalAssigned}
              </span>
            </div>
            <div className="text-center px-2 sm:px-3 border-x border-slate-200 dark:border-slate-700">
              <span className="block text-[11px] font-medium text-amber-700 dark:text-amber-400">
                Pending
              </span>
              <span className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-300">
                {pendingCount}
              </span>
            </div>
            <div className="text-center px-2 sm:px-3">
              <span className="block text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Attended
              </span>
              <span className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-300">
                {attendedCount}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              strokeWidth={2}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search my memos by Ref #, title, barangay..."
              className="w-full min-h-[42px] pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="my-memos-priority-filter" className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
              Priority:
            </label>
            <select
              id="my-memos-priority-filter"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as PriorityFilterValue)}
              className="w-full sm:w-auto min-h-[42px] px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
            >
              <option value="all">All</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" strokeWidth={2} /> Status:
          </span>
          <div className="flex flex-wrap bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-medium flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`min-h-[36px] px-3 py-1 rounded-md transition-colors cursor-pointer flex-1 sm:flex-initial ${
                statusFilter === 'all'
                  ? 'bg-white dark:bg-slate-700 text-teal-600 dark:text-teal-400 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All ({totalAssigned})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              className={`min-h-[36px] px-3 py-1 rounded-md transition-colors cursor-pointer flex-1 sm:flex-initial ${
                statusFilter === 'pending'
                  ? 'bg-white dark:bg-slate-700 text-amber-600 dark:text-amber-400 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Pending ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('attended')}
              className={`min-h-[36px] px-3 py-1 rounded-md transition-colors cursor-pointer flex-1 sm:flex-initial ${
                statusFilter === 'attended'
                  ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Attended ({attendedCount})
            </button>
          </div>
        </div>
      </div>

      {/* Assigned Service Memos Container */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <IconBox variant="teal">
              <FileCheck2 className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                My Assigned Service Memos
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tap a memo to view details, or log unit inspection findings.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-medium text-slate-400 shrink-0 tabular-nums">
            {filteredMemos.length} / {totalAssigned}
          </span>
        </div>

        {/* Mobile Field Card Layout (< md / 768px) */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {filteredMemos.length === 0 ? (
            <div className="p-8 text-center text-slate-400 dark:text-slate-500">
              <AlertCircle className="w-5 h-5 mx-auto mb-2 opacity-60" strokeWidth={1.85} />
              <p className="text-xs font-semibold">No service memos match your filter.</p>
            </div>
          ) : (
            filteredMemos.map((memo) => {
              const isAttended = memo.status === 'attended' || memo.status === 'paid';
              const isDisbursed = memo.status === 'paid' || Boolean(memo.is_paid);
              const logged = getLoggedCount(memo);
              const photoCount = getAllMemoProofPhotos(memo).length;
              const targetUnits = Math.max(1, memo.units_for_inspection);
              const progressPct = Math.min(100, Math.round((logged / targetUnits) * 100));

              return (
                <div
                  key={memo.id}
                  onClick={() => setSelectedMemoForDetails(memo)}
                  className="p-4 space-y-3 active:bg-slate-50 dark:active:bg-slate-800/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400">
                          {memo.memo_number}
                        </span>
                        {renderPriorityBadge(memo.priority)}
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {memo.date_created}
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white mt-1.5 leading-snug">
                        {memo.title}
                      </h4>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {renderStatusPill(memo)}
                      {isAttended && isDisbursed && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          <Lock className="w-2.5 h-2.5" strokeWidth={2} />
                          Locked (Disbursed)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Barangay & Batch */}
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                    <span className="truncate">
                      {memo.barangays.join(', ')} • {memo.project_batch}
                    </span>
                  </div>

                  {/* Units Logged Progress */}
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        Units Logged Progress
                      </span>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {logged} / {memo.units_for_inspection}
                        </span>
                        {photoCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400">
                            <Camera className="w-3.5 h-3.5" strokeWidth={2} /> {photoCount}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          logged >= memo.units_for_inspection
                            ? 'bg-emerald-500'
                            : logged > 0
                            ? 'bg-teal-500'
                            : 'bg-slate-300 dark:bg-slate-600'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Full-width Touch Action Button */}
                  <div onClick={(e) => e.stopPropagation()}>
                    {!isAttended ? (
                      <button
                        type="button"
                        onClick={() => setSelectedMemoForAttend(memo)}
                        className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" strokeWidth={2} />
                        Log Findings
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedMemoForDetails(memo)}
                        className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4 text-teal-600 dark:text-teal-400" strokeWidth={1.85} />
                        View Findings
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left">
            <TableThead>
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">Ref # &amp; Type</th>
                <th className="py-2.5 px-3">Title &amp; Barangay</th>
                <th className="py-2.5 px-3">Nature of Request</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Date Issued</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Priority</th>
                <th className="py-2.5 px-3 text-center whitespace-nowrap">Units Logged</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">Action</th>
              </tr>
            </TableThead>
            <tbody className={`text-xs ${TABLE_BODY_CLASS}`}>
              {filteredMemos.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    <AlertCircle className="w-5 h-5 mx-auto mb-2 opacity-60 text-slate-400" strokeWidth={1.85} />
                    <p className="font-semibold">No service memos match your search filter.</p>
                    <p className="text-[11px] mt-1 text-slate-400">
                      You will see memos here once an administrator assigns a task to you.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredMemos.map((memo) => {
                  const isAttended = memo.status === 'attended' || memo.status === 'paid';
                  const isDisbursed = memo.status === 'paid' || Boolean(memo.is_paid);
                  const logged = getLoggedCount(memo);
                  const photoCount = getAllMemoProofPhotos(memo).length;
                  const isSelected = selectedMemoForDetails?.id === memo.id;
                  const cellClass = getTableCellClass({ selected: isSelected });

                  return (
                    <tr
                      key={memo.id}
                      onClick={() => setSelectedMemoForDetails(memo)}
                      {...getClickableRowProps(() => setSelectedMemoForDetails(memo))}
                      className={getTableRowClass(true, isSelected)}
                    >
                      <td className={`py-2.5 px-3 font-mono whitespace-nowrap ${cellClass}`}>
                        <div className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                          <span>{memo.memo_number}</span>
                          {memo.status === 'unattended' && (
                            <span
                              className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                              title="Pending"
                              aria-label="Pending"
                            />
                          )}
                        </div>
                        <div className="mt-0.5">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              memo.memo_type === 'menba'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25'
                                : 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/25'
                            }`}
                          >
                            {memo.memo_type === 'menba' ? 'MENBA Contractor' : 'Staff'}
                          </span>
                        </div>
                      </td>

                      <td className={`py-2.5 px-3 max-w-xs ${cellClass}`}>
                        <div className="font-semibold text-slate-800 dark:text-slate-200 line-clamp-1">
                          {memo.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" strokeWidth={2} />
                          <span className="truncate">{memo.barangays.join(', ')}</span>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span className="text-slate-400 shrink-0">{memo.project_batch}</span>
                        </div>
                      </td>

                      <td className={`py-2.5 px-3 max-w-[200px] ${cellClass}`}>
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

                      <td className={`py-2.5 px-3 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap ${cellClass}`}>
                        {memo.date_created}
                      </td>

                      <td className={`py-2.5 px-3 whitespace-nowrap ${cellClass}`}>
                        {renderPriorityBadge(memo.priority)}
                      </td>

                      <td className={`py-2.5 px-3 text-center font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap ${cellClass}`}>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            logged >= memo.units_for_inspection
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : logged > 0
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          {logged} / {memo.units_for_inspection}
                        </span>
                      </td>

                      <td className={`py-2.5 px-3 whitespace-nowrap ${cellClass}`}>
                        <div className="flex items-center gap-1.5">
                          {renderStatusPill(memo)}
                          {photoCount > 0 && (
                            <span
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-600 dark:text-teal-400"
                              title={`${photoCount} proof photos attached`}
                            >
                              <Camera className="w-3.5 h-3.5" strokeWidth={2} />
                              {photoCount}
                            </span>
                          )}
                        </div>
                        {isAttended && isDisbursed && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            <Lock className="w-3 h-3" strokeWidth={2} />
                            Locked (Disbursed)
                          </div>
                        )}
                      </td>

                      <td
                        className={`py-2.5 px-3 text-right whitespace-nowrap ${cellClass}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!isAttended ? (
                          <button
                            type="button"
                            onClick={() => setSelectedMemoForAttend(memo)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                            Log Findings
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedMemoForDetails(memo)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" strokeWidth={1.85} />
                            View Findings
                          </button>
                        )}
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
        isAdmin={false}
        recordedByName={currentUser.name}
        onConfirmAttend={async (memoId, data) => {
          await onAttendMemo(memoId, data);
          setSelectedMemoForAttend(null);
        }}
      />
    </div>
  );
};
