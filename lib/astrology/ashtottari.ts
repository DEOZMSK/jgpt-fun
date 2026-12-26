import { ASTROLOGY_VERSION, type AstrologyCalculation, type CurrentAstrologyCalculation, type DashaPeriod } from "./contracts";
import { d1Links } from "./d1-links";
import { walkPeriods } from "./dasha-interval";
import { transitHouse } from "./transit-contract";
import { validVersionedResult } from "./validate-result";

export const ASHTOTTARI_METHOD = "ashtottari-rao39-rahu-pushya-v6-next-365.24219-v1";
export const ASHTOTTARI_YEAR_DAYS = 365.24219;
const YEAR = Math.round(ASHTOTTARI_YEAR_DAYS * 86_400_000);
const CYCLE = 108;

// P.V.R. Narasimha Rao, Vedic Astrology, ch. 17, table 39. Exact arc
// endpoints in thirds of a degree. Saturn spans 40°, Rahu crosses Aries.
const arcs = [
  { lord: "Sun",     years: 6,  from: 200,  to: 360 },
  { lord: "Moon",    years: 15, from: 360,  to: 480 },
  { lord: "Mars",    years: 8,  from: 480,  to: 640 },
  { lord: "Mercury", years: 17, from: 640,  to: 760 },
  { lord: "Saturn",  years: 10, from: 760,  to: 880 },
  { lord: "Jupiter", years: 19, from: 880,  to: 1000 },
  { lord: "Rahu",    years: 12, from: 1000, to: 1160 },
  { lord: "Venus",   years: 21, from: 80,   to: 200 },
] as const;

export type AshtottariPeriod = Omit<DashaPeriod, "system" | "ref" | "lord"> & {
  system: "ashtottari"; ref: string; lord: typeof arcs[number]["lord"];
};

export function ashtottariSeed(longitude: number) {
  if (!Number.isFinite(longitude) || longitude < 0 || longitude >= 360) throw new RangeError("Invalid Moon");
  const x = longitude < 80 / 3 ? longitude + 360 : longitude;
  const index = arcs.findIndex(a => x >= a.from / 3 && x < a.to / 3);
  const arc = arcs[index];
  const elapsed = (x - arc.from / 3) / ((arc.to - arc.from) / 3);
  // Keep the last representable instant on the old side of a boundary.
  const elapsedMs = Math.min(arc.years * YEAR - 1, Math.round(elapsed * arc.years * YEAR));
  return { index, lord: arc.lord, startDegree: arc.from / 3, endDegree: (arc.to % 1080) / 3,
    elapsedMs, remainingMs: arc.years * YEAR - elapsedMs, remainingYears: (arc.years * YEAR - elapsedMs) / YEAR };
}

export function rahuCondition(rising: number, lordSign: number, rahu: number) {
  if (![rising, lordSign, rahu].every(n => Number.isInteger(n) && n >= 0 && n < 12)) throw new RangeError("Invalid sign");
  const fromLagna = transitHouse(rahu, rising), fromLord = transitHouse(rahu, lordSign);
  const reason = fromLagna === 1 ? "in-lagna" : [1,4,5,7,9,10].includes(fromLord) ? "eligible" : "outside";
  return { rising, lordSign, rahu, fromLagna, fromLord, reason } as const;
}

// Report the alternative rule separately. Never use it as a fallback or a vote.
function lightCondition(chart: CurrentAstrologyCalculation) {
  const { vara, solarEvents, intervals } = chart.panchangaDetails;
  if (vara.status !== "available") return null;
  const sets = solarEvents.filter(e => e.kind === "sunset" && e.at.jd > vara.start.jd && e.at.jd < vara.end.jd);
  if (sets.length !== 1) return null;
  const day = chart.time.jdUT1 < sets[0].at.jd;
  const waxing = intervals.tithi.index < 15;
  return { day, waxing, matches: day !== waxing };
}

function period(index: number, level: number, from: number, to: number): AshtottariPeriod {
  const start = new Date(from).toISOString(), lord = arcs[index].lord;
  return { system: "ashtottari", level, lord, start, end: new Date(to).toISOString(),
    ref: `workshop/ashtottari/v1/${level}/${lord}/${start}` };
}

// §17.2.2: the next lord opens the antardashas. Repeating the rule below
// level 2 is an explicit research convention, pending reference verification.
export function ashtottariChildren(parent: AshtottariPeriod): AshtottariPeriod[] {
  const index = arcs.findIndex(a => a.lord === parent.lord);
  const start = Date.parse(parent.start), end = Date.parse(parent.end);
  if (parent.system !== "ashtottari" || index < 0 || ![0,1,2].includes(parent.level) || !(end > start)) return [];
  let weight = 0, left = start;
  return arcs.map((_, k) => {
    const i = (index + 1 + k) % arcs.length;
    weight += arcs[i].years;
    const right = start + Math.round((end - start) * weight / CYCLE);
    const child = period(i, parent.level + 1, left, right);
    left = right;
    return child;
  });
}

export function ashtottari(chart: AstrologyCalculation) {
  const method = ASHTOTTARI_METHOD;
  if (chart.version !== ASTROLOGY_VERSION) return { method, status: "requires-v6" } as const;
  // Reuse the saved-profile check. A malformed document must not acquire a
  // timeline by falling back to the D1 Moon, a different node or the device clock.
  try {
    if (!validVersionedResult(chart, chart.birth)) return { method, status: "invalid" } as const;
  } catch { return { method, status: "invalid" } as const; }
  const d1 = chart.charts.D1, links = d1Links(d1);
  const node = d1.planets.find(p => p.name === "Rahu");
  if (!links || !node || chart.settings.ayanamsha !== "Lahiri" || chart.birth.accuracy !== "exact" ||
      !["mean", "true"].includes(chart.birth.nodes)) return { method, status: "invalid" } as const;
  const gate = { ...rahuCondition(links.rising, links.paka.sign, node.sign), lord: links.paka.name, nodes: chart.birth.nodes };
  const light = lightCondition(chart);
  if (gate.reason !== "eligible") return { method, status: "excluded", gate, light } as const;

  const basis = chart.dashaBasis;
  const seed = ashtottariSeed(basis.longitude);
  const birth = Date.parse(chart.birth.utc);
  let cursor = birth - seed.elapsedMs;
  const periods: AshtottariPeriod[] = [];
  // Same minimum coverage as the existing owner timelines. Retain whole roots.
  for (let step = 0; cursor < birth + 120 * YEAR; step++) {
    const i = (seed.index + step) % arcs.length;
    const end = cursor + arcs[i].years * YEAR;
    periods.push(period(i, 0, cursor, end));
    cursor = end;
  }
  return { method, status: "applicable", gate, light, seed, birth: chart.birth.utc, basis, periods } as const;
}

export type Ashtottari = ReturnType<typeof ashtottari>;

export function ashtottariInterval(analysis: Ashtottari, start: string, end: string) {
  return analysis.status === "applicable"
    ? walkPeriods(analysis.birth, start, end, analysis.periods, ashtottariChildren)
    : null;
}
