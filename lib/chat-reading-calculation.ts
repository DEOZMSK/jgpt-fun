import { DateTime } from "luxon";
import { ASTROLOGY_VERSION, type DashaPeriod } from "./astrology/contracts";
import { dashaChildren, periodAt } from "./astrology/dasha";
import { calculateResolvedAstrology } from "./astrology/engine-core";
import { sadeSatiIntervals } from "./astrology/sade-sati";
import { SADE_SATI_METHOD } from "./astrology/saturn-transit-contract";
import { calculateSaturnTransits } from "./astrology/saturn-transit-core";
import { transitHouse } from "./astrology/transit-contract";
import { calculateTransit } from "./astrology/transit-core";
import { calculateYearTransits } from "./astrology/year-transit-core";
import type { ChatBirth } from "./chat-birth";
import { MAX_READING_EVENTS, type planReading } from "./chat-reading-plan";
import { isRecord } from "./chat-thread";
import { ownerSelection, planCustomerReading, planOwnerReading } from "./owner-reading-plan";
import { FACTOR_METHOD, type SelectionIssue } from "./owner-selection";
import { instant as validInstant, validChart, validTimeline, type ReadingArchiveSource, type ReadingTransit } from "./chat-reading-source";

export function calculateChatReadingFacts(birth: ChatBirth) {
  const instant = DateTime.fromISO(birth.utc, { zone: "UTC" });
  if (!instant.isValid) throw new Error("The stored birth instant is invalid");

  // A manually verified offset can differ from IANA. Use the saved instant in
  // that case and project only facts independent of the local civil calendar.
  const input = birth.offsetSource === "manual" ? {
    ...birth, date: instant.toISODate()!, time: instant.toFormat("HH:mm:ss"), timezone: "Etc/UTC", utcOffsetMinutes: 0,
  } : birth;
  const result = calculateResolvedAstrology(input, true);
  return {
    version: result.version,
    engineVersion: result.engineVersion,
    methods: result.profile.methods,
    natal: result.facts.natal,
    vargas: result.facts.vargas,
    dashas: result.dashas,
  };
}

type Plan = ReturnType<typeof planReading>;

function transitForPlan(plan: Plan, birth: ChatBirth, lagna: number, moonLongitude: number): ReadingTransit | undefined {
  const { date, mode } = plan;
  if (!date || !mode) return;
  if (mode === "moment") {
    const utc = date.at.toUTC();
    // The workshop uses geocentric positions. Only natal reference houses
    // are used here, so a location-specific transit ascendant is unnecessary.
    const result = calculateTransit({ date: utc.toISODate(), time: utc.toFormat("HH:mm:ss"), place: "Geocentric",
      timezone: "Etc/UTC", longitude: 0, latitude: 0, nodes: birth.nodes, utcOffsetMinutes: 0 });
    return { kind: "moment", at: result.instant.utc, version: result.version, engineVersion: result.engineVersion,
      method: result.chart.method, nodes: birth.nodes, positions: result.planets.map(planet => ({
        planet: planet.name, sign: planet.sign, degree: planet.degree, retrograde: planet.speed < 0,
        fromLagna: transitHouse(planet.sign, lagna), fromMoon: transitHouse(planet.sign, Math.floor(moonLongitude / 30)),
      })) };
  }
  if (mode === "year") {
    const result = calculateYearTransits({ year: date.year, timezone: date.zone, nodes: birth.nodes });
    const events = result.events.filter(event => plan.planets.some(p => p === event.planet) &&
      (plan.eventKind === "all" || event.kind === plan.eventKind) &&
      (!date.month || event.at.local?.dateTime.startsWith(date.month)));
    return { kind: "year", year: date.year, start: result.start.utc, end: result.end.utc, nodes: birth.nodes,
      month: date.month, planets: plan.planets, eventKind: plan.eventKind,
      version: result.version, method: result.method, engineVersion: result.engineVersion, matched: events.length,
      events: events.slice(0, MAX_READING_EVENTS).map(({ planet, kind, at, fromSign, toSign, direction }) =>
        ({ planet, kind, at: at.utc, fromSign, toSign, direction })) };
  }
  const result = calculateSaturnTransits({ fromYear: Math.max(1900, date.year - 8), toYear: Math.min(2100, date.year + 8),
    timezone: date.zone });
  return { kind: "sade-sati", start: result.start.utc, end: result.end.utc, version: result.version,
    method: SADE_SATI_METHOD, engineVersion: result.engineVersion,
    intervals: sadeSatiIntervals(result, moonLongitude).map(i => ({
      phase: i.phase, sign: i.saturnSign, start: i.start.utc, end: i.end.utc, clippedStart: i.clippedStart, clippedEnd: i.clippedEnd,
    })) };
}

export function calculateReadingSource(chart: { facts: unknown; digest: string }, plan: Plan, birth: ChatBirth, now: Date): ReadingArchiveSource {
  const { facts, digest } = chart;
  if (!isRecord(facts) || facts.version !== ASTROLOGY_VERSION ||
      !validChart(facts.natal, "natal-sidereal") || !isRecord(facts.dashas)) throw new Error("Invalid prepared chart");
  const { dashas, natal } = facts;
  const transit = transitForPlan(plan, birth, natal.find(f => f.name === "Lagna")!.sign, natal.find(f => f.name === "Moon")!.longitude);
  // The transit engine accepts whole seconds. Use its actual instant for a
  // combined snapshot, even at a period boundary. Keep the receipt time exact.
  const at = transit?.kind === "moment" ? transit.at : plan.date?.at.toUTC().toISO();
  const sections = validInstant(at) ? plan.systems.map(system => {
    const timeline = dashas[system];
    if (!validTimeline(timeline, system)) throw new Error("Invalid prepared dasha");
    const periods: DashaPeriod[] = [];
    let level = timeline.periods;
    for (let index = 0; index < plan.levels; index++) {
      const current = periodAt(level, at);
      if (!current) break;
      periods.push(current);
      level = dashaChildren(current, system);
    }
    return { system, method: timeline.method, at, periods };
  }) : [];
  const notices = [...plan.notices];
  if (transit?.kind === "year" && transit.events.length < transit.matched) {
    notices.push(`Only the first ${transit.events.length} of ${transit.matched} matching events were supplied. Ask for a month or a specific planet.`);
  }
  return { format: 2, asOf: now.toISOString(), digest, charts: plan.charts, dashas: sections, transit, notices };
}

function coveredSource(chart: { facts: unknown; digest: string }, plan: Plan, birth: ChatBirth, now: Date) {
  const source = calculateReadingSource(chart, plan, birth, now);
  if (source.dashas.length !== plan.systems.length || source.dashas.some(d => d.periods.length !== plan.levels) ||
      source.transit?.kind !== plan.mode || (source.transit?.kind === "year" && !source.transit.events.length) ||
      (source.transit?.kind === "sade-sati" && !source.transit.intervals.length)) return "reading_coverage";
  return source;
}

export function calculateCustomerSource(chart: { facts: unknown; digest: string }, question: string,
  birth: ChatBirth, now: Date, previous?: ReadingArchiveSource): ReadingArchiveSource | SelectionIssue {
  const plan = planCustomerReading(question, now, birth.timezone, previous);
  return typeof plan === "string" ? plan : coveredSource(chart, plan, birth, now);
}

export function calculateOwnerSource(chart: { facts: unknown; digest: string }, question: string,
  birth: ChatBirth, now: Date, previous?: ReadingArchiveSource): ReadingArchiveSource | SelectionIssue {
  const selected = planOwnerReading(question, now, birth.timezone, previous);
  if ("issue" in selected) return selected.issue;
  const { plan, selection } = selected;
  const source = coveredSource(chart, plan, birth, now);
  if (typeof source === "string") return source;
  if (!isRecord(chart.facts) || !validChart(chart.facts.natal, "natal-sidereal")) throw new Error("Missing D1");
  source.selection = { ...ownerSelection(chart.facts.natal, question, selection, previous), factorMethod: FACTOR_METHOD };
  return source;
}
