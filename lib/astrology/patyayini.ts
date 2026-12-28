import type { AnnualPeriod } from "./annual-dasha";
import { CLASSICAL, type Lord } from "./d1-links";
import type { SolarYear } from "./varshaphala";

export const PATYAYINI_METHOD = "patyayini-lahiri-return-interval-v1";
export const RAO_YEAR_DAYS = 365.2425;
const DAY = 86_400_000;
type Ruler = Lord | "Lagna";
type Weight = { lord: Ruler; degrees: number; gap: number; share: number };

// Rao §30.2, table 75. At each level round cumulative boundaries only.
// Every subdivision keeps the same weights and rotates to its parent's ruler.
function timeline(weights: Weight[], start: number, duration: number) {
  const result: AnnualPeriod<Ruler>[] = [];
  const stamp = (fraction: number) => new Date(start + Math.round(duration * fraction)).toISOString();
  const max = weights[weights.length-1].degrees;
  const active = weights.filter(w => w.gap > 0);
  let from = 0;
  for (const [i,w] of active.entries()) {
    const to = w.degrees / max;
    const parent: AnnualPeriod<Ruler> = { lord:w.lord, start:stamp(from), end:stamp(to), parts:[] };
    let cursor = parent.start, sum = 0;
    for (let j=0; j<active.length; j++) {
      const child = active[(i+j)%active.length];
      sum += child.share;
      const end = j === active.length-1 ? parent.end : stamp(from + (to-from) * sum);
      if (cursor < end) parent.parts.push({ start:cursor, end, major:w.lord, sub:child.lord });
      cursor = end;
    }
    if (parent.start < parent.end) result.push(parent);
    from = to;
  }
  return result;
}

/** Takes a verified annual chart. Nodes and the natal chart play no role. */
export function patyayini(year: SolarYear) {
  const start = Date.parse(year.start), duration = Date.parse(year.end)-start;
  const angle = (n: number) => Number.isFinite(n) && n >= 0 && n < 360;
  if (!(duration >= 365*DAY && duration <= 366*DAY) || !angle(year.ascendant) || !Array.isArray(year.planets)) {
    return { issue:"invalid-chart" } as const;
  }
  const points: {lord: Ruler; degrees:number}[] = [{lord:"Lagna",degrees:year.ascendant%30}];
  for (const lord of CLASSICAL) {
    const found = year.planets.filter(p=>p.name===lord);
    if (found.length !== 1 || !angle(found[0].longitude)) return { issue:"invalid-chart" } as const;
    points.push({lord,degrees:found[0].longitude%30});
  }
  points.sort((a,b)=>a.degrees-b.degrees);
  const max = points[points.length-1].degrees;
  for (let i=1; i<points.length; i++) {
    // Ignore only floating-point noise from reducing longitudes in different signs.
    if (points[i].degrees-points[i-1].degrees <= 2*Number.EPSILON*360) {
      return { issue:"tied-degrees", tied:[points[i-1].lord,points[i].lord] } as const;
    }
  }
  const weights = points.map(({lord,degrees},i) => {
    const gap = degrees - (i ? points[i-1].degrees : 0);
    return { lord, degrees, gap, share:gap/max };
  });
  // The workshop spans the exact return year. Keep the textbook's fixed-year
  // clock separate for verification and never extend it into a new solar year.
  const referenceMs = RAO_YEAR_DAYS * DAY;
  return {
    issue:null, method:PATYAYINI_METHOD, weights, periods:timeline(weights,start,duration),
    reference:timeline(weights,start,referenceMs), driftMs:duration-referenceMs,
  } as const;
}
export type Patyayini = ReturnType<typeof patyayini>;
