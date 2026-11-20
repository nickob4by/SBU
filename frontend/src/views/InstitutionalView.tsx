import React from 'react';
import { Users, Network, HardHat } from 'lucide-react';
import { BlankState } from '../components/BlankState';
import { IconBox } from '../components/common/IconBox';
import {
  TableContainer,
  TableThead,
  TABLE_BODY_CLASS,
} from '../components/common/TableContainer';
import { InstitutionalPdfView } from '../components/institutional/InstitutionalPdfView';
import { SubTab } from '../components/Sidebar';
import { PersonnelAccount } from '../types/auth';
import { SUBTAB_TO_PDF_CATEGORY } from '../types/institutionalPdf';

interface InstitutionalViewProps {
  currentSubTab: SubTab;
  currentUser?: PersonnelAccount | null;
}

export const InstitutionalView: React.FC<InstitutionalViewProps> = ({
  currentSubTab,
  currentUser,
}) => {
  const pdfCategory = SUBTAB_TO_PDF_CATEGORY[currentSubTab];

  return (
    <BlankState
      title="Institutional Governance & Records"
      subtitle="Foundational interface for SBU committee leadership, organizational hierarchy, official minutes, policies, board resolutions, and NEA compliance approvals."
      blueprintRef="Institutional Module (Section D)"
    >
      {/* SUB-TAB 1: COMMITTEE & COORDINATORS */}
      {currentSubTab === 'inst-committee' && (
        <div className="space-y-6">
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
              <IconBox variant="teal">
                <Users className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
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
            <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
              <IconBox variant="amber">
                <HardHat className="w-[18px] h-[18px]" strokeWidth={1.85} />
              </IconBox>
              List of SBU Coordinators
            </h3>
            <TableContainer maxHeight="max-h-[520px]">
              <table className="w-full text-left text-xs">
                <TableThead>
                  <tr>
                    <th className="py-2.5 px-3">Coordinator Name</th>
                    <th className="py-2.5 px-3">Assigned Area / District</th>
                    <th className="py-2.5 px-3">Batches Covered</th>
                    <th className="py-2.5 px-3">MCOs Supervised</th>
                    <th className="py-2.5 px-3">Contact</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </TableThead>
                <tbody className={TABLE_BODY_CLASS}>
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 dark:text-slate-500">
                      <span>SBU coordinator directory rows will be configured here</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </TableContainer>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: ORGANIZATIONAL CHART */}
      {currentSubTab === 'inst-org' && (
        <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
          <div className="text-center space-y-1">
            <h3 className="font-display text-base font-semibold tracking-[-0.01em] text-slate-900 dark:text-white">
              SBU Organizational Hierarchy Chart
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Interactive structural hierarchy from DASURECO Board & General Management down to field personnel.
            </p>
          </div>

          <div className="h-64 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center gap-2 text-slate-400 dark:text-slate-500 bg-slate-50/50 dark:bg-slate-950/20">
            <Network className="w-5 h-5 text-teal-600/70 dark:text-teal-400/70" strokeWidth={1.85} />
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Hierarchical Tree Visual Canvas</span>
            <span className="text-[11px] text-slate-400">Ready for node structure configuration</span>
          </div>
        </div>
      )}

      {/* SUB-TABS 3 to 7: DEDICATED PDF ARCHIVE & VIEWER MODULES */}
      {pdfCategory && (
        <InstitutionalPdfView
          key={pdfCategory}
          category={pdfCategory}
          currentUser={currentUser}
        />
      )}
    </BlankState>
  );
};
