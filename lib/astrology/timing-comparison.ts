import { DateTime, IANAZone } from "luxon";
import type { AstrologyCalculation, DashaPeriod, DashaSystem, PlanetName } from "./contracts";
import { ashtottari, ashtottariInterval, type AshtottariPeriod } from "./ashtottari";
import { charaDasha, charaInterval, type CharaPeriod } from "./chara-dasha";
import { rashiAspectSigns } from "./aspects";
import { d1Links } from "./d1-links";
import { nakshatraAt } from "./jyotish";
import { dashaInterval, type DashaSegment } from "./dasha-interval";
import type { questionTools } from "./question-tools";
import { transitHouse } from "./transit-contract";
import { motionAt, type Motion } from "./transit-events";
import { validYearTransits } from "./validate-year-transits";
import { type YearTransitInput, type YearTransitResult } from "./year-transit-contract";

export const TIMING_METHOD = "two-30-day-windows-six-months-v3";
export const SYSTEMS = ["vimshottari", "yogini"] as const;
export type TimingSystem = DashaSystem | "ashtottari";
type TimingSegment = DashaSegment<DashaPeriod | AshtottariPeriod>;
export class TimingError extends Error {
  constructor(readonly code: "zone" | "date" | "boundary" | "years" | "chart" | "coverage") { super(code); }
}

type Bounds = { start: string; end: string };
type State = { planet: PlanetName; sign: number; direction: Motion };

export function timingPlan(date: string, zone: string, nodes: YearTransitInput["nodes"]) {
  if (!zone || zone.length > 80 || !IANAZone.isValidZone(zone)) throw new TimingError("zone");
  if (nodes !== "mean" && nodes !== "true") throw new TimingError("chart");
  // Work in calendar dates first. Luxon otherwise normalizes a nonexistent midnight.
  const first = DateTime.fromISO(date, { zone: "UTC" });
  if (!first.isValid || first.toISODate() !== date) throw new TimingError("date");
  const later = first.plus({ months: 6 });
  function midnight(day: DateTime) {
    const local = DateTime.fromISO(day.toISODate()!, { zone });
    if (!local.isValid || local.toISODate() !== day.toISODate() || local.hour || local.minute ||
        local.second || local.getPossibleOffsets().length !== 1) throw new TimingError("boundary");
    return local.toUTC().toISO()!;
  }
  const [a, b, c, d] = [first, first.plus({ days: 30 }), later, later.plus({ days: 30 })].map(midnight);
  const from = new Date(a).getUTCFullYear(), last = new Date(Date.parse(d) - 1).getUTCFullYear();
  if (from < 1900 || last > 2100 || last < from || last - from > 1) throw new TimingError("years");
  const requests: YearTransitInput[] = [];
  for (let year = from; year <= last; year++) requests.push({ year, timezone: "Etc/UTC", nodes });
  return { date, zone, nodes, requests, start: a, end: d,
    windows: [{ start: a, end: b }, { start: b, end: c }, { start: c, end: d }] };
}

function annualSequence(requests: YearTransitInput[], years: YearTransitResult[]) {
  if (requests.length !== years.length) throw new TimingError("coverage");
  let state: State[] = [];
  for (const [i, expected] of requests.entries()) {
    const y = years[i];
    if (!validYearTransits(y) || y.input.year !== expected.year || y.input.nodes !== expected.nodes ||
        y.input.timezone !== expected.timezone || y.engineVersion !== years[0].engineVersion ||
        y.start.utc !== new Date(Date.UTC(expected.year, 0)).toISOString() ||
        y.end.utc !== new Date(Date.UTC(expected.year + 1, 0)).toISOString() || !y.events.length) {
      throw new TimingError("coverage");
    }
    const opening = y.initial.map(p => ({ planet: p.planet, sign: p.sign, direction: motionAt(p.speed) }));
    if (i && state.some((s, j) => s.sign !== opening[j].sign || s.direction !== opening[j].direction)) {
      throw new TimingError("coverage");
    }
    state = opening;
    for (const e of y.events) {
      if (!(e.at.utc >= y.start.utc && e.at.utc < y.end.utc && Number.isFinite(Date.parse(e.at.utc)))) {
        throw new TimingError("coverage");
      }
      const s = state.find(s => s.planet === e.planet)!;
      s.sign = e.toSign;
      s.direction = e.direction;
    }
  }
  return years.flatMap(y => y.events);
}

// Retain changes exactly at a split in the window to its right. A clipped
// continuation is an opening snapshot, never another transition.
export function segmentSlice<S extends TimingSegment | DashaSegment<CharaPeriod>>(full: S[], { start, end }: Bounds) {
  return full.filter(s => s.start < end && s.end > start).map(s => ({
    ...s, start: s.start < start ? start : s.start, end: s.end > end ? end : s.end,
    changed: s.start < start ? [] : s.changed,
  }));
}

export function changeCounts(rows: (TimingSegment | DashaSegment<CharaPeriod>)[]) {
  return (rows[0]?.path ?? []).map((_, level) => rows.filter(s => s.changed.includes(level)).length);
}

export function compareTiming(result: AstrologyCalculation, date: string, zone: string, years: YearTransitResult[]) {
  const plan = timingPlan(date, zone, result.birth.nodes);
  const natal = result.charts.D1;
  const links = natal && d1Links(natal);
  if (!links || result.ascendant !== natal.ascendant || natal.planets.some(p =>
    !result.planets.some(q => p.name === q.name && p.longitude === q.longitude && p.sign === q.sign))) throw new TimingError("chart");
  const natalMoon = natal.planets.find(p => p.name === "Moon")!;
  const moon = natalMoon.sign;
  const events = annualSequence(plan.requests, years);
  const conditional = ashtottari(result);
  const chara = charaDasha(result);
  // Include a genuine transition at the left edge, never a clipped continuation.
  function markOpening(rows: TimingSegment[] | DashaSegment<CharaPeriod>[] | null) {
    if (rows?.length && plan.start > result.birth.utc) {
      rows[0].changed = rows[0].path.flatMap((p, i) => p.start === plan.start ? [i] : []);
    }
  }
  const signs = charaInterval(chara, plan.start, plan.end);
  markOpening(signs);
  const selected: TimingSystem[] = [...SYSTEMS];
  if (conditional.status === "applicable") selected.push("ashtottari");
  const timelines = selected.map(system => {
    const rows = system === "ashtottari" ? ashtottariInterval(conditional, plan.start, plan.end)
      : dashaInterval(result, system, plan.start, plan.end);
    markOpening(rows);
    const method = system === "ashtottari" ? conditional.method : "dashas" in result ? result.dashas[system]?.method : undefined;
    return { system, method, rows };
  });
  const house = (sign: number) => ({ fromLagna: transitHouse(sign, links.rising), fromMoon: transitHouse(sign, moon) });
  const windows = plan.windows.map(bounds => {
    const periods = timelines.map(({ system, method, rows }) => ({
      system, method, segments: rows && segmentSlice<TimingSegment>(rows, bounds),
    }));
    const opening = years[0].initial.map(p => {
      const last = events.findLast(e => e.planet === p.planet && e.at.utc <= bounds.start);
      const sign = last?.toSign ?? p.sign;
      return { planet: p.planet, sign, direction: last?.direction ?? motionAt(p.speed), ...house(sign) };
    });
    const transits = events.filter(e => e.at.utc >= bounds.start && e.at.utc < bounds.end)
      .map(e => ({ ...e, ...house(e.toSign), previousHouse: house(e.fromSign).fromLagna }));
    return { ...bounds, opening, periods, transits, chara: signs && segmentSlice(signs, bounds) };
  });
  return { method: TIMING_METHOD, date, zone, nodes: plan.nodes, version: result.version, ashtottari: conditional, chara,
    natalMoon: { sign: moon, nakshatra: nakshatraAt(natalMoon.longitude).index },
    transitMethod: years[0].method, engine: years[0].engineVersion, windows };
}

export type TimingComparison = ReturnType<typeof compareTiming>;
export type TimingWindow = TimingComparison["windows"][number];
export type TimingQuestion = NonNullable<ReturnType<typeof questionTools>>;

/** Group selected D1 factors by sign. Occupancy and rashi drishti are distinct relations. */
export function charaLinks(path: CharaPeriod[], question: TimingQuestion) {
  return [...new Set(path.map(p => p.sign))].map(sign => {
    const contacts = [sign, ...rashiAspectSigns(sign)].map(target => {
      const house = question.houses.find(h => h.sign === target)?.number;
      const arudhas = question.arudhas.filter(a => a.sign === target).map(a => a.label);
      const karakas = question.karakas.filter(k => k.status === "assigned" && k.planets[0].sign === target)
        .map(k => ({ role: k.role, name: k.planets[0].name }));
      return { target, house, arudhas, karakas };
    });
    return { sign, house: transitHouse(sign, question.d1.rising), contacts,
      levels: path.filter(p => p.sign === sign).map(p => p.level + 1) };
  });
}

// One event, potentially several explanations. Never turn links into votes.
export function eventLinks(e: { planet: PlanetName; fromLagna: number; previousHouse?: number }, question: TimingQuestion) {
  const touched = question.houses.filter(h => h.number === e.fromLagna || h.number === e.previousHouse);
  const rules = question.houses.filter(h => h.lord.name === e.planet);
  const roles = question.karakas.filter(k => k.status === "assigned" && k.planets[0].name === e.planet);
  const named = question.focus.named.some(n => n === e.planet);
  return { touched: touched.map(h => h.number), rules: rules.map(h => h.number), roles: roles.map(k => k.role),
    named, relevant: named || !!(touched.length || rules.length || roles.length) };
}

/** A repeated lord has one natal position, regardless of how many levels it rules. */
export function periodLinks(path: TimingSegment["path"], question: TimingQuestion) {
  return [...new Set(path.map(p => p.lord))].flatMap(lord => {
    const natal = question.natalHouses.find(p => p.name === lord);
    if (!natal) return [];
    const links = eventLinks({planet:natal.name,fromLagna:natal.house}, question);
    return [{ ...natal, ...links, levels: path.filter(p => p.lord === lord).map(p => p.level + 1) }];
  });
}

export async function loadTiming(result: AstrologyCalculation, date: string, zone: string,
  transport: (input: YearTransitInput, signal: AbortSignal) => Promise<YearTransitResult>, signal: AbortSignal) {
  const plan = timingPlan(date, zone, result.birth.nodes);
  const years: YearTransitResult[] = [];
  for (const input of plan.requests) {
    signal.throwIfAborted();
    years.push(await transport(input, signal));
  }
  signal.throwIfAborted();
  return compareTiming(result, date, zone, years);
}
