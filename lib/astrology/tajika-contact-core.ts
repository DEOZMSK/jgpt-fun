import { DateTime } from "luxon";
import type { Lord } from "./d1-links";
import { utcToJulianDays } from "./panchanga-core";
import { lahiriMotion } from "./positions-core";
import { CONTACT_LIMIT, CONTACT_METHOD, candidate, type Contact, type ReturnContacts } from "./tajika-contact";
import { additionalLegs, MEDIATION_METHOD, tajikaAspects, type TajikaPair } from "./tajika";
import type { SolarYear } from "./varshaphala";

type Motion = {longitude:number;speed:number};
type Sample = (name:Lord,ms:number)=>Motion;
const step = 6 * 3600000;

// First millisecond in the search direction satisfying a bracketed predicate.
function first(lo:number,hi:number,found:(t:number)=>boolean) {
  while (hi-lo>1) {
    const mid=lo+Math.floor((hi-lo)/2);
    if (found(mid)) hi=mid;
    else lo=mid;
  }
  return hi;
}

// Follow the current arc only. An exact angle after a station, a sign
// change or a reversal in relative motion belongs to a different arc.
export function traceContact(pair:TajikaPair,epoch:number,sample:Sample):Contact {
  if (!candidate(pair)) throw new RangeError("Invalid contact pair");
  return traceEligible(pair,epoch,sample);
}

function traceEligible(pair:TajikaPair,epoch:number,sample:Sample):Contact {
  const {key,a,b,aspect}=pair;
  const direction=aspect?.phase==="separating" ? -1 : 1;
  const result=(event:Contact["event"],t:number,planet:Lord|null=null):Contact=>({
    key,event,at:new Date(epoch+direction*t).toISOString(),planet,
  });
  if (!aspect || aspect.kind==="semi-sextile") throw new RangeError("Invalid contact pair");
  if (aspect.phase==="exact" || aspect.phase==="steady") return result(aspect.phase,0);
  const bodies=[a,b];
  for (const p of bodies) if (Math.abs(p.speed)<=1e-9) return result("station",0,p.name);
  const motion=(p:typeof a,t:number)=>sample(p.name,epoch+direction*t);
  // Unwrap around each original sign. The current step can overrun an
  // ingress, including Pisces/Aries, without a false zero in the gap.
  function degree(p:typeof a,t:number) {
    const d=motion(p,t).longitude-p.sign*30;
    return d>180 ? d-360 : d< -180 ? d+360 : d;
  }
  const side=Math.sign(b.degree-a.degree);
  const gap=(t:number)=>(degree(b,t)-degree(a,t))*side;
  const turned=(t:number)=>(motion(b,t).speed-motion(a,t).speed)*aspect.relative<=0;
  for (let from=0;from<CONTACT_LIMIT;from+=step) {
    let end=from+step;
    let stop:Contact["event"]="limit", planet:Lord|null=null;
    // Clip at extrema before looking for a sign exit or zero. A body can
    // cross a cusp and turn back within one step. The pair can also reach
    // equality twice in one step without either body changing direction.
    for (const p of bodies) {
      const station=(t:number)=>motion(p,t).speed*p.speed<=0;
      if (station(end)) {
        end=first(from,end,station);
        stop="station"; planet=p.name;
      }
    }
    if (turned(end)) {
      end=first(from,end,turned);
      stop="turn"; planet=null;
    }
    for (const p of bodies) {
      const outside=(t:number)=>Math.floor(motion(p,t).longitude/30)!==p.sign;
      if (outside(end)) {
        end=first(from,end,outside);
        stop="ingress"; planet=p.name;
      }
    }
    const distance=gap(end);
    if (stop!=="limit" && Math.abs(distance)<1e-8) return result("uncertain",end);
    if (distance<=0) {
      const t=first(from,end,v=>gap(v)<=0);
      if ((stop!=="limit" && t===end) || gap(t-1)<=0 || Math.abs(gap(t))>3e-7) return result("uncertain",t);
      return result(direction>0 ? "ithasala" : "eesarpha",t);
    }
    if (stop!=="limit") return result(stop,end,planet);
  }
  return result("limit",CONTACT_LIMIT);
}

export function returnContacts(year:Pick<SolarYear,"start"|"end"|"planets">):ReturnContacts {
  const epoch=Date.parse(year.start);
  const cache=new Map<number,{tt:number;values:Map<Lord,Motion>}>();
  const sample:Sample=(name,ms)=>{
    let entry=cache.get(ms);
    if (!entry) {
      entry={tt:utcToJulianDays(DateTime.fromMillis(ms,{zone:"UTC"}))[0],values:new Map()};
      cache.set(ms,entry);
    }
    let value=entry.values.get(name);
    if (!value) {
      // Classical planets only. The node option cannot change their positions.
      value=lahiriMotion(entry.tt,name,"mean");
      entry.values.set(name,value);
    }
    return value;
  };
  const pairs=tajikaAspects(year)?.pairs ?? [];
  const trace=(p:TajikaPair):Contact=>{
    try { return traceEligible(p,epoch,sample); }
    catch { return { key:p.key,event:"unavailable",at:null,planet:null }; }
  };
  return {method:CONTACT_METHOD,start:year.start,events:pairs.filter(candidate).map(trace),
    mediation:{method:MEDIATION_METHOD,extra:additionalLegs(pairs).map(trace)}};
}
