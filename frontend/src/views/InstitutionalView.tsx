import React from 'react';
import {
  Landmark,
  Users,
  Network,
  FileCheck,
} from 'lucide-react';
import { BlankState } from '../components/BlankState';
import { SubTab } from '../components/Sidebar';

interface InstitutionalViewProps {
  currentSubTab: SubTab;
  onSubTabChange: (sub: SubTab) => void;
}

export const InstitutionalView: React.FC<InstitutionalViewProps> = ({
  currentSubTab,
}) => {
  return (
    <BlankState
      title="Institutional Governance & Records"
      subtitle="Foundational interface for SBU committee leadership, organizational hierarchy, official minutes, policies, board resolutions, and NEA compliance approvals."
      blueprintRef="Institutional Module (Section D)"
      icon={<Landmark size={24} />}
    >
      {/* SUB-TAB 1: COMMITTEE & COORDINATORS */}
      {currentSubTab === 'inst-committee' && (
        <div className="space-y-6">
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Users size={16} className="text-teal-600 dark:text-teal-400" />
              SBU Steering Committee Members
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="p-5 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-slate-400 space-y-1 bg-slate-50/50 dark:bg-slate-950/20"
                >
                  <div className="w-10 h-10 rounded-full bg-slate-200/70 dark:bg-slate-800 mx-auto mb-2 flex items-center justify-center text-xs font-semibold text-slate-600 dark:text-slate-300">
                    #{i}
                  </div>
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Committee Member Profile Slot {i}
                  </span>
                  <p className="text-[11px] text-slate-400">Department & Contact</p>
                </div>
              ))}
            </div>
          </div>

          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Users size={16} className="text-amber-500" />
              List of SBU Coordinators
            </h3>
            <div className="max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
                  <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                    <th className="py-2.5 px-3">Coordinator Name</th>
                    <th className="py-2.5 px-3">Assigned Area / District</th>
                    <th className="py-2.5 px-3">Batches Covered</th>
                    <th className="py-2.5 px-3">MCOs Supervised</th>
                    <th className="py-2.5 px-3">Contact</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 dark:text-slate-500">
                      <span>SBU coordinator directory rows will be configured here</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: ORGANIZATIONAL CHART */}
      {currentSubTab === 'inst-org' && (
        <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
          <div className="text-center space-y-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              SBU Organizational Hierarchy Chart
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Interactive structural hierarchy from DASURECO Board & General Management down to field personnel.
            </p>
          </div>

          <div className="h-64 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-2 text-slate-400 dark:text-slate-500 bg-slate-50/50 dark:bg-slate-950/20">
            <Network size={28} className="text-teal-600/70 dark:text-teal-400/70" />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Hierarchical Tree Visual Canvas</span>
            <span className="text-[11px] text-slate-400">Ready for node structure configuration</span>
          </div>
        </div>
      )}

      {/* SUB-TABS 3 to 7: DOCUMENT REPOSITORY SHELL */}
      {currentSubTab !== 'inst-committee' && currentSubTab !== 'inst-org' && (
        <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <FileCheck size={16} className="text-teal-600 dark:text-teal-400" />
                {currentSubTab === 'inst-highlights'
                  ? 'Highlights & Milestones Archive'
                  : currentSubTab === 'inst-minutes'
                  ? 'Minutes of the Meeting (MOM Archive)'
                  : currentSubTab === 'inst-policies'
                  ? 'Policies and Manuals Repository'
                  : currentSubTab === 'inst-resolutions'
                  ? 'DASURECO Board Resolutions Archive'
                  : 'NEA Regulatory Approvals & Subsidies'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Official institutional compliance documents, resolutions, and regulatory records.
              </p>
            </div>
          </div>

          <div className="max-h-[520px] overflow-y-auto overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 scrollbar-thin">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs z-10 shadow-xs border-b border-slate-200 dark:border-slate-800">
                <tr className="text-slate-500 dark:text-slate-400 font-medium text-xs">
                  <th className="py-2.5 px-3">Reference No.</th>
                  <th className="py-2.5 px-3">Document Title / Subject</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    <span>Institutional records will be configured here</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </BlankState>
  );
};
