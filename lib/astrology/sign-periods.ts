import { ASTROLOGY_VERSION, type AstrologyCalculation } from "./contracts";
import { validVersionedResult } from "./validate-result";

export const SIGN_YEAR_DAYS = 365.24219;
const YEAR = Math.round(SIGN_YEAR_DAYS * 86_400_000);
type System = "chara" | "navamsha";
export type SignPeriod<S extends System = System> = {
  system: S; sign: number; level: 0 | 1; start: string; end: string; ref: string;
};

export function signChartIssue(chart: AstrologyCalculation) {
  if (chart.version !== ASTROLOGY_VERSION) return "requires-v6" as const;
  try {
    if (Number.isFinite(Date.parse(chart.birth.utc)) && chart.birth.accuracy === "exact" &&
        chart.settings.ayanamsha === "Lahiri" && ["mean", "true"].includes(chart.birth.nodes) &&
        validVersionedResult(chart, chart.birth)) return null;
  } catch { /* Malformed snapshots cannot support a timeline. */ }
  return "invalid" as const;
}

function period<S extends System>(system: S, sign: number, level: 0 | 1, from: number, to: number): SignPeriod<S> {
  const start = new Date(from).toISOString();
  return { system, sign, level, start, end: new Date(to).toISOString(),
    ref: `workshop/${system}/v1/${level}/${sign}/${start}` };
}

// Both workshop profiles expose two cycles. A partial cycle has no usable timeline.
export function signTimeline<S extends System>(system: S, birth: string, rows: { sign: number; years: number | null }[]) {
  const periods: SignPeriod<S>[] = [];
  let cursor = Date.parse(birth);
  for (let pass = 0; pass < 2; pass++) {
    for (const row of rows) {
      if (row.years === null) return null;
      const end = cursor + row.years * YEAR;
      periods.push(period(system, row.sign, 0, cursor, end));
      cursor = end;
    }
  }
  return { birth, periods, cycleYears: (cursor - Date.parse(birth)) / (2 * YEAR) };
}

export function signChildren<S extends System>(parent: SignPeriod<S>, offset: 0 | 1, direction: 1 | -1) {
  if (parent.level !== 0) return [];
  const start = Date.parse(parent.start), duration = Date.parse(parent.end) - start;
  const boundary = (i: number) => start + Math.round(duration * i / 12);
  return Array.from({ length: 12 }, (_, i) =>
    period(parent.system, (parent.sign + (i + offset) * direction + 12) % 12, 1, boundary(i), boundary(i + 1)));
}
