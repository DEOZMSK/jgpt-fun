import { DateTime, IANAZone } from "luxon";
import { type LunarTrack, validLunarTrack } from "./lunar-track-contract";
import type { TimingComparison, TimingWindow } from "./timing-comparison";
import { transitHouse } from "./transit-contract";

export const LUNAR_METHODS = {
  nava: "nava-tara-inclusive-27-v1",
  tara: "tara-bala-24689-v1",
  chandra: "chandra-bala-six-v1",
  extension: "chandra-bala-paksha-259-4812-v1",
} as const;

function checkIndex(n: number, length: number) {
  if (!Number.isInteger(n) || n < 0 || n >= length) throw new RangeError("Invalid lunar index");
}

// Zero-based sky positions. All displayed counts include the natal position.
export function navaTara(natal: number, current: number) {
  checkIndex(natal, 27);
  checkIndex(current, 27);
  const offset = (current - natal + 27) % 27;
  const number = offset % 9 + 1;
  return { count: offset + 1, cycle: Math.floor(offset / 9) + 1, number,
    supported: [2, 4, 6, 8, 9].includes(number) };
}

export function navaTaraTable(natal: number) {
  return Array.from({ length: 9 }, (_, n) => {
    const stars = [0, 9, 18].map(i => (natal + n + i) % 27);
    const { number, supported } = navaTara(natal, stars[0]);
    return { number, stars, supported };
  });
}

export function chandraBala(natal: number, current: number, paksha: number) {
  checkIndex(natal, 12);
  checkIndex(current, 12);
  checkIndex(paksha, 2);
  const house = transitHouse(current, natal);
  const base = [1, 3, 6, 7, 10, 11].includes(house);
  const phaseOnly = (paksha === 0 ? [2, 5, 9] : [4, 8, 12]).includes(house);
  return { house, base, phaseOnly };
}

export type LunarSegment = {
  start: string; end: string; sign: number; star: number; paksha: number;
  tara: ReturnType<typeof navaTara>; chandra: ReturnType<typeof chandraBala>;
};

export function activeAt<T extends { start: string; end: string }>(rows: readonly T[], utc: string) {
  return rows.find(row => row.start <= utc && utc < row.end);
}

function joinWindow(window: TimingWindow, natal: TimingComparison["natalMoon"],
  stars: { start: string; index: number }[], phases: LunarTrack["paksha"]): LunarSegment[] {
  const { start, end } = window;
  const opening = window.opening.find(p => p.planet === "Moon");
  if (!opening || opening.direction !== "direct") throw new RangeError("Missing Moon");
  const signs = window.transits.filter(e => e.planet === "Moon");
  const cuts = new Set([start, end, ...signs.map(e => e.at.utc)]);
  for (const step of [...stars, ...phases]) if (step.start > start && step.start < end) cuts.add(step.start);
  const times = [...cuts].sort();
  return times.slice(0, -1).map((at, i) => {
    const sign = signs.findLast(e => e.at.utc <= at)?.toSign ?? opening.sign;
    const star = stars.findLast(n => n.start <= at)!.index;
    const paksha = phases.findLast(p => p.start <= at)!.index;
    // In 1/108 turns, a sign spans 9 units, a nakshatra 4. Reject impossible pairings.
    if (star * 4 >= (sign + 1) * 9 || sign * 9 >= (star + 1) * 4) throw new RangeError("Inconsistent Moon");
    return { start: at, end: times[i+1], sign, star, paksha,
      tara: navaTara(natal.nakshatra, star), chandra: chandraBala(natal.sign, sign, paksha) };
  });
}

export function lunarComparison(report: TimingComparison, track: LunarTrack) {
  if (!validLunarTrack(track) || track.engineVersion !== report.engine ||
      track.input.start !== report.windows[0].start || track.input.end !== report.windows[2].end) {
    throw new RangeError("Incomplete lunar coverage");
  }
  const moons = report.windows.flatMap(w => w.transits.filter(e => e.planet === "Moon"));
  if (moons.some(e => e.kind !== "ingress" || e.direction !== "direct")) throw new RangeError("Invalid Moon ingress");
  // 0°, 120° and 240° are the same physical transition in two solvers.
  // Use the existing annual event instant for these only. Keep independent phase changes.
  const stars = track.nakshatra.map(({ start, index }, i) => {
    if (!i || index % 9 !== 0) return { start, index };
    const match = moons.find(e => e.toSign * 9 === index * 4 && Math.abs(Date.parse(e.at.utc) - Date.parse(start)) <= 200);
    if (!match) throw new RangeError("Unmatched Moon ingress");
    return { start: match.at.utc, index };
  });
  const natal = report.natalMoon;
  return { method: track.method, natal, table: navaTaraTable(natal.nakshatra),
    windows: report.windows.map(w => joinWindow(w, natal, stars, track.paksha)) };
}

export type LunarComparison = ReturnType<typeof lunarComparison>;

// Resolve a wall clock in the event zone, never the machine or birth zone.
// Keep both real occurrences of a repeated clock reading. Never shift across a gap.
export function eventInstants(date: string, time: string, zone: string) {
  if (!IANAZone.isValidZone(zone) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d\d:\d\d(:\d\d)?$/.test(time)) return [];
  const wall = date + "T" + (time.length === 5 ? time + ":00" : time);
  const local = DateTime.fromISO(wall, { zone, locale: "en" });
  if (!local.isValid || local.toFormat("yyyy-MM-dd'T'HH:mm:ss") !== wall) return [];
  return local.getPossibleOffsets().map(d => d.toUTC().toISO()!).sort();
}

// Sum elapsed time, never a count of fragments or "votes" for a life decision.
export function lunarOverlap(rows: LunarSegment[]) {
  let coreMs = 0, additionalMs = 0;
  for (const row of rows) {
    if (!row.tara.supported) continue;
    const ms = Date.parse(row.end) - Date.parse(row.start);
    if (row.chandra.base) coreMs += ms;
    if (row.chandra.phaseOnly) additionalMs += ms;
  }
  return { coreMs, additionalMs };
}
