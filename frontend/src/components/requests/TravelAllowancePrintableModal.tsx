import React, { useId } from 'react';
import { Printer, X, CheckCircle2 } from 'lucide-react';
import {
  TravelAllowanceRequest,
  formatPeso,
  roundCurrency,
} from '../../types/travelAllowance';
import {
  formatReadableDate,
  formatTimeRange12h,
  sortItineraryChronologically,
} from '../../types/fieldTravel';
import { NativeModalDialog } from '../common/NativeModalDialog';

interface TravelAllowancePrintableModalProps {
  request: TravelAllowanceRequest | null;
  onClose: () => void;
}

export const TravelAllowancePrintableModal: React.FC<
  TravelAllowancePrintableModalProps
> = ({ request, onClose }) => {
  const headingId = useId();

  if (!request || request.status !== 'Approved') return null;

  const itineraryItems = sortItineraryChronologically(
    request.schedule_snapshot?.itinerary_items || []
  );

  const handlePrint = () => {
    window.print();
  };

  return (
    <NativeModalDialog
      isOpen={Boolean(request)}
      onRequestClose={onClose}
      labelledBy={headingId}
      maxWidthClass="w-full sm:max-w-4xl print:max-w-none print:w-full print:shadow-none print:border-none"
    >
      {/* Screen-only Toolbar */}
      <div className="sbu-no-print px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60 shrink-0">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <div>
            <h3
              id={headingId}
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white"
            >
              Printable Travel Allowance Order ({request.id})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Approved document ready for printing or Save as PDF
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print / Save as PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close print preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Printable Sheet Content */}
      <div className="flex-1 overflow-y-auto bg-slate-100 dark:bg-slate-950 p-4 sm:p-6 print:p-0 print:bg-white print:overflow-visible">
        <div className="sbu-print-sheet max-w-[800px] mx-auto bg-white text-slate-900 p-6 sm:p-8 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:border-none print:p-0 print:max-w-none space-y-5 text-xs">
          {/* Official Header */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-slate-900">
            <div className="flex items-center gap-3">
              <img
                src="/dasureco-sbu-logo.png"
                alt="DASURECO SBU Logo"
                className="w-12 h-12 object-contain"
              />
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-teal-800">
                  Davao del Sur Electric Cooperative, Inc. (DASURECO)
                </div>
                <h1 className="font-display text-lg font-bold tracking-tight text-slate-950">
                  SOLAR BUSINESS UNIT (SBU)
                </h1>
                <p className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                  Official Travel Allowance &amp; Field Itinerary Authorization
                </p>
              </div>
            </div>

            <div className="text-right space-y-1">
              <div className="inline-block px-2.5 py-0.5 rounded border border-emerald-700 bg-emerald-50 text-emerald-900 text-[10px] font-bold uppercase tracking-wider">
                Approved (v{request.version})
              </div>
              <div className="font-mono text-sm font-bold text-slate-950">
                {request.ta_id || request.id}
              </div>
              <div className="font-mono text-[11px] text-slate-600">
                Travel_ID: {request.travel_id || 'Standalone'}
              </div>
              {request.approved_at && (
                <div className="text-[10px] text-slate-500">
                  Approved: {request.approved_at}
                </div>
              )}
            </div>
          </div>

          {/* Reference & Coordinator Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-300">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Coordinator
              </div>
              <div className="font-bold text-slate-900 mt-0.5">
                {request.coordinator_name || request.personnel}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Project Batch
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {request.project_batch || '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Travel Period
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {formatReadableDate(request.departure_date)} –{' '}
                {formatReadableDate(request.return_date)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Transportation
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {request.transportation || '—'}
              </div>
            </div>

            <div className="col-span-2 sm:col-span-4 pt-2 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  General Purpose
                </div>
                <div className="font-medium text-slate-900 mt-0.5">{request.purpose || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  Via General Santos (Gensan)?
                </div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {request.via_gensan ? 'Yes (Via Gensan)' : 'No (Direct Route)'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  Route / Travel Details
                </div>
                <div className="text-slate-800 mt-0.5">{request.route_details || '—'}</div>
              </div>
            </div>

            {request.other_travel_details && (
              <div className="col-span-2 sm:col-span-4 pt-1 border-t border-slate-200">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  Other Travel Details:{' '}
                </span>
                <span className="text-slate-800">{request.other_travel_details}</span>
              </div>
            )}
          </div>

          {/* Full Itinerary (12_FIELD_VISIT_ITINERARY) */}
          <div className="space-y-1.5">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-1">
              1. Chronological Field Visit Itinerary ({request.travel_id || 'Schedule'})
            </h2>
            {itineraryItems.length > 0 ? (
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-left">
                    <th className="border border-slate-300 px-2 py-1.5">Date</th>
                    <th className="border border-slate-300 px-2 py-1.5">Time</th>
                    <th className="border border-slate-300 px-2 py-1.5">Barangay / Site</th>
                    <th className="border border-slate-300 px-2 py-1.5">Batch</th>
                    <th className="border border-slate-300 px-2 py-1.5">Planned Activities</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">Overnight</th>
                  </tr>
                </thead>
                <tbody>
                  {itineraryItems.map((it) => (
                    <tr key={it.itinerary_id}>
                      <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap">
                        {it.visit_date}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 font-mono whitespace-nowrap">
                        {formatTimeRange12h(it.start_time, it.end_time)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 font-semibold">
                        {it.barangay}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">{it.project_batch}</td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {it.planned_activities}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center">
                        {it.is_overnight ? 'Yes' : 'No'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-[11px] text-slate-600 italic">
                Destination Coverage: {request.destination}
              </p>
            )}
          </div>

          {/* Daily Allowance & Incidental Breakdown */}
          <div className="space-y-1.5">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-1">
              2. Daily Travel Allowance &amp; Incidental Fund Breakdown
            </h2>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-left">
                  <th className="border border-slate-300 px-2 py-1.5">Visit Date</th>
                  <th className="border border-slate-300 px-2 py-1.5">Aggregated Barangays</th>
                  <th className="border border-slate-300 px-2 py-1.5">Time Window</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center">Overnight</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">Policy Rate</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">Approved Amount</th>
                </tr>
              </thead>
              <tbody>
                {request.daily_allowances.map((row) => (
                  <tr key={row.id || row.visit_date}>
                    <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap">
                      {row.visit_date}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5">
                      {row.barangays.join(', ') || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono whitespace-nowrap">
                      {row.time_window}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {row.is_overnight ? 'Yes' : 'No'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums">
                      {formatPeso(row.policy_computed_amount)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-semibold tabular-nums">
                      {formatPeso(row.requested_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-semibold">
                  <td colSpan={5} className="border border-slate-300 px-2 py-1.5 text-right">
                    Daily Travel Allowance Subtotal
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums">
                    {formatPeso(request.daily_allowance_total)}
                  </td>
                </tr>
                <tr>
                  <td colSpan={5} className="border border-slate-300 px-2 py-1.5 text-right">
                    Incidental Fund{' '}
                    {request.incidental_fund.has_incidental
                      ? `(${request.incidental_fund.purpose})`
                      : '(None Requested)'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums">
                    {formatPeso(
                      request.incidental_fund.has_incidental
                        ? request.incidental_fund.requested_amount
                        : 0
                    )}
                  </td>
                </tr>
                <tr className="bg-slate-900 text-white font-bold">
                  <td colSpan={5} className="border border-slate-900 px-2 py-2 text-right uppercase tracking-wide">
                    Overall Total Approved Amount
                  </td>
                  <td className="border border-slate-900 px-2 py-2 text-right font-mono text-sm tabular-nums">
                    {formatPeso(
                      roundCurrency(
                        request.daily_allowance_total +
                          (request.incidental_fund.has_incidental
                            ? request.incidental_fund.requested_amount
                            : 0)
                      )
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
            {request.incidental_fund.has_incidental && request.incidental_fund.remarks && (
              <p className="text-[11px] text-slate-600">
                <strong>Incidental Supporting Remarks:</strong> {request.incidental_fund.remarks}
              </p>
            )}
          </div>

          {/* Approval Audit Trail */}
          <div className="space-y-1.5">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-800 border-b border-slate-300 pb-1">
              3. Approval Audit Trail
            </h2>
            <table className="w-full border-collapse text-[10.5px]">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-left">
                  <th className="border border-slate-300 px-2 py-1">Timestamp</th>
                  <th className="border border-slate-300 px-2 py-1">Ver</th>
                  <th className="border border-slate-300 px-2 py-1">Action</th>
                  <th className="border border-slate-300 px-2 py-1">Actor</th>
                  <th className="border border-slate-300 px-2 py-1">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {request.approval_logs.map((log) => (
                  <tr key={log.id}>
                    <td className="border border-slate-300 px-2 py-1 font-mono whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 font-mono text-center">
                      v{log.version}
                    </td>
                    <td className="border border-slate-300 px-2 py-1 font-semibold">
                      {log.action}
                    </td>
                    <td className="border border-slate-300 px-2 py-1">{log.actor_name}</td>
                    <td className="border border-slate-300 px-2 py-1">{log.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Signatories Block */}
          <div className="pt-6 grid grid-cols-3 gap-6 text-center text-[11px]">
            <div className="space-y-6">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Prepared By
              </div>
              <div className="pt-2 border-t border-slate-900">
                <div className="font-bold text-slate-900">
                  {request.coordinator_name || request.personnel}
                </div>
                <div className="text-[10px] text-slate-500">
                  Requesting Coordinator ({request.created_at || 'Submitted'})
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Reviewed By
              </div>
              <div className="pt-2 border-t border-slate-900">
                <div className="font-bold text-slate-900">
                  {request.reviewed_by || request.approved_by || 'SBU Finance / Operations'}
                </div>
                <div className="text-[10px] text-slate-500">
                  Finance &amp; Budget Verification
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                Approved By
              </div>
              <div className="pt-2 border-t border-slate-900">
                <div className="font-bold text-slate-900">
                  {request.approved_by || 'SBU Division Head / Admin'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {request.approved_at ? `Approved ${request.approved_at}` : 'Authorized Approver'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </NativeModalDialog>
  );
};
