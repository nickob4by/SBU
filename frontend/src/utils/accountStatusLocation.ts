import type { BarangayItem } from '../types/auth';
import type { AccountStatusRecord } from '../types/accountStatus';

export interface ParsedAccountLocation {
  key: string;
  barangay: string;
  municipality: string;
  label: string;
}

export interface AccountLocationSummary {
  key: string;
  barangay: string;
  municipality: string;
  label: string;
  total: number;
  active: number;
  expired: number;
  dormant: number;
  neverLoaded: number;
  activeSharePct: number;
}

export interface BarangayRegistryIndex {
  exactMap: Map<string, { barangay: string; municipality: string }>;
  byBarangayOnly: Map<string, { barangay: string; municipality: string }>;
  barangaysByMunicipality: Map<string, Array<{ norm: string; canonical: string }>>;
}

const MUNICIPALITY_ALIASES: Array<[RegExp, string]> = [
  [/^(?:jose\s+abad\s+santos(?:\s*\(jas\))?|jas|j\.?\s*a\.?\s*s\.?)$/i, 'Jose Abad Santos'],
  [/^(?:sta\.?\s*maria|santa\s+maria)$/i, 'Sta. Maria'],
  [/^(?:sta\.?\s*cruz|santa\s+cruz)$/i, 'Sta. Cruz'],
  [/^(?:don\s+marcelino|don\s+mar\.?)$/i, 'Don Marcelino'],
  [/^(?:digos(?:\s+city)?|city\s+of\s+digos)$/i, 'Digos City'],
  [/^malita$/i, 'Malita'],
  [/^sarangani$/i, 'Sarangani'],
  [/^bansalan$/i, 'Bansalan'],
  [/^matanao$/i, 'Matanao'],
  [/^magsaysay$/i, 'Magsaysay'],
  [/^hagonoy$/i, 'Hagonoy'],
  [/^padada$/i, 'Padada'],
  [/^kiblawan$/i, 'Kiblawan'],
  [/^malalag$/i, 'Malalag'],
  [/^sulop$/i, 'Sulop'],
];

const MUNICIPALITY_SUFFIX_PATTERNS: Array<[RegExp, string]> = [
  [/\bjose\s+abad\s+santos(?:\s*\(jas\))?$/i, 'Jose Abad Santos'],
  [/\bj\.?\s*a\.?\s*s\.?$/i, 'Jose Abad Santos'],
  [/\b(?:sta\.?\s*maria|santa\s+maria)$/i, 'Sta. Maria'],
  [/\b(?:sta\.?\s*cruz|santa\s+cruz)$/i, 'Sta. Cruz'],
  [/\bdon\s+marcelino$/i, 'Don Marcelino'],
  [/\bdon\s+mar\.?$/i, 'Don Marcelino'],
  [/\bdigos\s+city$/i, 'Digos City'],
  [/\bdigos$/i, 'Digos City'],
  [/\bsarangani$/i, 'Sarangani'],
  [/\bmagsaysay$/i, 'Magsaysay'],
  [/\bbansalan$/i, 'Bansalan'],
  [/\bkiblawan$/i, 'Kiblawan'],
  [/\bmatanao$/i, 'Matanao'],
  [/\bhagonoy$/i, 'Hagonoy'],
  [/\bmalalag$/i, 'Malalag'],
  [/\bmalita$/i, 'Malita'],
  [/\bpadada$/i, 'Padada'],
  [/\bsulop$/i, 'Sulop'],
];

const PROVINCE_ONLY_REGEX =
  /^(?:davao\s+occidental|davao\s+occ\.?|dav\.?\s*occidental|dav\.?\s*occ\.?|d\/?o|davao\s+del\s+sur|dav\.?\s*del\s+sur|davao\s+sur|dav\.?\s*sur|d\/?s|dds)$/i;

const TRAILING_PROVINCE_REGEX =
  /(?:[,\s]+)(?:davao\s+occidental|davao\s+occ\.?|dav\.?\s*occidental|dav\.?\s*occ\.?|d\/?o|davao\s+del\s+sur|dav\.?\s*del\s+sur|davao\s+sur|dav\.?\s*sur|d\/?s|dds)\s*$/i;

const IGNORED_REGISTRY_MUNICIPALITIES = new Set([
  'load center / site code',
  'headquarters / base',
  'general / off-grid',
]);

const SITE_CODE_PREFIX_REGEX = /^(?:lc\d+|pa_)/i;
const BRGY_PREFIX_REGEX = /^(?:brgy\.?|barangay|bgy\.?)\s+/i;
const SUB_LOCALITY_PREFIX_REGEX = /^(?:sitio|purok|prk\.?|zone|blk\.?|block)\b/i;

const BUILTIN_DEFAULT_BARANGAYS: Array<[string, string]> = [
  ['Alegre', 'Bansalan'],
  ['Eman', 'Bansalan'],
  ['Binaton', 'Digos City'],
  ['Goma', 'Digos City'],
  ['Tres De Mayo', 'Digos City'],
  ['Baluntaya', 'Don Marcelino'],
  ['Dalupan', 'Don Marcelino'],
  ['Lapuan', 'Don Marcelino'],
  ['Linadasan', 'Don Marcelino'],
  ['Mabuhay', 'Don Marcelino'],
  ['North Lamidan', 'Don Marcelino'],
  ['Nueva Villa', 'Don Marcelino'],
  ['Balangonan', 'Jose Abad Santos'],
  ['Caburan Big', 'Jose Abad Santos'],
  ['Caburan Small', 'Jose Abad Santos'],
  ['Kalbay', 'Jose Abad Santos'],
  ['Magulibas', 'Jose Abad Santos'],
  ['Mangulibas', 'Jose Abad Santos'],
  ['Marabatuan', 'Jose Abad Santos'],
  ['Nuing', 'Jose Abad Santos'],
  ['Sugal', 'Jose Abad Santos'],
  ['Bagong Negros', 'Kiblawan'],
  ['Kimlawis', 'Kiblawan'],
  ['Kisulan', 'Kiblawan'],
  ['San Jose', 'Kiblawan'],
  ['Tacub', 'Kiblawan'],
  ['Kanapolo', 'Magsaysay'],
  ['New Opon', 'Magsaysay'],
  ['Bito', 'Malita'],
  ['Buhangin', 'Malita'],
  ['Datu Danwata', 'Malita'],
  ['Demoloc', 'Malita'],
  ['Kilalag', 'Malita'],
  ['Lacaron', 'Malita'],
  ['Lagumit', 'Malita'],
  ['Little Baguio', 'Malita'],
  ['Macol', 'Malita'],
  ['Manuel Peralta', 'Malita'],
  ['New Mabuhay', 'Malita'],
  ['Pangaleon', 'Malita'],
  ['Pangian', 'Malita'],
  ['Pinalpalan', 'Malita'],
  ['Sangay', 'Malita'],
  ['Talogoy', 'Malita'],
  ['Tical', 'Malita'],
  ['Alegre', 'Matanao'],
  ['Asbang', 'Matanao'],
  ['Colonsabak', 'Matanao'],
  ['Datalfetak', 'Matanao'],
  ['Dongan Pekong', 'Matanao'],
  ['Saub', 'Matanao'],
  ['Sibulan', 'Sta. Cruz'],
  ['Basiawan', 'Sta. Maria'],
  ['Buca', 'Sta. Maria'],
  ['Datu Daligasao', 'Sta. Maria'],
  ['Datu Intan', 'Sta. Maria'],
  ['Kinilidan', 'Sta. Maria'],
  ['Pongpong', 'Sta. Maria'],
  ['San Antonio', 'Sta. Maria'],
  ['San Juan', 'Sta. Maria'],
  ['San Pedro', 'Sta. Maria'],
  ['San Roque', 'Sta. Maria'],
  ['Kiblagon', 'Sulop'],
];

export function normalizeMunicipality(raw: string): string | null {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  for (const [pattern, canonical] of MUNICIPALITY_ALIASES) {
    if (pattern.test(cleaned)) {
      return canonical;
    }
  }
  return null;
}

function stripProvinceSuffixes(text: string): string {
  let prev = '';
  let curr = text.trim();
  while (curr !== prev) {
    prev = curr;
    curr = curr.replace(TRAILING_PROVINCE_REGEX, '').trim().replace(/,+$/, '').trim();
  }
  return curr;
}

function stripBarangayPrefix(text: string): string {
  return text.trim().replace(BRGY_PREFIX_REGEX, '').trim();
}

function normalizeLookupKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function toCleanTitleCase(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => {
      if (!word) return '';
      if (/^(?:brgy|sto|sta|sr|jr)\.?$/i.test(word)) {
        const bare = word.replace(/\.$/, '');
        return `${bare.charAt(0).toUpperCase()}${bare.slice(1).toLowerCase()}.`;
      }
      return word
        .split('-')
        .map((part) => {
          if (!part) return '';
          if (/^\d+$/.test(part)) return part;
          return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
        })
        .join('-');
    })
    .join(' ');
}

function addRegistryEntry(
  exactMap: Map<string, { barangay: string; municipality: string }>,
  byBarangayCount: Map<string, Map<string, { barangay: string; municipality: string }>>,
  byMuniSet: Map<string, Map<string, string>>,
  rawBarangay: string,
  rawMunicipality: string
) {
  const canonicalMuni = normalizeMunicipality(rawMunicipality);
  const cleanBrgy = toCleanTitleCase(stripBarangayPrefix(rawBarangay));
  if (!canonicalMuni || !cleanBrgy || SUB_LOCALITY_PREFIX_REGEX.test(cleanBrgy)) return;

  const normBrgy = normalizeLookupKey(cleanBrgy);
  const normMuni = normalizeLookupKey(canonicalMuni);
  const entry = { barangay: cleanBrgy, municipality: canonicalMuni };

  exactMap.set(`${normBrgy}::${normMuni}`, entry);

  let muniVariants = byBarangayCount.get(normBrgy);
  if (!muniVariants) {
    muniVariants = new Map();
    byBarangayCount.set(normBrgy, muniVariants);
  }
  muniVariants.set(normMuni, entry);

  let muniBrgys = byMuniSet.get(canonicalMuni);
  if (!muniBrgys) {
    muniBrgys = new Map();
    byMuniSet.set(canonicalMuni, muniBrgys);
  }
  muniBrgys.set(normBrgy, cleanBrgy);
}

export function buildBarangayRegistryIndex(barangaysList: BarangayItem[]): BarangayRegistryIndex {
  const exactMap = new Map<string, { barangay: string; municipality: string }>();
  const byBarangayCount = new Map<string, Map<string, { barangay: string; municipality: string }>>();
  const byMuniSet = new Map<string, Map<string, string>>();

  for (const [brgy, muni] of BUILTIN_DEFAULT_BARANGAYS) {
    addRegistryEntry(exactMap, byBarangayCount, byMuniSet, brgy, muni);
  }

  for (const item of barangaysList) {
    const rawMuni = item.municipality?.trim() || '';
    const rawName = item.name?.trim() || '';
    if (!rawName) continue;
    if (SITE_CODE_PREFIX_REGEX.test(rawName)) continue;
    if (IGNORED_REGISTRY_MUNICIPALITIES.has(rawMuni.toLowerCase())) continue;

    const cleanedName = stripProvinceSuffixes(rawName);
    const parts = cleanedName
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !PROVINCE_ONLY_REGEX.test(s));

    let municipality = normalizeMunicipality(rawMuni);
    if (!municipality && parts.length > 1) {
      municipality = normalizeMunicipality(parts[parts.length - 1]);
    }
    if (!municipality) continue;

    // Choose non-sitio, non-municipality segment as barangay
    const candidateParts = parts.filter((p) => normalizeMunicipality(p) === null);
    const brgyCandidate =
      candidateParts.find((p) => BRGY_PREFIX_REGEX.test(p)) ??
      candidateParts.find((p) => !SUB_LOCALITY_PREFIX_REGEX.test(p)) ??
      candidateParts[candidateParts.length - 1];

    if (brgyCandidate) {
      addRegistryEntry(exactMap, byBarangayCount, byMuniSet, brgyCandidate, municipality);
    }
  }

  const byBarangayOnly = new Map<string, { barangay: string; municipality: string }>();
  for (const [normBrgy, muniMap] of byBarangayCount.entries()) {
    if (muniMap.size === 1) {
      const only = muniMap.values().next().value;
      if (only) {
        byBarangayOnly.set(normBrgy, only);
      }
    }
  }

  const barangaysByMunicipality = new Map<string, Array<{ norm: string; canonical: string }>>();
  for (const [muni, brgyMap] of byMuniSet.entries()) {
    const list = Array.from(brgyMap.entries())
      .map(([norm, canonical]) => ({ norm, canonical }))
      .sort((a, b) => b.norm.length - a.norm.length);
    barangaysByMunicipality.set(muni, list);
  }

  return {
    exactMap,
    byBarangayOnly,
    barangaysByMunicipality,
  };
}

function splitTrailingMunicipality(segment: string): { prefix: string; municipality: string } | null {
  const cleaned = segment.trim();
  for (const [pattern, canonical] of MUNICIPALITY_SUFFIX_PATTERNS) {
    const match = cleaned.match(pattern);
    if (match && match.index !== undefined && match.index > 0) {
      const prefix = cleaned.slice(0, match.index).trim().replace(/,+$/, '').trim();
      if (prefix) {
        return { prefix, municipality: canonical };
      }
    }
  }
  return null;
}

function expandInlineBarangaySegments(segments: string[]): string[] {
  const out: string[] = [];
  for (const seg of segments) {
    const inlineMatch = seg.match(/\b(brgy\.?|barangay|bgy\.?)\s+(.+)$/i);
    if (inlineMatch && inlineMatch.index !== undefined && inlineMatch.index > 0) {
      const before = seg.slice(0, inlineMatch.index).trim().replace(/,+$/, '').trim();
      const brgyPart = seg.slice(inlineMatch.index).trim();
      if (before) out.push(before);
      if (brgyPart) out.push(brgyPart);
    } else {
      out.push(seg);
    }
  }
  return out;
}

export function extractAccountLocation(
  rawAddress: string | null | undefined,
  index: BarangayRegistryIndex
): ParsedAccountLocation {
  const raw = rawAddress?.trim() ?? '';
  if (!raw || raw === '—' || raw === '-') {
    return {
      key: 'unassigned::unassigned',
      barangay: 'Unassigned',
      municipality: 'Unassigned',
      label: 'Unassigned',
    };
  }

  const withoutProvince = stripProvinceSuffixes(raw);
  let segments = withoutProvince
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !PROVINCE_ONLY_REGEX.test(s));

  segments = expandInlineBarangaySegments(segments);

  let municipality: string | null = null;
  if (segments.length > 0) {
    const lastSeg = segments[segments.length - 1];
    const directMuni = normalizeMunicipality(lastSeg);
    if (directMuni) {
      municipality = directMuni;
      segments = segments.slice(0, -1);
    } else {
      const splitMuni = splitTrailingMunicipality(lastSeg);
      if (splitMuni) {
        municipality = splitMuni.municipality;
        segments = [...segments.slice(0, -1), splitMuni.prefix];
      }
    }
  }

  // Re-expand in case splitting off municipality left an inline BRGY. prefix
  segments = expandInlineBarangaySegments(segments);

  // Pick barangay segment:
  // 1) Rightmost segment explicitly prefixed with BRGY. / BARANGAY / BGY.
  // 2) Rightmost segment not prefixed with SITIO / PUROK / PRK / ZONE / BLK
  // 3) Trailing known barangay inside a SITIO/PUROK segment when municipality is known
  let barangayRaw = '';
  for (let i = segments.length - 1; i >= 0; i--) {
    if (BRGY_PREFIX_REGEX.test(segments[i])) {
      barangayRaw = stripBarangayPrefix(segments[i]);
      break;
    }
  }

  if (!barangayRaw) {
    for (let i = segments.length - 1; i >= 0; i--) {
      if (!SUB_LOCALITY_PREFIX_REGEX.test(segments[i])) {
        barangayRaw = stripBarangayPrefix(segments[i]);
        break;
      }
    }
  }

  if (!barangayRaw && segments.length > 0) {
    const lastRemaining = segments[segments.length - 1];
    if (municipality) {
      const knownInMuni = index.barangaysByMunicipality.get(municipality) ?? [];
      const normSeg = normalizeLookupKey(lastRemaining);
      const matched = knownInMuni.find(
        (b) => normSeg === b.norm || normSeg.endsWith(` ${b.norm}`)
      );
      if (matched) {
        barangayRaw = matched.canonical;
      }
    }
    if (!barangayRaw) {
      barangayRaw = stripBarangayPrefix(lastRemaining);
    }
  }

  let barangay = barangayRaw ? toCleanTitleCase(barangayRaw) : 'Unassigned';

  if (barangay !== 'Unassigned') {
    const normBrgy = normalizeLookupKey(barangay);
    if (municipality) {
      const exact = index.exactMap.get(`${normBrgy}::${normalizeLookupKey(municipality)}`);
      if (exact) {
        barangay = exact.barangay;
        municipality = exact.municipality;
      }
    } else {
      const uniqueMatch = index.byBarangayOnly.get(normBrgy);
      if (uniqueMatch) {
        barangay = uniqueMatch.barangay;
        municipality = uniqueMatch.municipality;
      }
    }
  }

  const finalMuni = municipality || 'Unassigned';
  const key = `${barangay.toLowerCase()}::${finalMuni.toLowerCase()}`;
  const label =
    barangay === 'Unassigned' && finalMuni === 'Unassigned'
      ? 'Unassigned'
      : finalMuni === 'Unassigned'
        ? barangay
        : `${barangay}, ${finalMuni}`;

  return {
    key,
    barangay,
    municipality: finalMuni,
    label,
  };
}

export function aggregateLocationSummaries(
  items: Array<{ record: AccountStatusRecord; location: ParsedAccountLocation }>
): AccountLocationSummary[] {
  const byKey = new Map<string, AccountLocationSummary>();

  for (const { record, location } of items) {
    let summary = byKey.get(location.key);
    if (!summary) {
      summary = {
        key: location.key,
        barangay: location.barangay,
        municipality: location.municipality,
        label: location.label,
        total: 0,
        active: 0,
        expired: 0,
        dormant: 0,
        neverLoaded: 0,
        activeSharePct: 0,
      };
      byKey.set(location.key, summary);
    }

    summary.total += 1;
    if (record.AccountStatus === 'ACTIVE') summary.active += 1;
    else if (record.AccountStatus === 'EXPIRED') summary.expired += 1;
    else if (record.AccountStatus === 'DORMANT') summary.dormant += 1;
    else if (record.AccountStatus === 'NEVER LOADED') summary.neverLoaded += 1;
  }

  const result = Array.from(byKey.values());
  for (const row of result) {
    row.activeSharePct = row.total > 0 ? (row.active / row.total) * 100 : 0;
  }
  return result;
}
