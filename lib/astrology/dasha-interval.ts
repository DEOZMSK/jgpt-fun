import { LEGACY_ASTROLOGY_VERSION, type AstrologyCalculation, type DashaPeriod, type DashaSystem } from "./contracts";
import { calculationPeriods, DASHA_LEVELS, DASHA_RULES, dashaChildren, dashaRef } from "./dasha";

type Span = Pick<DashaPeriod, "start" | "end" | "level" | "lord" | "ref">;
export type DashaSegment<P extends Span = DashaPeriod> = { start: string; end: string; path: P[]; changed: number[] };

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

export function dashaInterval(result: AstrologyCalculation, system: DashaSystem, start: string, end: string): DashaSegment[] | null {
  if (!result?.birth || (system !== "vimshottari" && system !== "yogini")) return null;
  const periods = roots(result, system);
  if (!periods) return null;
  const normalized = periods.map(p => ({ ...p, system, ref: dashaRef(p, system) }));
  return walkPeriods<DashaPeriod>(result.birth.utc, start, end, normalized, p => dashaChildren(p, system));
}

/** Traverse validated roots without changing the saved period format or selecting
 * a default system. Clip segment bounds only. Changes at one instant share a row. */
export function walkPeriods<P extends Span>(birth: string, start: string, end: string, periods: readonly P[],
  children: (p: P) => readonly P[]): DashaSegment<P>[] | null {
  const from = instant(start), to = instant(end);
  if (!(from >= instant(birth) && from < to) || to - from > 370 * day) return null;
  const segments: DashaSegment<P>[] = [];
  let at = from;
  while (at < to) {
    const cursor = new Date(at).toISOString();
    const path: P[] = [], changed: number[] = [];
    const previous = segments.at(-1);
    let level = periods;
    for (let i = 0; i < DASHA_LEVELS.length; i++) {
      const p = level.find(item => Date.parse(item.start) <= at && at < Date.parse(item.end));
      if (!p?.ref || p.level !== i) return null;
      path.push(p);
      if (previous && previous.path[i].ref !== p.ref) changed.push(i);
      if (i + 1 < DASHA_LEVELS.length) level = children(p);
    }
    const next = Math.min(to, Date.parse(path[path.length - 1].end));
    if (!(next > at)) return null;
    segments.push({ start: cursor, end: new Date(next).toISOString(), path, changed });
    at = next;
  }
  return segments;
}
