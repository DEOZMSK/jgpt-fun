import type { PlanetName } from "./contracts";
import { solarOverlap, type Bounds } from "./varshaphala";

export type AnnualLord = PlanetName | "Lagna";
export type AnnualPart<L extends AnnualLord = AnnualLord> = Bounds & { major: L; sub: L };
export type AnnualPeriod<L extends AnnualLord = AnnualLord> = Bounds & { lord: L; parts: AnnualPart<L>[] };

export function annualAt<L extends AnnualLord>(periods: AnnualPeriod<L>[], utc: string) {
  const parent = periods.find(p => p.start <= utc && utc < p.end);
  return parent?.parts.find(p => p.start <= utc && utc < p.end);
}

export function annualSlice<L extends AnnualLord>(periods: AnnualPeriod<L>[], bounds: Bounds): AnnualPart<L>[] {
  return periods.flatMap(period => period.parts.flatMap(part => {
    const overlap = solarOverlap(part,bounds);
    return overlap ? [{ ...part, ...overlap }] : [];
  }));
}

// Keep same-level matches distinct from a planet appearing at different levels.
// Lagna is a point in its own right and never aliases its sign ruler.
export function compareLords(a: AnnualPart, b: AnnualPart) {
  const major = a.major === b.major;
  const sub = a.sub === b.sub;
  const shared = [...new Set([a.major,a.sub])].filter(lord => lord === b.major || lord === b.sub);
  return { major, sub, both: major && sub, shared };
}

/** Intersect two timelines in UTC. Reject partial coverage instead of counting
 * missing time as disagreement. Results are durations, not statistical scores. */
export function compareAnnualPeriods(a: AnnualPeriod[], b: AnnualPeriod[], bounds: Bounds) {
  const left = annualSlice(a,bounds), right = annualSlice(b,bounds);
  const total = Date.parse(bounds.end) - Date.parse(bounds.start);
  const complete = (parts: AnnualPart[]) => parts.at(-1)?.end === bounds.end &&
    parts.every((p,i) => p.start < p.end && p.start === (i ? parts[i-1].end : bounds.start));
  if (!(total > 0) || !complete(left) || !complete(right)) return null;
  const segments = [];
  let major = 0, sub = 0, both = 0, shared = 0;
  for (let i=0, j=0; i<left.length && j<right.length;) {
    const x = left[i], y = right[j];
    const overlap = solarOverlap(x,y);
    if (!overlap) return null;
    const match = compareLords(x,y);
    const ms = Date.parse(overlap.end) - Date.parse(overlap.start);
    if (!(ms > 0)) return null;
    if (match.major) major += ms;
    if (match.sub) sub += ms;
    if (match.both) both += ms;
    if (match.shared.length) shared += ms;
    segments.push({ ...overlap, left:x, right:y, match });
    if (x.end <= y.end) i++;
    if (y.end <= x.end) j++;
  }
  return { total, major, sub, both, shared, segments };
}
