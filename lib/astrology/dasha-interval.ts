import { LEGACY_ASTROLOGY_VERSION, type AstrologyCalculation, type DashaPeriod, type DashaSystem } from "./contracts";
import { calculationPeriods, DASHA_LEVELS, DASHA_RULES, dashaChildren, dashaRef, periodAt } from "./dasha";

export type DashaSegment = { start: string; end: string; path: DashaPeriod[]; changed: number[] };

const day = 86_400_000;
function instant(value: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return NaN;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 19) === value.slice(0, 19) ? ms : NaN;
}

// The existing document validator owns full chart validation. Refuse local gaps,
// overlaps and mixed period systems here, before following a branch of the tree.
function roots(result: AstrologyCalculation, system: DashaSystem): readonly DashaPeriod[] | null {
  const legacy = result.version === LEGACY_ASTROLOGY_VERSION;
  if (legacy && (system !== "vimshottari" || "dashas" in result)) return null;
  const timeline = legacy ? null : result.dashas?.[system];
  if (!legacy && (!timeline || timeline.system !== system || !timeline.method ||
    timeline.method !== result.profile?.methods?.[system])) return null;
  const periods = calculationPeriods(result, system);
  if (!Array.isArray(periods) || !periods.length || periods.length > 40) return null;
  const rules = DASHA_RULES[system];
  const year = timeline ? timeline.yearDays : 365.25;
  if (year !== 365.25 && year !== 365.24219) return null;
  let previous = -1, previousEnd = NaN;
  for (const p of periods) {
    if (!p || p.level !== 0 || ((!legacy || p.system != null) && p.system !== system) ||
        ((!legacy || p.ref != null) && p.ref !== dashaRef(p, system))) return null;
    const index = rules.lords.findIndex(lord => lord === p.lord);
    const from = instant(p.start), to = instant(p.end);
    if (index < 0 || !(to > from) || Math.abs(to - from - rules.years[index] * year * day) > 1 ||
        (previous >= 0 && (from !== previousEnd || index !== (previous + 1) % rules.lords.length))) return null;
    previous = index;
    previousEnd = to;
  }
  return periods;
}

/** Cover [start, end) exactly, or return null. Only segment bounds are clipped.
 * The initial path is a snapshot. Subsequent changes use zero-based period
 * identities, so simultaneous parent and child changes yield one transition. */
export function dashaInterval(result: AstrologyCalculation, system: DashaSystem, start: string, end: string): DashaSegment[] | null {
  const from = instant(start), to = instant(end);
  if (!result?.birth || (system !== "vimshottari" && system !== "yogini") ||
      !(from >= instant(result.birth.utc) && from < to) || to - from > 370 * day) return null;
  const periods = roots(result, system);
  if (!periods) return null;

  const segments: DashaSegment[] = [];
  let at = from;
  while (at < to) {
    const cursor = new Date(at).toISOString();
    const path: DashaPeriod[] = [], changed: number[] = [];
    const previous = segments.at(-1);
    let level = periods;
    for (let i = 0; i < DASHA_LEVELS.length; i++) {
      const p = periodAt(level, cursor);
      if (!p) return null;
      const ref = dashaRef(p, system);
      path.push({ ...p, system, ref });
      if (previous && previous.path[i].ref !== ref) changed.push(i);
      if (i + 1 < DASHA_LEVELS.length) level = dashaChildren(p, system);
    }
    const next = Math.min(to, Date.parse(path[path.length - 1].end));
    if (!(next > at)) return null;
    segments.push({ start: cursor, end: new Date(next).toISOString(), path, changed });
    at = next;
  }
  return segments;
}
