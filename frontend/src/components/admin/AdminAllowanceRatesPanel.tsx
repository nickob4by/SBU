import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  SlidersHorizontal,
  Plus,
  Trash2,
  Save,
  Loader2,
  MapPin,
  Calculator,
  X,
  RotateCcw,
  AlertTriangle,
  Moon,
  Route,
} from 'lucide-react';
import { API_BASE } from '../../config/apiConfig';
import { authFetch } from '../../utils/authToken';
import { useNotification } from '../../context/NotificationContext';
import {
  AllowanceRateConfig,
  LocationRateMultiplier,
  computePolicyDailyAmount,
  formatPeso,
  roundCurrency,
} from '../../types/travelAllowance';
import { BarangayItem } from '../../types/auth';
import { IconBox } from '../common/IconBox';

interface AdminAllowanceRatesPanelProps {
  onSaved?: (updated: AllowanceRateConfig) => void;
  onCancel?: () => void;
  compact?: boolean;
}

interface LocationDraftRow extends LocationRateMultiplier {
  multiplierInput: string;
}

interface SavedRateSnapshot {
  base_daily_rate: string;
  overnight_multiplier: string;
  via_gensan_multiplier: string;
  location_multipliers: LocationDraftRow[];
}

function toFixedTwo(value: number, minFloor: number): string {
  const safe = Number.isFinite(value) ? Math.max(minFloor, value) : minFloor;
  return safe.toFixed(2);
}

function sanitizeDecimalInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 1) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('')}`;
}

function buildSnapshotFromConfig(cfg: AllowanceRateConfig): SavedRateSnapshot {
  return {
    base_daily_rate: toFixedTwo(cfg.base_daily_rate, 1),
    overnight_multiplier: toFixedTwo(cfg.overnight_multiplier, 1),
    via_gensan_multiplier: toFixedTwo(cfg.via_gensan_multiplier, 1),
    location_multipliers: (Array.isArray(cfg.location_multipliers)
      ? cfg.location_multipliers
      : []
    ).map((loc) => {
      const clamped = Number.isFinite(Number(loc.multiplier))
        ? Math.max(1, Number(loc.multiplier))
        : 1;
      return {
        ...loc,
        multiplier: roundCurrency(clamped),
        multiplierInput: clamped.toFixed(2),
      };
    }),
  };
}

export const AdminAllowanceRatesPanel: React.FC<AdminAllowanceRatesPanelProps> = ({
  onSaved,
  onCancel,
  compact = false,
}) => {
  const notify = useNotification();
  const baseId = useId();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [savedSnapshot, setSavedSnapshot] = useState<SavedRateSnapshot | null>(null);
  const [baseDailyRate, setBaseDailyRate] = useState('950.00');
  const [overnightMultiplier, setOvernightMultiplier] = useState('1.50');
  const [viaGensanMultiplier, setViaGensanMultiplier] = useState('1.20');
  const [locationMultipliers, setLocationMultipliers] = useState<LocationDraftRow[]>([]);
  const [metaInfo, setMetaInfo] = useState<{ updated_at: string; updated_by: string }>({
    updated_at: '',
    updated_by: '',
  });
  const [knownLocations, setKnownLocations] = useState<string[]>([]);

  // Interactive Policy Rate Simulator State
  const [simLocationKey, setSimLocationKey] = useState<string>('__default__');
  const [simOvernight, setSimOvernight] = useState<boolean>(true);
  const [simViaGensan, setSimViaGensan] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      authFetch(`${API_BASE}/api/admin/allowance-rates`).then((r) => (r.ok ? r.json() : null)),
      authFetch(`${API_BASE}/api/admin/barangays`).then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([cfg, bgys]: [AllowanceRateConfig | null, BarangayItem[]]) => {
        if (!active) return;
        if (cfg) {
          const snap = buildSnapshotFromConfig(cfg);
          setSavedSnapshot(snap);
          setBaseDailyRate(snap.base_daily_rate);
          setOvernightMultiplier(snap.overnight_multiplier);
          setViaGensanMultiplier(snap.via_gensan_multiplier);
          setLocationMultipliers(snap.location_multipliers);
          setMetaInfo({
            updated_at: cfg.updated_at || '',
            updated_by: cfg.updated_by || '',
          });
          if (snap.location_multipliers.length > 0) {
            setSimLocationKey(snap.location_multipliers[0].id);
          }
        }
        if (Array.isArray(bgys)) {
          const munis = Array.from(
            new Set(bgys.map((b) => (b.municipality || '').trim()).filter(Boolean))
          ).sort();
          setKnownLocations(munis);
        }
      })
      .catch(() => {
        if (active) setError('Could not load allowance rate configuration.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Keep simulator selection valid if rows are removed or renamed
  const activeSimRow = useMemo(
    () =>
      locationMultipliers.find(
        (row) => row.id === simLocationKey && row.location_name.trim().length > 0
      ) ?? null,
    [locationMultipliers, simLocationKey]
  );

  // Duplicate keyword detection (case-insensitive trimmed)
  const duplicateRowIndices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of locationMultipliers) {
      const key = row.location_name.trim().toLowerCase();
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const dups = new Set<number>();
    locationMultipliers.forEach((row, idx) => {
      const key = row.location_name.trim().toLowerCase();
      if (key && (counts.get(key) ?? 0) > 1) {
        dups.add(idx);
      }
    });
    return dups;
  }, [locationMultipliers]);

  const existingLocationKeys = useMemo(() => {
    const set = new Set<string>();
    for (const row of locationMultipliers) {
      const key = row.location_name.trim().toLowerCase();
      if (key) set.add(key);
    }
    return set;
  }, [locationMultipliers]);

  // Dirty-State Tracking (overall + per-field + per-row)
  const isBaseDirty = useMemo(() => {
    if (!savedSnapshot) return false;
    const cur = Number(baseDailyRate);
    const saved = Number(savedSnapshot.base_daily_rate);
    return !Number.isFinite(cur) || Math.abs(cur - saved) > 0.001;
  }, [baseDailyRate, savedSnapshot]);

  const isOvernightDirty = useMemo(() => {
    if (!savedSnapshot) return false;
    const cur = Number(overnightMultiplier);
    const saved = Number(savedSnapshot.overnight_multiplier);
    return !Number.isFinite(cur) || Math.abs(cur - saved) > 0.001;
  }, [overnightMultiplier, savedSnapshot]);

  const isGensanDirty = useMemo(() => {
    if (!savedSnapshot) return false;
    const cur = Number(viaGensanMultiplier);
    const saved = Number(savedSnapshot.via_gensan_multiplier);
    return !Number.isFinite(cur) || Math.abs(cur - saved) > 0.001;
  }, [viaGensanMultiplier, savedSnapshot]);

  const dirtyRowIds = useMemo(() => {
    const set = new Set<string>();
    if (!savedSnapshot) return set;
    const savedById = new Map(savedSnapshot.location_multipliers.map((r) => [r.id, r]));
    for (const row of locationMultipliers) {
      const orig = savedById.get(row.id);
      if (!orig) {
        set.add(row.id);
        continue;
      }
      const curMult = Number(row.multiplierInput);
      const multChanged = !Number.isFinite(curMult) || Math.abs(curMult - orig.multiplier) > 0.001;
      if (
        row.location_name.trim() !== orig.location_name.trim() ||
        multChanged ||
        row.notes.trim() !== orig.notes.trim()
      ) {
        set.add(row.id);
      }
    }
    return set;
  }, [locationMultipliers, savedSnapshot]);

  const hasDeletedRows = useMemo(() => {
    if (!savedSnapshot) return false;
    const currentIds = new Set(locationMultipliers.map((r) => r.id));
    return savedSnapshot.location_multipliers.some((r) => !currentIds.has(r.id));
  }, [locationMultipliers, savedSnapshot]);

  const isDirty =
    isBaseDirty ||
    isOvernightDirty ||
    isGensanDirty ||
    dirtyRowIds.size > 0 ||
    hasDeletedRows;

  const previewConfig = useMemo<AllowanceRateConfig>(() => {
    const base = Number(baseDailyRate);
    const overnight = Number(overnightMultiplier);
    const gensan = Number(viaGensanMultiplier);
    return {
      base_daily_rate: Number.isFinite(base) && base > 0 ? roundCurrency(base) : 0,
      overnight_multiplier:
        Number.isFinite(overnight) && overnight >= 1 ? roundCurrency(overnight) : 1,
      via_gensan_multiplier:
        Number.isFinite(gensan) && gensan >= 1 ? roundCurrency(gensan) : 1,
      location_multipliers: locationMultipliers.map((l) => {
        const parsed = Number(l.multiplierInput);
        const clamped = Number.isFinite(parsed) && parsed >= 1 ? roundCurrency(parsed) : 1;
        return {
          id: l.id,
          location_name: l.location_name,
          multiplier: clamped,
          notes: l.notes,
        };
      }),
      updated_at: metaInfo.updated_at,
      updated_by: metaInfo.updated_by,
    };
  }, [baseDailyRate, overnightMultiplier, viaGensanMultiplier, locationMultipliers, metaInfo]);

  const handleBaseBlur = () => {
    const parsed = Number(baseDailyRate);
    const safe = Number.isFinite(parsed) && parsed > 0 ? roundCurrency(parsed) : 1;
    setBaseDailyRate(safe.toFixed(2));
  };

  const handleMultiplierBlur = (
    raw: string,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    const parsed = Number(raw);
    const safe = Number.isFinite(parsed) ? Math.min(10, Math.max(1, roundCurrency(parsed))) : 1;
    setter(safe.toFixed(2));
  };

  const handleAddLocationRow = (presetName = '') => {
    if (presetName && existingLocationKeys.has(presetName.trim().toLowerCase())) {
      return;
    }
    const newId = `LOC-${Date.now()}-${locationMultipliers.length + 1}`;
    setLocationMultipliers((prev) => [
      ...prev,
      {
        id: newId,
        location_name: presetName,
        multiplier: 1.25,
        multiplierInput: '1.25',
        notes: '',
      },
    ]);
    setError(null);
  };

  const handleUpdateLocationRow = (
    idx: number,
    patch: Partial<LocationDraftRow>
  ) => {
    setLocationMultipliers((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
    setError(null);
  };

  const handleLocationMultiplierBlur = (idx: number) => {
    setLocationMultipliers((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const parsed = Number(row.multiplierInput);
        const safe = Number.isFinite(parsed)
          ? Math.min(10, Math.max(1, roundCurrency(parsed)))
          : 1;
        return {
          ...row,
          multiplier: safe,
          multiplierInput: safe.toFixed(2),
        };
      })
    );
  };

  const handleRemoveLocationRow = (idx: number) => {
    setLocationMultipliers((prev) => prev.filter((_, i) => i !== idx));
    setError(null);
  };

  const handleDiscard = () => {
    if (!savedSnapshot) return;
    setBaseDailyRate(savedSnapshot.base_daily_rate);
    setOvernightMultiplier(savedSnapshot.overnight_multiplier);
    setViaGensanMultiplier(savedSnapshot.via_gensan_multiplier);
    setLocationMultipliers(savedSnapshot.location_multipliers);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const base = roundCurrency(Number(baseDailyRate));
    const overnight = roundCurrency(Number(overnightMultiplier));
    const gensan = roundCurrency(Number(viaGensanMultiplier));

    if (!Number.isFinite(base) || base <= 0) {
      setError('Base Daily Allowance Rate must be greater than ₱0.00.');
      return;
    }
    if (!Number.isFinite(overnight) || overnight < 1 || overnight > 10) {
      setError('Overnight Multiplier must be between 1.00× and 10.00×.');
      return;
    }
    if (!Number.isFinite(gensan) || gensan < 1 || gensan > 10) {
      setError('Via General Santos Multiplier must be between 1.00× and 10.00×.');
      return;
    }
    if (duplicateRowIndices.size > 0) {
      setError('Resolve duplicate municipality / keyword entries before saving.');
      return;
    }

    const cleanedLocations: LocationRateMultiplier[] = [];
    for (const loc of locationMultipliers) {
      const name = loc.location_name.trim();
      if (!name) {
        setError('Each location multiplier rule must include a municipality or keyword.');
        return;
      }
      const mult = roundCurrency(Number(loc.multiplierInput));
      if (!Number.isFinite(mult) || mult < 1 || mult > 10) {
        setError(`Multiplier for "${name}" must be between 1.00× and 10.00×.`);
        return;
      }
      cleanedLocations.push({
        id: loc.id,
        location_name: name,
        multiplier: mult,
        notes: loc.notes.trim(),
      });
    }

    setSaving(true);
    try {
      const res = await authFetch(`${API_BASE}/api/admin/allowance-rates`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          base_daily_rate: base,
          overnight_multiplier: overnight,
          via_gensan_multiplier: gensan,
          location_multipliers: cleanedLocations,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message || body.error || 'Could not save allowance rate settings.');
        return;
      }
      const saved = body as AllowanceRateConfig;
      const snap = buildSnapshotFromConfig(saved);
      setSavedSnapshot(snap);
      setBaseDailyRate(snap.base_daily_rate);
      setOvernightMultiplier(snap.overnight_multiplier);
      setViaGensanMultiplier(snap.via_gensan_multiplier);
      setLocationMultipliers(snap.location_multipliers);
      setMetaInfo({ updated_at: saved.updated_at, updated_by: saved.updated_by });
      notify.success('Travel Allowance policy rates updated.');
      onSaved?.(saved);
    } catch {
      setError('Network error while saving allowance rates.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-10 flex items-center justify-center gap-2 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
        Loading policy rate configuration...
      </div>
    );
  }

  const simBarangays = activeSimRow ? [activeSimRow.location_name.trim()] : ['Unmatched Site'];
  const simResult = computePolicyDailyAmount(
    previewConfig,
    simBarangays,
    simOvernight,
    simViaGensan
  );
  const simOvernightFactor = simOvernight ? previewConfig.overnight_multiplier : 1.0;
  const simGensanFactor = simViaGensan ? previewConfig.via_gensan_multiplier : 1.0;

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {!compact && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <IconBox variant="teal">
              <SlidersHorizontal className="w-[18px] h-[18px]" strokeWidth={1.85} />
            </IconBox>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                  Travel Allowance Policy Rates &amp; Multipliers
                </h2>
                {isDirty && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700/70">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                    Unsaved changes
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Configure base daily rates, overnight multipliers, Via-Gensan routing multipliers, and location tiers used in Module B.
              </p>
            </div>
          </div>
          {metaInfo.updated_at && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
              Last updated <span className="font-mono font-semibold">{metaInfo.updated_at}</span>
              {metaInfo.updated_by ? ` by ${metaInfo.updated_by}` : ''}
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Core Rates & Global Multipliers */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Base Daily Allowance Rate with leading ₱ prefix */}
        <div
          className={`p-4 rounded-xl border space-y-1.5 transition-colors ${
            isBaseDirty
              ? 'bg-amber-50/40 dark:bg-amber-950/15 border-slate-200/80 dark:border-slate-700/70 border-l-4 border-l-amber-500'
              : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`${baseId}-base`}
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Base Daily Allowance Rate <span className="text-rose-500">*</span>
            </label>
            {isBaseDirty && (
              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                Edited
              </span>
            )}
          </div>
          <div className="relative">
            <span
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono font-bold text-slate-500 dark:text-slate-400 pointer-events-none"
            >
              ₱
            </span>
            <input
              id={`${baseId}-base`}
              type="text"
              inputMode="decimal"
              required
              value={baseDailyRate}
              onChange={(e) => {
                setBaseDailyRate(sanitizeDecimalInput(e.target.value));
                setError(null);
              }}
              onBlur={handleBaseBlur}
              className="w-full pl-7 pr-3 py-2 rounded-xl text-sm font-mono font-semibold tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Standard per-diem &amp; field allowance per distinct visit date.
          </p>
        </div>

        {/* Overnight Multiplier */}
        <div
          className={`p-4 rounded-xl border space-y-1.5 transition-colors ${
            isOvernightDirty
              ? 'bg-amber-50/40 dark:bg-amber-950/15 border-slate-200/80 dark:border-slate-700/70 border-l-4 border-l-amber-500'
              : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`${baseId}-overnight`}
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Overnight Multiplier <span className="text-rose-500">*</span>
            </label>
            {isOvernightDirty && (
              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                Edited
              </span>
            )}
          </div>
          <div className="relative">
            <input
              id={`${baseId}-overnight`}
              type="text"
              inputMode="decimal"
              required
              value={overnightMultiplier}
              onChange={(e) => {
                setOvernightMultiplier(sanitizeDecimalInput(e.target.value));
                setError(null);
              }}
              onBlur={() => handleMultiplierBlur(overnightMultiplier, setOvernightMultiplier)}
              className="w-full pl-3 pr-8 py-2 rounded-xl text-sm font-mono font-semibold tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
            />
            <span
              aria-hidden="true"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-slate-400 pointer-events-none"
            >
              ×
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Applied on <strong>Overnight</strong> visit dates (min 1.00×).
          </p>
        </div>

        {/* Via General Santos Multiplier */}
        <div
          className={`p-4 rounded-xl border space-y-1.5 transition-colors ${
            isGensanDirty
              ? 'bg-amber-50/40 dark:bg-amber-950/15 border-slate-200/80 dark:border-slate-700/70 border-l-4 border-l-amber-500'
              : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`${baseId}-gensan`}
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Via General Santos Multiplier <span className="text-rose-500">*</span>
            </label>
            {isGensanDirty && (
              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                Edited
              </span>
            )}
          </div>
          <div className="relative">
            <input
              id={`${baseId}-gensan`}
              type="text"
              inputMode="decimal"
              required
              value={viaGensanMultiplier}
              onChange={(e) => {
                setViaGensanMultiplier(sanitizeDecimalInput(e.target.value));
                setError(null);
              }}
              onBlur={() => handleMultiplierBlur(viaGensanMultiplier, setViaGensanMultiplier)}
              className="w-full pl-3 pr-8 py-2 rounded-xl text-sm font-mono font-semibold tabular-nums bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-500"
            />
            <span
              aria-hidden="true"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-slate-400 pointer-events-none"
            >
              ×
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Applied when <strong>Via General Santos (Gensan)?</strong> is Yes (min 1.00×).
          </p>
        </div>
      </div>

      {/* Location / Municipality Multipliers */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <div>
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Location / Municipality Multipliers
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Matched case-insensitively against daily barangay stops; unmatched locations default to 1.00×. Minimum floor 1.00×.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {knownLocations.length > 0 && (
              <select
                aria-label="Quick add municipality multiplier"
                value=""
                onChange={(e) => {
                  if (e.target.value) handleAddLocationRow(e.target.value);
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                <option value="">+ Quick add municipality...</option>
                {knownLocations.map((muni) => {
                  const alreadyAdded = existingLocationKeys.has(muni.toLowerCase());
                  return (
                    <option key={muni} value={muni} disabled={alreadyAdded}>
                      {alreadyAdded ? `${muni} (Already added)` : muni}
                    </option>
                  );
                })}
              </select>
            )}
            <button
              type="button"
              onClick={() => handleAddLocationRow('')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Rule
            </button>
          </div>
        </div>

        {/* Explicit Column Header Strip */}
        {locationMultipliers.length > 0 && (
          <div className="hidden sm:grid sm:grid-cols-12 gap-2.5 px-3 py-2 bg-slate-100/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <div className="sm:col-span-4">Municipality / Keyword</div>
            <div className="sm:col-span-2">Multiplier (×)</div>
            <div className="sm:col-span-5">Policy Justification / Notes</div>
            <div className="sm:col-span-1 text-right">
              <span className="sr-only">Actions</span>
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {locationMultipliers.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No custom location multipliers configured. All locations will use 1.00×.
            </div>
          ) : (
            locationMultipliers.map((loc, idx) => {
              const isRowDirty = dirtyRowIds.has(loc.id);
              const isDuplicate = duplicateRowIndices.has(idx);

              return (
                <div
                  key={loc.id || idx}
                  className={`p-3 transition-colors ${
                    isDuplicate
                      ? 'bg-rose-50/40 dark:bg-rose-950/15 border-l-4 border-l-rose-500'
                      : isRowDirty
                      ? 'bg-amber-50/35 dark:bg-amber-950/15 border-l-4 border-l-amber-500'
                      : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    <div className="sm:col-span-4">
                      <label className="block sm:hidden text-[11px] font-semibold text-slate-500 mb-1" htmlFor={`${baseId}-loc-name-${idx}`}>
                        Municipality / Keyword
                      </label>
                      <input
                        id={`${baseId}-loc-name-${idx}`}
                        type="text"
                        aria-invalid={isDuplicate ? 'true' : undefined}
                        aria-describedby={isDuplicate ? `${baseId}-loc-dup-${idx}` : undefined}
                        placeholder="Municipality or Barangay (e.g. Malita)"
                        value={loc.location_name}
                        onChange={(e) =>
                          handleUpdateLocationRow(idx, { location_name: e.target.value })
                        }
                        className={`w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border text-slate-900 dark:text-white focus:outline-none focus:ring-1 ${
                          isDuplicate
                            ? 'border-rose-500 focus:ring-rose-500'
                            : 'border-slate-200 dark:border-slate-700 focus:ring-teal-500'
                        }`}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block sm:hidden text-[11px] font-semibold text-slate-500 mb-1" htmlFor={`${baseId}-loc-mult-${idx}`}>
                        Multiplier (×)
                      </label>
                      <div className="relative">
                        <input
                          id={`${baseId}-loc-mult-${idx}`}
                          type="text"
                          inputMode="decimal"
                          value={loc.multiplierInput}
                          onChange={(e) => {
                            const cleaned = sanitizeDecimalInput(e.target.value);
                            const parsed = Number(cleaned);
                            handleUpdateLocationRow(idx, {
                              multiplierInput: cleaned,
                              multiplier: Number.isFinite(parsed) ? parsed : loc.multiplier,
                            });
                          }}
                          onBlur={() => handleLocationMultiplierBlur(idx)}
                          className="w-full pl-3 pr-7 py-1.5 rounded-lg text-xs font-mono font-semibold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-slate-400 pointer-events-none"
                        >
                          ×
                        </span>
                      </div>
                    </div>
                    <div className="sm:col-span-5">
                      <label className="block sm:hidden text-[11px] font-semibold text-slate-500 mb-1" htmlFor={`${baseId}-loc-notes-${idx}`}>
                        Policy Justification / Notes
                      </label>
                      <input
                        id={`${baseId}-loc-notes-${idx}`}
                        type="text"
                        placeholder="Optional policy rationale (e.g. Coastal transit)"
                        value={loc.notes}
                        onChange={(e) =>
                          handleUpdateLocationRow(idx, { notes: e.target.value })
                        }
                        className="w-full px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-teal-500"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveLocationRow(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        aria-label={`Remove location rule ${loc.location_name || idx + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isDuplicate && (
                    <p
                      id={`${baseId}-loc-dup-${idx}`}
                      role="alert"
                      className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1"
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      Duplicate keyword &ldquo;{loc.location_name.trim()}&rdquo; — each location rule must be unique.
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Interactive Policy Rate Simulator */}
      <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/25 border border-teal-200/80 dark:border-teal-800/60 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-900 dark:text-teal-200">
            <Calculator className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Interactive Policy Rate Simulator</span>
          </div>
          <span className="text-[11px] text-teal-700/80 dark:text-teal-300/80">
            Live test against your current draft rates
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 space-y-1">
            <label
              htmlFor={`${baseId}-sim-location`}
              className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200"
            >
              Municipality / Location Tier
            </label>
            <select
              id={`${baseId}-sim-location`}
              value={activeSimRow ? activeSimRow.id : '__default__'}
              onChange={(e) => setSimLocationKey(e.target.value)}
              className="w-full px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800/70 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            >
              <option value="__default__">Standard / Unmatched Location (1.00×)</option>
              {locationMultipliers
                .filter((row) => row.location_name.trim().length > 0)
                .map((row) => {
                  const parsed = Number(row.multiplierInput);
                  const mult = Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
                  return (
                    <option key={row.id} value={row.id}>
                      {row.location_name.trim()} ({mult.toFixed(2)}×)
                    </option>
                  );
                })}
            </select>
          </div>

          <div className="md:col-span-7 flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={simOvernight}
              onClick={() => setSimOvernight((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                simOvernight
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Overnight Stay: {simOvernight ? 'Yes' : 'No'}
            </button>

            <button
              type="button"
              aria-pressed={simViaGensan}
              onClick={() => setSimViaGensan((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                simViaGensan
                  ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Route className="w-3.5 h-3.5" />
              Via General Santos: {simViaGensan ? 'Yes' : 'No'}
            </button>
          </div>
        </div>

        {/* Live Step-by-Step Equation & Resulting Daily Rate */}
        <div className="p-3.5 rounded-xl bg-white/90 dark:bg-slate-900/90 border border-teal-200/80 dark:border-teal-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Step-by-Step Formula (Base × Overnight × Via Gensan × Location)
            </div>
            <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100 flex flex-wrap items-center gap-1.5">
              <span>₱{previewConfig.base_daily_rate.toFixed(2)}</span>
              <span className="text-slate-400">×</span>
              <span className={simOvernight ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-400'}>
                {simOvernightFactor.toFixed(2)}
              </span>
              <span className="text-slate-400">×</span>
              <span className={simViaGensan ? 'text-teal-700 dark:text-teal-300' : 'text-slate-400'}>
                {simGensanFactor.toFixed(2)}
              </span>
              <span className="text-slate-400">×</span>
              <span className={simResult.locationMultiplier > 1 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400'}>
                {simResult.locationMultiplier.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
              Computed Daily Rate
            </div>
            <div className="font-mono text-lg sm:text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatPeso(simResult.policyAmount)}
            </div>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="text-xs">
          {compact && isDirty && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700/70">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              Unsaved changes
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Close
            </button>
          )}
          {isDirty && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDiscard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Discard
            </button>
          )}
          <button
            type="submit"
            disabled={!isDirty || saving || duplicateRowIndices.size > 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Save Policy Rates
          </button>
        </div>
      </div>
    </form>
  );
};
