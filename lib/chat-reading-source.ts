import { SIGNS, VARGAS, type ChartFact, type DashaPeriod, type DashaResult, type DashaSystem, type PlanetName, type Varga } from "./astrology/contracts";
import { DASHA_LEVELS, DASHA_RULES } from "./astrology/dasha";
import { EVENT_PLANETS } from "./astrology/year-transit-contract";
import { MAX_READING_CHARTS, MAX_READING_EVENTS } from "./chat-reading-plan";
import { isRecord } from "./chat-thread";
import { validOwnerSelection, type OwnerSelection } from "./owner-selection";

export type ReadingDasha = { system: DashaSystem; method: string; at: string; periods: readonly DashaPeriod[] };
type TransitMethod = { version: string; method: string; engineVersion: string };
export type ReadingTransit = TransitMethod & (
  | { kind: "moment"; at: string; nodes: "mean" | "true"; positions: {
      planet: PlanetName; sign: number; degree: number; retrograde: boolean; fromLagna: number; fromMoon: number;
    }[] }
  | { kind: "year"; year: number; month?: string; start: string; end: string; nodes: "mean" | "true"; matched: number;
      planets: PlanetName[]; eventKind: "all" | "ingress" | "station";
      events: { planet: PlanetName; kind: "ingress" | "station"; at: string; fromSign: number; toSign: number; direction: "direct" | "retrograde" }[] }
  | { kind: "sade-sati"; start: string; end: string;
      intervals: { phase: 12 | 1 | 2; sign: number; start: string; end: string; clippedStart: boolean; clippedEnd: boolean }[] }
);
export type ReadingArchiveSource = {
  format: 2; asOf: string; digest: string; charts: Varga[];
  dashas: ReadingDasha[]; transit?: ReadingTransit; notices: string[];
  selection?: OwnerSelection;
};

export const chartNames = ["Lagna", ...DASHA_RULES.vimshottari.lords];
const shortText = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 160;
export const instant = (value: unknown): value is string => typeof value === "string" &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const sign = (v: unknown): v is number => finite(v) && Number.isInteger(v) && Boolean(SIGNS[v]);
const house = (v: unknown): v is number => finite(v) && Number.isInteger(v) && v >= 1 && v <= 12;
const degree = (v: unknown): v is number => finite(v) && v >= 0 && v < 30;
const nodes = (v: unknown) => v === "mean" || v === "true";

export function validChart(value: unknown, kind: ChartFact["coordinateKind"]): value is ChartFact[] {
  return Array.isArray(value) && value.length === chartNames.length && chartNames.every(name => value.some(fact =>
    isRecord(fact) && fact.name === name && fact.coordinateKind === kind && sign(fact.sign) && house(fact.house) &&
    finite(fact.longitude) && fact.longitude >= 0 && fact.longitude < 360 && degree(fact.degree) &&
    (fact.speed === null || finite(fact.speed)) && (fact.retrograde === null || typeof fact.retrograde === "boolean") &&
    (fact.nakshatra === null || shortText(fact.nakshatra)) && (fact.pada === null || (house(fact.pada) && fact.pada <= 4)) &&
    shortText(fact.ref) && shortText(fact.method) && (fact.basisRef === null || shortText(fact.basisRef))));
}

export function validPeriod(value: unknown, system: DashaSystem, level: number): value is DashaPeriod {
  return isRecord(value) && value.level === level && value.system === system &&
    DASHA_RULES[system].lords.some(lord => lord === value.lord) &&
    instant(value.start) && instant(value.end) && value.start < value.end;
}

export function validTimeline(value: unknown, system: DashaSystem): value is DashaResult {
  return isRecord(value) && value.system === system && shortText(value.method) && Array.isArray(value.periods) &&
    value.periods.length > 0 && value.periods.length <= (system === "vimshottari" ? 25 : 40) &&
    value.periods.every(period => validPeriod(period, system, 0));
}

function validTransit(v: unknown): v is ReadingTransit {
  if (!isRecord(v) || !shortText(v.version) || !shortText(v.method) || !shortText(v.engineVersion)) return false;
  if (v.kind === "moment") return instant(v.at) && nodes(v.nodes) && Array.isArray(v.positions) &&
    v.positions.length === EVENT_PLANETS.length && EVENT_PLANETS.every(planet => v.positions instanceof Array &&
      v.positions.some(p => isRecord(p) && p.planet === planet && sign(p.sign) && degree(p.degree) &&
        house(p.fromLagna) && house(p.fromMoon) && typeof p.retrograde === "boolean"));
  const { start, end } = v;
  if (!instant(start) || !instant(end) || start >= end) return false;
  if (v.kind === "year") return nodes(v.nodes) && finite(v.year) && Number.isInteger(v.year) && v.year >= 1900 && v.year <= 2100 &&
    (v.month === undefined || (typeof v.month === "string" && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(v.month))) &&
    (v.eventKind === "all" || v.eventKind === "ingress" || v.eventKind === "station") &&
    Array.isArray(v.planets) && v.planets.length > 0 && v.planets.length <= EVENT_PLANETS.length &&
    v.planets.every(p => EVENT_PLANETS.includes(p)) &&
    Array.isArray(v.events) && v.events.length <= MAX_READING_EVENTS && finite(v.matched) && v.matched >= v.events.length &&
    v.events.every(e => isRecord(e) && instant(e.at) && start <= e.at && e.at < end &&
      EVENT_PLANETS.some(p => p === e.planet) && (e.kind === "ingress" || e.kind === "station") &&
      sign(e.fromSign) && sign(e.toSign) && (e.direction === "direct" || e.direction === "retrograde"));
  return v.kind === "sade-sati" && Array.isArray(v.intervals) && v.intervals.length <= MAX_READING_EVENTS &&
    v.intervals.every(i => isRecord(i) && instant(i.start) && instant(i.end) && start <= i.start && i.start < i.end &&
      i.end <= end && (i.phase === 12 || i.phase === 1 || i.phase === 2) && sign(i.sign) &&
      typeof i.clippedStart === "boolean" && typeof i.clippedEnd === "boolean");
}

export function validReadingSource(value: unknown): value is ReadingArchiveSource {
  if (!isRecord(value) || value.format !== 2 || !instant(value.asOf) ||
      (value.selection !== undefined && !validOwnerSelection(value.selection, chartNames)) ||
      typeof value.digest !== "string" || !/^[a-f0-9]{64}$/.test(value.digest) ||
      !Array.isArray(value.charts) || value.charts[0] !== "D1" || value.charts.length > MAX_READING_CHARTS ||
      new Set(value.charts).size !== value.charts.length || !value.charts.every(v => VARGAS.some(id => id === v)) ||
      !Array.isArray(value.notices) || value.notices.length > 8 || !value.notices.every(shortText) ||
      !Array.isArray(value.dashas) || value.dashas.length > 2) return false;
  const systems = new Set<DashaSystem>();
  for (const section of value.dashas) {
    if (!isRecord(section) || (section.system !== "vimshottari" && section.system !== "yogini") ||
        systems.has(section.system) || !shortText(section.method) || !instant(section.at) ||
        !Array.isArray(section.periods) || section.periods.length > DASHA_LEVELS.length) return false;
    const { at, system, periods } = section;
    if (!periods.every((p, i) => validPeriod(p, system, i) && p.start <= at && at < p.end &&
      (i === 0 || (periods[i - 1].start <= p.start && p.end <= periods[i - 1].end)))) return false;
    systems.add(system);
  }
  return value.transit === undefined || validTransit(value.transit);
}

/** Select only validated facts. The same immutable inputs drive the prompt and the owner view. */
export function archivedReading(facts: unknown, source: ReadingArchiveSource) {
  if (!isRecord(facts) || !shortText(facts.version) || !shortText(facts.engineVersion) ||
      !isRecord(facts.vargas) || !isRecord(facts.dashas)) return null;
  const charts = [];
  for (const varga of source.charts) {
    const rows = varga === "D1" ? facts.natal : facts.vargas[varga];
    if (!validChart(rows, varga === "D1" ? "natal-sidereal" : "divisional-symbolic")) return null;
    // Only owner selections declare the shared D1 basis. Never link a crossed projection.
    if (source.selection?.factorMethod && rows.some(row => varga === "D1"
      ? row.ref !== "natal/" + row.name || row.basisRef !== null
      : row.ref !== `varga/${varga}/${row.name}` || row.basisRef !== "natal/" + row.name)) return null;
    charts.push({ varga, rows });
  }
  const dashas = [];
  for (const section of source.dashas) {
    const timeline = facts.dashas[section.system];
    if (!validTimeline(timeline, section.system) || section.method !== timeline.method) return null;
    dashas.push({ ...section, timeline: timeline.periods });
  }
  return { version: facts.version, engineVersion: facts.engineVersion, charts, dashas, selection: source.selection,
    asOf: source.asOf, transit: source.transit, notices: source.notices };
}
