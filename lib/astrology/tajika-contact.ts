import type { Lord } from "./d1-links";
import { additionalLegs, MEDIATION_METHOD, tajikaAspects, type TajikaPair } from "./tajika";
import type { Bounds, SolarYear } from "./varshaphala";

export const CONTACT_METHOD = "tajika-mutual-same-sign-arc-v1";
export const CONTACT_LIMIT_DAYS = 120;
export const CONTACT_LIMIT = CONTACT_LIMIT_DAYS * 86400000;
export type ContactEvent = "ithasala" | "eesarpha" | "exact" | "steady" | "station" |
  "ingress" | "turn" | "limit" | "uncertain" | "unavailable";
export type Contact = { key:string; event:ContactEvent; at:string|null; planet:Lord|null };
export type ReturnContacts = {
  method:typeof CONTACT_METHOD; start:string; events:Contact[];
  mediation:{method:typeof MEDIATION_METHOD;extra:Contact[]};
};

export function candidate(p:TajikaPair) {
  return !!p.aspect?.withinMutual && p.aspect.kind!=="semi-sextile";
}

export function contactPairs(year:Pick<SolarYear,"start"|"end"|"planets">) {
  return tajikaAspects(year)?.pairs.filter(candidate) ?? [];
}

export function verifiedContact(c:Contact) {
  return c.event==="ithasala" || c.event==="eesarpha" || c.event==="exact";
}

// The two annual clocks already partition this range into disjoint slices.
// A second pair in a slice never adds the same elapsed time twice.
export function contactCoverage(block:ReturnContacts, segments:(Bounds & {contacts:TajikaPair[]})[], lord?:Lord) {
  const verified=new Set(block.events.filter(verifiedContact).map(e=>e.key));
  let count=0, ms=0, lunar=0, withLord=0;
  for (const s of segments) {
    const pairs=s.contacts.filter(p=>verified.has(p.key));
    if (!pairs.length) continue;
    count++;
    ms+=Date.parse(s.end)-Date.parse(s.start);
    if (pairs.some(p=>p.a.name==="Moon" || p.b.name==="Moon")) lunar++;
    if (lord && pairs.some(p=>p.a.name===lord || p.b.name===lord)) withLord++;
  }
  return {count,ms,lunar,withLord};
}

// Match the canonical annual pair set, direction, time range and stop reason.
// The browser checks structure and consistency, not the native ephemeris.
export function validContacts(raw:unknown, year:Pick<SolarYear,"start"|"end"|"planets">) {
  const block=raw as ReturnContacts;
  if (!block || block.method!==CONTACT_METHOD || block.start!==year.start || Object.keys(block).length!==4 ||
      block.mediation?.method!==MEDIATION_METHOD || Object.keys(block.mediation).length!==2) return false;
  const chart=tajikaAspects(year);
  return !!chart && validEvents(block.events,chart.pairs.filter(candidate),year.start) &&
    validEvents(block.mediation.extra,additionalLegs(chart.pairs),year.start);
}

function validEvents(events:Contact[],expected:TajikaPair[],start:string) {
  if (!Array.isArray(events) || expected.length!==events.length) return false;
  return expected.every((p,i)=>{
    const c=events[i];
    if (!c || Object.keys(c).length!==4 || c.key!==p.key) return false;
    const {event,at,planet}=c;
    const phase=p.aspect!.phase;
    if (event==="unavailable") return at===null && planet===null;
    if (typeof at!=="string" || at.length!==24 || !Number.isFinite(Date.parse(at)) || new Date(at).toISOString()!==at) return false;
    if (phase==="exact" || phase==="steady") return event===phase && at===start && planet===null;
    const forward=phase==="applying";
    const elapsed=(Date.parse(at)-Date.parse(start))*(forward ? 1 : -1);
    if (elapsed<0 || elapsed>CONTACT_LIMIT) return false;
    if (event==="station" || event==="ingress") return planet===p.a.name || planet===p.b.name;
    if (planet!==null) return false;
    if (event==="limit") return elapsed===CONTACT_LIMIT;
    if (event==="uncertain") return true;
    return elapsed>0 && (event==="turn" || event===(forward ? "ithasala" : "eesarpha"));
  });
}
