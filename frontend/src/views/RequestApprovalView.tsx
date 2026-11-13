import React, { useState } from 'react';
import {
  ClipboardCheck,
  Plane,
  Smartphone,
  Plus,
  Clock,
  CheckCircle2,
  DollarSign,
  Filter,
  Search,
} from 'lucide-react';
import { BlankState } from '../components/BlankState';
import { SubTab } from '../components/Sidebar';

interface RequestApprovalViewProps {
  currentSubTab: SubTab;
  onSubTabChange: (sub: SubTab) => void;
}

export const RequestApprovalView: React.FC<RequestApprovalViewProps> = ({
  currentSubTab,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'disbursed'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Sample seed data for Travel Allowances
  const travelRequests = [
    {
      id: 'TA-2026-001',
      personnel: 'Engr. J. Dela Cruz',
      destination: 'Brgy. Kapatagan, Digos City',
      period: 'Nov 14 - 15, 2026',
      purpose: 'SHS Solar Battery & Inverter Troubleshooting',
      amount: '₱ 2,850.00',
      status: 'pending',
    },
    {
      id: 'TA-2026-002',
      personnel: 'R. Alcantara (Lineman)',
      destination: 'Brgy. Asbang, Matanao',
      period: 'Nov 12 - 13, 2026',
      purpose: 'Barangay Microgrid Visit & Meter Inspection',
      amount: '₱ 1,950.00',
      status: 'approved',
    },
    {
      id: 'TA-2026-003',
      personnel: 'M. Santos (Solar Tech)',
      destination: 'Brgy. Tacub, Kiblawan',
      period: 'Nov 08 - 09, 2026',
      purpose: 'Batch 2 Site Survey & Ground Mounting Audit',
      amount: '₱ 3,200.00',
      status: 'disbursed',
    },
  ];

  // Sample seed data for Load Refunds
  const loadRefunds = [
    {
      id: 'LR-2026-014',
      personnel: 'M. Santos (Solar Tech)',
      station: 'Kiblawan District',
      mobileNo: '0917-555-8921',
      period: 'Oct 01 - 31, 2026',
      receiptNo: 'OR# 8849201',
      amount: '₱ 800.00',
      status: 'pending',
    },
    {
      id: 'LR-2026-015',
      personnel: 'R. Alcantara (Lineman)',
      station: 'Matanao District',
      mobileNo: '0918-442-1920',
      period: 'Oct 01 - 31, 2026',
      receiptNo: 'OR# 9928104',
      amount: '₱ 600.00',
      status: 'approved',
    },
    {
      id: 'LR-2026-016',
      personnel: 'Engr. J. Dela Cruz',
      station: 'Digos Central SBU',
      mobileNo: '0920-911-3847',
      period: 'Oct 01 - 31, 2026',
      receiptNo: 'OR# 7748192',
      amount: '₱ 1,200.00',
      status: 'disbursed',
    },
  ];

  return (
    <BlankState
      title="Request & Approval Operations"
      subtitle="Cooperative authorization hub for field technician travel per-diem, vehicle allowances, and telecommunications load reimbursements."
      blueprintRef="Request & Approval Workflows"
      icon={<ClipboardCheck size={24} />}
    >
      {/* ========================================================
          TOP 3 KPI COUNTERS
         ======================================================== */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Counter 1: Pending Endorsements */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Pending Endorsement
            </span>
            <div className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 border border-amber-200/50 dark:border-amber-800/50">
              <Clock size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            2 <span className="text-xs font-normal text-slate-400 font-sans">Claims</span>
          </div>
          <p className="text-[11px] text-slate-400">Awaiting Division Head / GM approval</p>
        </div>

        {/* Counter 2: Approved for Cashier Disbursement */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Approved for Release
            </span>
            <div className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 border border-teal-200/50 dark:border-teal-800/50">
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            ₱ 2,550.00
          </div>
          <p className="text-[11px] text-slate-400">Queued for treasury / cashier release</p>
        </div>

        {/* Counter 3: Disbursed / Liquidated */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Disbursed This Month
            </span>
            <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/50">
              <DollarSign size={16} />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
            ₱ 4,400.00
          </div>
          <p className="text-[11px] text-slate-400">Settled and liquidated per-diem and refunds</p>
        </div>
      </div>

      {/* ========================================================
          TAB 1: TRAVEL ALLOWANCES LEDGER
         ======================================================== */}
      {currentSubTab === 'req-travel-allowance' && (
        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Plane size={16} className="text-teal-600 dark:text-teal-400" />
                Travel Allowance Requests & Itinerary Authorization
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Official travel orders, fuel allowances, and meal per-diem claims for field technicians and monitoring teams.
              </p>
            </div>

            <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition-colors shadow-xs">
              <Plus size={14} /> File Travel Request
            </button>
          </div>

          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="relative flex-1 max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search by personnel, destination..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter size={13} className="text-slate-400" />
              <span className="text-xs text-slate-500 dark:text-slate-400">Status:</span>
              <div className="flex items-center gap-1">
                {(['all', 'pending', 'approved', 'disbursed'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                      statusFilter === s
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
                <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                  <th className="py-2.5 px-3">Request ID</th>
                  <th className="py-2.5 px-3">Personnel</th>
                  <th className="py-2.5 px-3">Destination</th>
                  <th className="py-2.5 px-3">Travel Period</th>
                  <th className="py-2.5 px-3">Purpose</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {travelRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-medium text-teal-700 dark:text-teal-400">{req.id}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{req.personnel}</td>
                    <td className="py-2.5 px-3">{req.destination}</td>
                    <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">{req.period}</td>
                    <td className="py-2.5 px-3 max-w-xs truncate" title={req.purpose}>{req.purpose}</td>
                    <td className="py-2.5 px-3 font-mono font-medium tabular-nums">{req.amount}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium capitalize border ${
                          req.status === 'pending'
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-800/60'
                            : req.status === 'approved'
                            ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 border-teal-200/60 dark:border-teal-800/60'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/60'
                        }`}
                      >
                        {req.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button className="text-teal-700 dark:text-teal-400 hover:underline font-medium text-xs">
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================
          TAB 2: LOAD REFUNDS LEDGER
         ======================================================== */}
      {currentSubTab === 'req-load-refunds' && (
        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Smartphone size={16} className="text-teal-600 dark:text-teal-400" />
                Communication Load Expense Refunds
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Official reimbursements for mobile prepaid/postpaid data and airtime utilized for solar telemetry and member coordination.
              </p>
            </div>

            <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition-colors shadow-xs">
              <Plus size={14} /> File Load Refund
            </button>
          </div>

          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="relative flex-1 max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search by personnel, station, or OR#..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter size={13} className="text-slate-400" />
              <span className="text-xs text-slate-500 dark:text-slate-400">Status:</span>
              <div className="flex items-center gap-1">
                {(['all', 'pending', 'approved', 'disbursed'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors ${
                      statusFilter === s
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
                <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                  <th className="py-2.5 px-3">Claim ID</th>
                  <th className="py-2.5 px-3">Personnel</th>
                  <th className="py-2.5 px-3">Station / District</th>
                  <th className="py-2.5 px-3">Mobile No.</th>
                  <th className="py-2.5 px-3">Coverage Period</th>
                  <th className="py-2.5 px-3">OR / Ref No.</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                {loadRefunds.map((rf) => (
                  <tr key={rf.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-2.5 px-3 font-mono font-medium text-teal-700 dark:text-teal-400">{rf.id}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">{rf.personnel}</td>
                    <td className="py-2.5 px-3">{rf.station}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400">{rf.mobileNo}</td>
                    <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">{rf.period}</td>
                    <td className="py-2.5 px-3 font-mono text-xs">{rf.receiptNo}</td>
                    <td className="py-2.5 px-3 font-mono font-medium tabular-nums">{rf.amount}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium capitalize border ${
                          rf.status === 'pending'
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200/60 dark:border-amber-800/60'
                            : rf.status === 'approved'
                            ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 border-teal-200/60 dark:border-teal-800/60'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/60'
                        }`}
                      >
                        {rf.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button className="text-teal-700 dark:text-teal-400 hover:underline font-medium text-xs">
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </BlankState>
  );
};
