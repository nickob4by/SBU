import React from 'react';
import { formatPhp } from '../../types/monthlyReport';

interface TooltipPayloadEntry {
  name?: string;
  dataKey?: string | number;
  value?: number | string;
  color?: string;
  payload?: {
    color?: string;
    fill?: string;
  };
}

interface DarkChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}

/**
 * Shared high-contrast dark tooltip for all Recharts financial visualizations.
 * Uses solid #0F172A surface, 8px series indicator dots, #94A3B8 labels, and #FFFFFF tabular values.
 */
export const DarkChartTooltip: React.FC<DarkChartTooltipProps> = ({
  active,
  payload,
  label,
}) => {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div
      style={{
        backgroundColor: '#0F172A',
        border: '1px solid #1E293B',
        borderRadius: '10px',
        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.35)',
        padding: '12px 16px',
        maxWidth: '280px',
      }}
      className="min-w-[200px] text-xs space-y-2 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
    >
      {label && (
        <div className="font-semibold text-white pb-1 border-b border-slate-800 truncate">
          {label}
        </div>
      )}

      <div className="space-y-1.5">
        {payload.map((entry, idx) => {
          const isLast = idx === payload.length - 1;
          const dotColor =
            entry.color || entry.payload?.color || entry.payload?.fill || '#38bdf8';
          const itemLabel = String(entry.name ?? entry.dataKey ?? 'Value');
          const numericVal = Number(entry.value) || 0;

          return (
            <div key={`${itemLabel}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-2 min-w-0 text-[#94A3B8]">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: dotColor }}
                />
                <span className="truncate">{itemLabel}</span>
              </span>
              <span
                className={`font-mono tabular-nums text-white shrink-0 ${
                  isLast ? 'font-bold' : 'font-medium'
                }`}
              >
                {formatPhp(numericVal)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
