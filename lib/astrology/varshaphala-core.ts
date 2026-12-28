import { DateTime } from "luxon";
import * as sweph from "sweph";
import { solarEvents, utcToJulianDays } from "./panchanga-core";
import { lahiriMotion, lahiriPositions } from "./positions-core";
import { returnContacts } from "./tajika-contact-core";
import { initializeEngine } from "./swiss-runtime";
import {
  SIDEREAL_YEAR_DAYS, VARSHA_METHOD, normalizeVarshaInput, returnPhase, solarError, validVarshaphala,
  type Site, type Varshaphala,
} from "./varshaphala";

const DAY = 86_400_000;
const YEAR = SIDEREAL_YEAR_DAYS * DAY; // Every boundary is solved from the ephemeris.
const iso = (ms: number) => new Date(ms).toISOString();
const julian = (ms: number) => utcToJulianDays(DateTime.fromMillis(ms, { zone: "UTC" }));

function crossed(ms: number, offset: (ms: number) => number) {
  const current = offset(ms);
  return current >= 0 && current < 2e-8 && offset(ms-1) < 0;
}

/** First UTC millisecond at or after a forward crossing. Reject a failed bracket
 * rather than interpreting the discontinuity opposite the target as a return. */
function crossing(estimate: number, offset: (ms: number) => number) {
  let lo = Math.round(estimate) - 7 * DAY, hi = Math.round(estimate) + 7 * DAY;
  const a = offset(lo), b = offset(hi);
  if (!(a < 0 && a > -16 && b >= 0 && b < 16)) throw new Error("Solar return outside bracket");
  while (hi - lo > 1) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (offset(mid) < 0) lo = mid;
    else hi = mid;
  }
  if (!crossed(hi,offset)) throw new Error("Unresolved solar return");
  return hi;
}

/** Caller initializes Swiss Lahiri. The node mode has no effect on the Sun. */
const offsetAt = (target: number) => (ms: number) => solarError(lahiriMotion(julian(ms)[0],"Sun","mean").longitude,target);

export function isSolarCrossing(ms: number, target: number) {
  return crossed(ms,offsetAt(target));
}

export function solarArcCrossing(estimate: number, target: number) {
  return crossing(estimate,offsetAt(target));
}

// Same Hindu solar centre, no refraction, as the existing Panchanga. Resolve
// the phase at the return site, independently of the event's display zone.
function lightAtReturn(ms: number, jdUT1: number, site: Site) {
  try {
    const events=solarEvents(jdUT1-1.1,jdUT1+1.1,{...site,timezone:"Etc/UTC"});
    const last=events.filter(e=>e.at.jd<=jdUT1).at(-1);
    const next=events.find(e=>e.at.jd>jdUT1);
    if (!last || !next || last.kind===next.kind) return null;
    const light=last.kind==="sunrise"
      ? {sunrise:last.at.utc,sunset:next.at.utc}
      : {sunrise:next.at.utc,sunset:last.at.utc};
    return returnPhase(iso(ms),light) ? light : null;
  } catch {
    // A failed rise/set search must not discard an otherwise usable annual chart.
    return null;
  }
}

export function calculateVarshaphala(raw: unknown): Varshaphala {
  const input = normalizeVarshaInput(raw);
  initializeEngine();
  const offset = offsetAt(input.sun);
  const start = Date.parse(input.start), end = Date.parse(input.end);
  const nearest = crossing(start - offset(start) / 360 * YEAR,offset);
  let cursor = nearest <= start ? nearest : crossing(nearest - YEAR,offset);
  const years: Varshaphala["years"] = [];
  // At most two solar years can overlap this bounded interval.
  for (let i = 0; i < 2 && cursor < end; i++) {
    const next = i === 0 && nearest > start ? nearest : crossing(cursor + YEAR,offset);
    const [jdTT,jdUT1] = julian(cursor);
    const positions = lahiriPositions({jdTT,jdUT1},input);
    const chart={start:iso(cursor),end:iso(next),light:lightAtReturn(cursor,jdUT1,input),...positions};
    years.push({...chart,contacts:returnContacts(chart)});
    cursor = next;
  }
  const result = { method: VARSHA_METHOD, input, engineVersion: sweph.version(), years } as const;
  if (!validVarshaphala(result,input,result.engineVersion)) throw new Error("Invalid solar return coverage");
  return result;
}
