import { ASTROLOGY_VERSION, type AstrologyCalculation, type PlanetName, type VargaChart } from "./contracts";
import { d1Links } from "./d1-links";
import { walkPeriods } from "./dasha-interval";
import { validVersionedResult } from "./validate-result";

export const CHARA_METHOD = "chara-kn-rao-d1-lahiri-365.24219-two-levels-v1";
export const CHARA_YEAR_DAYS = 365.24219;
const YEAR = Math.round(CHARA_YEAR_DAYS * 86_400_000);
const mod = (x: number) => (x % 12 + 12) % 12;

// K.N. Rao, chapters 3 and 4. Order uses the ninth sign, years use the sign itself.
const countDirection = (sign: number) => sign % 6 < 3 ? 1 : -1;
const orderDirection = (sign: number) => countDirection(mod(sign + 8));

function resolve(sign: number, primary: PlanetName, chart: VargaChart) {
  function candidate(name: PlanetName) {
    const p = chart.planets.find(b => b.name === name)!;
    return { name, sign: p.sign, degree: p.longitude - p.sign * 30,
      companions: chart.planets.filter(b => b.sign === p.sign && b.name !== name).map(b => b.name) };
  }
  const a = candidate(primary);
  const b = sign === 7 ? candidate("Ketu") : sign === 10 ? candidate("Rahu") : null;
  const candidates = b ? [a, b] : [a];
  if (!b) return { candidates, target: a.sign, rule: "single" } as const;
  // A shared destination is sufficient even when neither planet can win a tie.
  if (a.sign === b.sign) return { candidates, target: a.sign, rule: "together" } as const;
  if (a.sign === sign || b.sign === sign) {
    return { candidates, target: a.sign === sign ? b.sign : a.sign, rule: "away" } as const;
  }
  const more = a.companions.length - b.companions.length;
  if (more) return { candidates, target: more > 0 ? a.sign : b.sign, rule: "companions" } as const;
  // Ordinary degrees even for nodes. Do not reuse the reverse ranking of chara karakas.
  if (Math.abs(a.degree - b.degree) <= 1e-10) return { candidates, target: null, rule: "tie" } as const;
  return { candidates, target: a.degree > b.degree ? a.sign : b.sign, rule: "degrees" } as const;
}

export function charaCycle(d1: VargaChart) {
  const links = d1Links(d1);
  if (!links) return null;
  const { rising, houses } = links;
  const direction = orderDirection(rising);
  const rows = Array.from({ length: 12 }, (_, i) => {
    const sign = mod(rising + i * direction), count = countDirection(sign);
    const primary = houses.find(h => h.sign === sign)!.lord.name;
    const choice = resolve(sign, primary, d1);
    const years = choice.target === null ? null : mod((choice.target - sign) * count) || 12;
    return { sign, count, years, ...choice };
  });
  return { rising, direction, rows };
}

export type CharaPeriod = {
  system: "chara"; sign: number; level: 0 | 1; start: string; end: string; ref: string;
};

function period(sign: number, level: 0 | 1, from: number, to: number): CharaPeriod {
  const start = new Date(from).toISOString();
  return { system: "chara", sign, level, start, end: new Date(to).toISOString(),
    ref: `workshop/chara/v1/${level}/${sign}/${start}` };
}

export function charaChildren(parent: CharaPeriod) {
  if (parent.level !== 0) return [];
  const direction = orderDirection(parent.sign);
  const start = Date.parse(parent.start), duration = Date.parse(parent.end) - start;
  const boundary = (i: number) => start + Math.round(duration * i / 12);
  return Array.from({ length: 12 }, (_, i) =>
    period(mod(parent.sign + (i + 1) * direction), 1, boundary(i), boundary(i + 1)));
}

export function charaDasha(chart: AstrologyCalculation) {
  const method = CHARA_METHOD;
  if (chart.version !== ASTROLOGY_VERSION) return { method, status: "requires-v6" } as const;
  const invalid = { method, status: "invalid" } as const;
  try {
    if (!Number.isFinite(Date.parse(chart.birth.utc)) || chart.birth.accuracy !== "exact" ||
        chart.settings.ayanamsha !== "Lahiri" || !["mean", "true"].includes(chart.birth.nodes) ||
        !validVersionedResult(chart, chart.birth)) return invalid;
  } catch { return invalid; }
  const cycle = charaCycle(chart.charts.D1);
  if (!cycle) return invalid;
  const basis = { method, ...cycle, nodes: chart.birth.nodes };
  const periods: CharaPeriod[] = [];
  let cursor = Date.parse(chart.birth.utc);
  for (let pass = 0; pass < 2; pass++) {
    for (const row of cycle.rows) {
      if (row.years === null) return { ...basis, status: "tie" } as const;
      const end = cursor + row.years * YEAR;
      periods.push(period(row.sign, 0, cursor, end));
      cursor = end;
    }
  }
  return { ...basis, status: "available", birth: chart.birth.utc, periods,
    cycleYears: (cursor - Date.parse(chart.birth.utc)) / (2 * YEAR) } as const;
}

export type CharaDasha = ReturnType<typeof charaDasha>;

export function charaInterval(analysis: CharaDasha, start: string, end: string) {
  return analysis.status === "available"
    ? walkPeriods(analysis.birth, start, end, analysis.periods, charaChildren, 2)
    : null;
}
