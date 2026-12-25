import type { AstrologyCalculation } from "./contracts";
import type { Lord } from "./d1-links";
import { normalizeDegrees as norm } from "./jyotish";
import { VARA_LORDS } from "./panchanga-contract";

export const KALA_METHOD = "kala-mean-noon-raman-hora-khanda-v1";
export const DIG_METHOD = "dig-lahiri-usno-meridian-v1";
export const CHESHTA_METHOD = "cheshta-jpl-mean-kendra-v1";
export const angleDistance = (a: number, b: number) => Math.abs(norm(a - b + 180) - 180);
const rad = Math.PI / 180;

/** Approximate apparent local meridian. Only used for the two directional axes. */
export function meridian(jdUT1: number, jdTT: number, east: number, ayanamsha: number) {
  const midnight = Math.floor(jdUT1 - .5) + .5;
  const days = jdTT - 2451545, t = days / 36525;
  const gmst = 6.697375 + .065707485828 * (midnight - 2451545) +
    1.0027379 * (jdUT1 - midnight) * 24 + .0854103 * t + .0000258 * t * t;
  const eps = (23.4393 - .0000004 * days) * rad;
  const nutation = -.000319 * Math.sin((125.04 - .052954 * days) * rad)
    - .000024 * Math.sin(2 * (280.47 + .98565 * days) * rad);
  const theta = ((gmst + nutation * Math.cos(eps)) * 15 + east) * rad;
  return norm(Math.atan2(Math.sin(theta), Math.cos(theta) * Math.cos(eps)) / rad - ayanamsha);
}

export function digBala(name: Lord, longitude: number, ascendant: number, mc: number) {
  const weakest = { Sun: mc + 180, Mars: mc + 180, Jupiter: ascendant + 180,
    Mercury: ascendant + 180, Venus: mc, Moon: mc, Saturn: ascendant }[name];
  return { weakest: norm(weakest), value: angleDistance(longitude, weakest) / 3 };
}

// Linear interpolation of the 45, 33, 12 khanda increments, in tropical longitude.
export function ayanaBala(name: Lord, tropical: number) {
  const angle = norm(tropical);
  const arc = Math.min(angle, Math.abs(180 - angle), 360 - angle);
  const part = arc < 30 ? 45 * arc / 30 : arc < 60 ? 45 + 33 * (arc - 30) / 30 : 78 + 12 * (arc - 60) / 30;
  const northern = angle < 180;
  const positive = name === "Mercury" || (name === "Moon" || name === "Saturn" ? !northern : northern);
  return (90 + (positive ? part : -part)) / 3;
}

const hourCycle: Lord[] = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"];
const DAY = 86400000;
export function calendarLords(date: string) {
  const milliseconds = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString().slice(0, 10) !== date) return null;
  // Raman's condensed epoch is a Wednesday, day ONE. Period boundaries use elapsed days.
  const days = (milliseconds - Date.UTC(1827, 4, 2)) / DAY;
  if (days < 0) return null;
  const start = (length: number) => VARA_LORDS[(2 + Math.floor(days / length) * length) % 7];
  return { year: start(360), month: start(30), weekday: start(1) };
}

export function solarLords(time: number, rise: number, set: number, next: number, date: string) {
  const lords = calendarLords(date);
  if (!lords || !(rise <= time && time < next && rise < set && set < next && next - rise <= 1.5)) return null;
  const day = time < set;
  // Build boundaries in JD space so exact edges belong to the following interval.
  const part = (a: number, b: number, n: number) => {
    let index = 0;
    while (index + 1 < n && time >= a + (b - a) * (index + 1) / n) index++;
    return index;
  };
  const third = day ? part(rise, set, 3) : part(set, next, 3);
  const thirds: Lord[] = day ? ["Mercury", "Sun", "Saturn"] : ["Moon", "Venus", "Mars"];
  const hour = part(rise, next, 24);
  return { ...lords, day, third, thirdLord: thirds[third], hour,
    hourLord: hourCycle[(hourCycle.indexOf(lords.weekday) + hour) % 7] };
}

function birthLords(result: AstrologyCalculation) {
  if (!("panchangaDetails" in result) || !result.panchangaDetails) return null;
  const { vara, solarEvents } = result.panchangaDetails;
  if (vara?.status !== "available" || vara.start?.scale !== "UT1" || vara.end?.scale !== "UT1" ||
      !Array.isArray(solarEvents)) return null;
  const rise = vara.start.jd, next = vara.end.jd;
  const sets = solarEvents.filter(e => e?.kind === "sunset" && e.at?.scale === "UT1" && e.at.jd > rise && e.at.jd < next);
  if (sets.length !== 1) return null;
  const lords = solarLords(result.time.jdUT1, rise, sets[0].at.jd, next, vara.localDate);
  return lords && lords.weekday === vara.lord ? lords : null;
}

export function strengthClock(result: AstrologyCalculation) {
  if (!("time" in result) || !result.time || !result.birth || !result.settings) return null;
  const { jdTT, jdUT1 } = result.time;
  const { longitude } = result.birth, aya = result.settings.ayanamshaDegrees;
  if (![jdTT, jdUT1, longitude, aya].every(Number.isFinite) || Math.abs(longitude) > 180 ||
    Math.abs(jdTT - jdUT1) >= 1 || jdUT1 !== result.julianDay || aya < 0 || aya >= 360) return null;
  const meanHours = norm((jdUT1 - Math.floor(jdUT1) + .5) * 360 + longitude) / 15;
  return { jdTT, aya, mc: meridian(jdUT1, jdTT, longitude, aya), meanHours, lords: birthLords(result) };
}

type Clock = NonNullable<ReturnType<typeof strengthClock>>;
export function kalaBala(name: Lord, longitude: number, phase: number, clock: Clock, war: boolean) {
  const { lords, meanHours, aya } = clock;
  const night = Math.abs(12 - meanHours) * 5;
  const nata = name === "Mercury" ? 60 : ["Moon", "Mars", "Saturn"].includes(name) ? night : 60 - night;
  const paksha = ["Sun", "Mars", "Saturn"].includes(name) ? 60 - phase : phase;
  const ayana = ayanaBala(name, longitude + aya);
  const fixed = lords && {
    tribhaga: name === "Jupiter" || lords.thirdLord === name ? 60 : 0,
    year: lords.year === name ? 15 : 0, month: lords.month === name ? 30 : 0,
    weekday: lords.weekday === name ? 45 : 0, hour: lords.hourLord === name ? 60 : 0,
  };
  // The stored D1 cannot resolve a winner. Only affected planets lose their totals.
  const total = !fixed || war ? null : nata + paksha + ayana + fixed.tribhaga + fixed.year + fixed.month + fixed.weekday + fixed.hour;
  return { nata, paksha, ayana, fixed, war, total };
}

// JPL Table 1 mean longitudes (J2000 frame), used ONLY for the motion diagnostic.
// Earth-Moon barycenter mean + 180 gives the solar proxy. Swiss Lahiri at J2000 TT.
const j2000Lahiri = 23.8570923254552;
const elements = {
  Sun: [280.46457166, 35999.37244981], Mars: [-4.55343205, 19140.30268499],
  Mercury: [252.25032350, 149472.67411175], Venus: [181.97909950, 58517.81538729],
  Jupiter: [34.39644051, 3034.74612775], Saturn: [49.95424423, 1222.49362201],
} as const;
export function cheshtaArc(mean: number, actual: number, apex: number) {
  const midpoint = mean + (norm(actual - mean + 180) - 180) / 2;
  return angleDistance(apex, midpoint);
}
export function cheshtaBala(name: Lord, longitude: number, jdTT: number, kala: ReturnType<typeof kalaBala>) {
  if (name === "Sun" || name === "Moon") return name === "Sun" ? kala.ayana : kala.paksha;
  // Table 1 spans 1800 through 2050. Do not extrapolate the elements.
  if (!Number.isFinite(jdTT) || jdTT < 2378496.5 || jdTT >= 2470172.5) return null;
  const t = (jdTT - 2451545) / 36525;
  const mean = (p: keyof typeof elements) => norm(elements[p][0] + elements[p][1] * t - j2000Lahiri);
  const inner = name === "Venus" || name === "Mercury";
  return cheshtaArc(mean(inner ? "Sun" : name), longitude, mean(inner ? name : "Sun")) / 3;
}
