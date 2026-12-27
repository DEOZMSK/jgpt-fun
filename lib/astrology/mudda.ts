import { AstrologyInputError, NAKSHATRAS } from "./contracts";
import { DASHA_RULES } from "./dasha";
import type { MunthaYears } from "./muntha";
import { solarOverlap, type Bounds } from "./varshaphala";

export const MUDDA_METHOD = "mudda-lahiri-natal-moon-solar-arc-v1";
const { lords, years, cycleYears } = DASHA_RULES.vimshottari;
const DAY = 86_400_000;
type Lord = typeof lords[number];
export type MuddaInput = { sun: number; first: number; elapsed: number; returns: string[] };
export type MuddaResult = { method: typeof MUDDA_METHOD; engineVersion: string; input: MuddaInput; ends: number[][] };
export type MuddaPart = Bounds & { major: Lord; sub: Lord };
export type MuddaPeriod = Bounds & { lord: Lord; parts: MuddaPart[] };

export function muddaSeed(moon: number, completed: number) {
  if (!Number.isFinite(moon) || moon < 0 || moon >= 360 || !Number.isSafeInteger(completed) || completed < 0) {
    throw new RangeError("Invalid Mudda basis");
  }
  // The D1 Moon is already normalized. A mansion spans exactly 40/3 degrees.
  const position = moon * 3 / 40;
  const index = Math.floor(position);
  const first = (index + completed % 9) % 9;
  const elapsed = position - index;
  return { star: NAKSHATRAS[index], natal: lords[index % 9], first, elapsed, opening: lords[first],
    balance: (1 - elapsed) * years[first] * 3 };
}

export function muddaInput(data: MunthaYears): MuddaInput {
  const { first, elapsed } = muddaSeed(data.natalMoon,data.rows[0].muntha.completed);
  return { sun:data.annual.input.sun, first, elapsed,
    returns:[data.rows[0].year.start,...data.rows.map(r => r.year.end)] };
}

export function normalizeMuddaInput(raw: unknown): MuddaInput {
  const invalid = () => new AstrologyInputError("invalid_mudda","Check the annual boundaries and Mudda basis.");
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).length !== 4) throw invalid();
  const { sun, first, elapsed, returns } = raw as MuddaInput;
  if (!Number.isFinite(sun) || sun < 0 || sun >= 360 || !Number.isInteger(first) || first < 0 || first > 8 ||
      !Number.isFinite(elapsed) || elapsed < 0 || elapsed >= 1 || !Array.isArray(returns) ||
      (returns.length !== 2 && returns.length !== 3)) throw invalid();
  for (const [i,s] of returns.entries()) {
    if (typeof s !== "string" || s.length !== 24 || !Number.isFinite(Date.parse(s)) || new Date(s).toISOString() !== s ||
        s < "1898-12-30T00:00:00.000Z" || s > "2102-01-02T00:00:00.000Z") throw invalid();
    const duration = i && (Date.parse(s) - Date.parse(returns[i-1])) / DAY;
    if (i && (duration < 365 || duration > 366)) throw invalid();
  }
  return { sun, first, elapsed, returns:[...returns] };
}

// Rao §30.3. Build a full parent before clipping its children. The opening
// lord's elapsed portion closes the cycle with the original subperiod phase.
export function muddaArcs(input: MuddaInput, yearIndex: number) {
  const first = (input.first + yearIndex) % 9;
  const arcs: { major: Lord; sub: Lord; end: number }[] = [];
  const span = 360 * cycleYears;
  let cursor = -input.elapsed * years[first] * 3 * cycleYears;
  for (let i = 0; i <= 9; i++) {
    const md = (first + i) % 9;
    for (let j = 0; j < 9; j++) {
      const ad = (md + j) % 9;
      cursor += years[md] * 3 * years[ad];
      if (cursor <= 1e-9) continue;
      const last = cursor >= span - 1e-9;
      arcs.push({ major: lords[md], sub: lords[ad], end: last ? 360 : cursor / cycleYears });
      if (last) return arcs;
    }
  }
  throw new RangeError("Incomplete Mudda cycle");
}

/** Bind the server times to locally reconstructed, ordered MD/AD arcs. */
export function readMudda(data: MunthaYears, raw: unknown): MuddaPeriod[][] | null {
  const expected = muddaInput(data);
  const response = raw as Partial<MuddaResult> | null;
  if (response?.method !== MUDDA_METHOD || response.engineVersion !== data.annual.engineVersion ||
      !Array.isArray(response.ends) || response.ends.length !== data.rows.length) return null;
  let echoed;
  try { echoed = normalizeMuddaInput(response.input); }
  catch { return null; }
  if (echoed.sun !== expected.sun || echoed.first !== expected.first || echoed.elapsed !== expected.elapsed ||
      echoed.returns.length !== expected.returns.length || echoed.returns.some((s,i) => s !== expected.returns[i])) return null;
  const result: MuddaPeriod[][] = [];
  for (const [i,{year}] of data.rows.entries()) {
    const arcs = muddaArcs(expected,i), ends = response.ends[i];
    if (!Array.isArray(ends) || ends.length !== arcs.length || ends.at(-1) !== Date.parse(year.end)) return null;
    const periods: MuddaPeriod[] = [];
    let start = year.start;
    for (const [j,arc] of arcs.entries()) {
      const ms = ends[j];
      if (!Number.isSafeInteger(ms)) return null;
      const duration = ms - Date.parse(start);
      const delta = arc.end - (arcs[j-1]?.end ?? 0);
      // Conservative apparent solar speed limits with grid rounding at both ends.
      if (duration < 0 || duration < delta * DAY / 1.1 - 2 ||
          duration > delta * DAY / 0.9 + 2) return null;
      if (!duration) continue;
      const end = new Date(ms).toISOString();
      const part = { start, end, major: arc.major, sub: arc.sub };
      const parent = periods.at(-1);
      if (parent?.lord === arc.major) {
        parent.parts.push(part);
        parent.end = end;
      } else periods.push({ lord: arc.major, start, end, parts:[part] });
      start = end;
    }
    if (start !== year.end) return null;
    result.push(periods);
  }
  return result;
}

export function muddaAt(periods: MuddaPeriod[], utc: string) {
  const parent = periods.find(p => p.start <= utc && utc < p.end);
  return parent?.parts.find(p => p.start <= utc && utc < p.end);
}

export function muddaSlice(periods: MuddaPeriod[], bounds: Bounds): MuddaPart[] {
  return periods.flatMap(period => period.parts.flatMap(part => {
    const overlap = solarOverlap(part,bounds);
    return overlap ? [{ ...part, ...overlap }] : [];
  }));
}
