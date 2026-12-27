import type { AstrologyCalculation, VargaChart } from "./contracts";
import { signLord } from "./d1-links";
import { walkPeriods } from "./dasha-interval";
import { bhavaArudhas, emptyArudhaSelection } from "./karakas-arudhas";
import { signChartIssue, signChildren, signTimeline, type SignPeriod } from "./sign-periods";
import { VARGA_METHODS } from "./varga-methods";

export const NAVAMSHA_METHOD = "navamsha-d9-seven-lords-lahiri-365.24219-two-levels-v1";
export type NavamshaPeriod = SignPeriod<"navamsha">;

// D9-only profile. Sign indices are zero-based. Only the years count backwards
// in even signs. Both period orders always advance in zodiacal order.
export function navamshaCycle(d9: VargaChart) {
  if (d9?.method !== VARGA_METHODS.D9) return null;
  // Reuse the workshop's full position validation. Co-lord choices affect
  // the contextual arudhas only and are never used to determine years.
  let arudhas;
  try { arudhas = bhavaArudhas(d9, { ...emptyArudhaSelection(), varga: "D9" }).rows; }
  catch { return null; }
  const planets = d9.planets;
  const rising = Math.floor(d9.ascendant / 30);
  const first = rising % 2 === 0 ? rising : (rising + 6) % 12;
  const rows = Array.from({ length: 12 }, (_, i) => {
    const sign = (first + i) % 12;
    const count = sign % 2 === 0 ? 1 : -1;
    const lord = signLord(sign);
    const target = planets.find(p => p.name === lord)!.sign;
    const steps = ((target - sign) * count + 12) % 12;
    return { sign, count, lord, target, years: steps === 0 ? 12 : steps + 1 };
  });
  return { rising, first, rows, planets, arudhas };
}

export function navamshaChildren(parent: NavamshaPeriod) {
  return signChildren(parent, 0, 1);
}

export function navamshaDasha(chart: AstrologyCalculation) {
  const method = NAVAMSHA_METHOD;
  const issue = signChartIssue(chart);
  if (issue) return { method, status: issue } as const;
  const d9 = chart.charts.D9;
  const cycle = navamshaCycle(d9);
  const timeline = cycle && signTimeline("navamsha", chart.birth.utc, cycle.rows);
  if (!cycle || !timeline) return { method, status: "invalid" } as const;
  return { method, status: "available", ...cycle, ...timeline } as const;
}

export type NavamshaDasha = ReturnType<typeof navamshaDasha>;

export function navamshaInterval(analysis: NavamshaDasha, start: string, end: string) {
  return analysis.status === "available"
    ? walkPeriods(analysis.birth, start, end, analysis.periods, navamshaChildren, 2)
    : null;
}
