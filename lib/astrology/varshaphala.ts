import { AstrologyInputError, type AstrologyCalculation, type PlanetPosition } from "./contracts";
import { CLASSICAL, d1Links } from "./d1-links";
import { nakshatraAt, normalizeDegrees } from "./jyotish";
import { signChartIssue } from "./sign-periods";
import { validContacts, type ReturnContacts } from "./tajika-contact";
import { transitHouse } from "./transit-contract";
import { VARGA_METHODS } from "./varga-methods";

export const VARSHA_METHOD = "varshaphala-lahiri-geocentric-whole-sign-v3";
export const SIDEREAL_YEAR_DAYS = 365.25636; // For seeding and identifying crossings only.
export type Site = { latitude: number; longitude: number };
export type Bounds = { start: string; end: string };
export type VarshaInput = Bounds & Site & { sun: number; nodes: "mean" | "true" };
export type ReturnLight = { sunrise: string; sunset: string };
export type SolarYear = Bounds & {
  ascendant: number; planets: readonly PlanetPosition[]; ayanamshaDegrees: number;
  light: ReturnLight | null;
  contacts: ReturnContacts;
};
export type Varshaphala = {
  method: typeof VARSHA_METHOD; engineVersion: string; input: VarshaInput; years: SolarYear[];
};

const DAY = 86_400_000;
const utc = (s: unknown): s is string => typeof s === "string" && s.length === 24 &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
const angle = (v: unknown): v is number => typeof v === "number" && v >= 0 && v < 360;
const fields = (v: unknown, names: string[]): v is Record<string,unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length === names.length && names.every(n => Object.hasOwn(v,n));
const keys = ["start","end","sun","latitude","longitude","nodes"] as const;

/** The preceding event owns the instant. A night spans sunset to the next sunrise. */
export function returnPhase(start: string, light: unknown) {
  if (!utc(start) || !fields(light,["sunrise","sunset"]) || !utc(light.sunrise) || !utc(light.sunset)) return null;
  const { sunrise, sunset } = light;
  if (Math.abs(Date.parse(sunset)-Date.parse(sunrise)) > DAY) return null;
  if (sunrise<=start && start<sunset) return "day";
  if (sunset<=start && start<sunrise) return "night";
  return null;
}

export function normalizeVarshaInput(raw: unknown): VarshaInput {
  if (!fields(raw,[...keys]) || !utc(raw.start) || !utc(raw.end) || raw.start >= raw.end ||
      raw.start < "1900-01-01T00:00:00.000Z" || raw.end > "2101-01-01T00:00:00.000Z" ||
      Date.parse(raw.end) - Date.parse(raw.start) > 216 * DAY || !angle(raw.sun) ||
      typeof raw.latitude !== "number" || !(Math.abs(raw.latitude) <= 89) ||
      typeof raw.longitude !== "number" || !(Math.abs(raw.longitude) <= 180) ||
      (raw.nodes !== "mean" && raw.nodes !== "true")) {
    throw new AstrologyInputError("invalid_solar_return", "Check the chart, coordinates and UTC interval.");
  }
  return { start: raw.start, end: raw.end, sun: raw.sun, nodes: raw.nodes, latitude: raw.latitude, longitude: raw.longitude };
}

export function varshaInput(result: AstrologyCalculation, bounds: Bounds, site: Site): VarshaInput {
  const sun = result.charts.D1?.planets.find(p => p.name === "Sun");
  if (!sun || signChartIssue(result) || result.planets.find(p => p.name === "Sun")?.longitude !== sun.longitude ||
      Date.parse(bounds.start) < Date.parse(result.birth.utc)) {
    throw new AstrologyInputError("invalid_solar_chart", "Check the saved v6 chart and date.");
  }
  return normalizeVarshaInput({ start: bounds.start, end: bounds.end, nodes: result.birth.nodes, sun: sun.longitude,
    latitude: site.latitude, longitude: site.longitude });
}

export function solarError(longitude: number, target: number) {
  return normalizeDegrees(longitude - target + 180) - 180;
}

// Validate coverage and the returned chart independently of the selected city label or browser time zone.
export function validVarshaphala(raw: unknown, input: VarshaInput, engine: string): raw is Varshaphala {
  if (!fields(raw,["method","input","engineVersion","years"]) || raw.method !== VARSHA_METHOD ||
      !engine || raw.engineVersion !== engine || !Array.isArray(raw.years) || ![1,2].includes(raw.years.length)) return false;
  const echoed = raw.input;
  if (!fields(echoed,[...keys]) || !keys.every(k => echoed[k] === input[k])) return false;
  let cursor = input.start;
  for (const y of raw.years) {
    if (!fields(y,["start","end","ascendant","ayanamshaDegrees","planets","light","contacts"]) ||
        !utc(y.start) || !utc(y.end) || y.start > cursor || y.end <= cursor || y.start >= input.end ||
        (y.light!==null && !returnPhase(y.start,y.light)) ||
        (cursor !== input.start && y.start !== cursor) || !angle(y.ascendant) ||
        !angle(y.ayanamshaDegrees) || !Array.isArray(y.planets) || y.planets.length !== 9) return false;
    const days = (Date.parse(y.end) - Date.parse(y.start)) / DAY;
    if (days < 365 || days > 366) return false;
    const names = [...CLASSICAL,"Rahu","Ketu"];
    for (const [i,p] of y.planets.entries()) {
      if (!p || p.name !== names[i] || !angle(p.longitude) || !Number.isFinite(p.speed) ||
          p.sign !== Math.floor(p.longitude/30) || p.degree !== p.longitude % 30) return false;
      const star = nakshatraAt(p.longitude);
      if (p.nakshatra !== star.name || p.pada !== star.pada) return false;
    }
    if (!validContacts(y.contacts,{start:y.start,end:y.end,planets:y.planets})) return false;
    const error = solarError(y.planets[0].longitude,input.sun);
    if (error < 0 || error > 2e-8 || Math.abs(solarError(y.planets[8].longitude,y.planets[7].longitude + 180)) > 1e-8) return false;
    cursor = y.end;
  }
  return cursor >= input.end;
}

export function annualHouses(year: SolarYear, selected?: readonly number[]) {
  const chart = { method: VARGA_METHODS.D1, ascendant: year.ascendant, planets: year.planets };
  const annual = d1Links(chart);
  if (!annual) throw new Error("Invalid return chart");
  return annual.houses.filter(h => !selected?.length || selected.includes(h.number)).map(h => ({
    number: h.number, sign: h.sign, lord: h.lord.name, lordHouse: transitHouse(h.lord.sign,annual.rising),
    occupants: year.planets.filter(p => p.sign === h.sign).map(p => p.name),
  }));
}

export function solarOverlap(year: Bounds, w: Bounds) {
  const start = year.start > w.start ? year.start : w.start;
  const end = year.end < w.end ? year.end : w.end;
  return start < end ? { start, end } : null;
}
