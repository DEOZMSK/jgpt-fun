import { compareAnnualPeriods, type AnnualPart, type AnnualPeriod } from "./annual-dasha";
import { CLASSICAL, type Lord } from "./d1-links";
import type { Bounds, SolarYear } from "./varshaphala";

export const TAJIKA_METHOD = "tajika-lahiri-return-mutual-orb-v1";
export const MEDIATION_METHOD = "tajika-charak-mediator-orb-v1";

// Rao §28.2. Index by the shorter sign distance, never by the nearest angle.
// The 2/12 semi-sextile is neutral. There is no 6/8 aspect in this profile.
const aspects = [
  "conjunction", "semi-sextile", "sextile", "square", "trine", null, "opposition",
] as const;
const nature = {
  conjunction:"strong-tense", "semi-sextile":"neutral", sextile:"weak-friendly",
  square:"weak-tense", trine:"strong-friendly", opposition:"strong-tense",
} as const;
const orbs: Record<Lord,number> = {
  Sun:15, Moon:12, Mars:8, Mercury:7, Jupiter:9, Venus:7, Saturn:9,
};
const precision = 1e-9;

type Body = { name:Lord; sign:number; degree:number; speed:number; orb:number };
type Active = Pick<AnnualPart,"major"|"sub">;

export function tajikaBySign(from: number, to: number) {
  const offset = Math.abs(from-to);
  const steps = Math.min(offset,12-offset);
  return { steps, kind:aspects[steps] };
}

function link(a: Body, b: Body) {
  const {steps,kind} = tajikaBySign(a.sign,b.sign);
  const pair = { a, b, key:a.name+"-"+b.name };
  if (kind===null) return {...pair, aspect:null};

  // Difference from the exact directed aspect within these signs. This
  // avoids discontinuities at the zodiac seam and at exact opposition.
  const delta = b.degree-a.degree;
  const deviation = Math.abs(delta);
  const relative = b.speed-a.speed;
  const phase = deviation<=precision ? "exact" : Math.abs(relative)<=precision ? "steady"
    : delta*relative<0 ? "applying" : "separating";
  const mutualOrb = Math.min(a.orb,b.orb);
  const meanOrb = (a.orb+b.orb)/2;
  return {...pair, aspect:{
    kind, nature:nature[kind], angle:steps*30, deviation, relative, phase, mutualOrb, meanOrb,
    withinMutual:deviation<=mutualOrb+precision, withinMean:deviation<=meanOrb+precision,
  } as const};
}

export type TajikaPair = ReturnType<typeof link>;

// Charak ch. X uses traditional relative motion to classify the third
// planet. Measured velocities still determine each physical contact.
const order:Lord[]=["Moon","Mercury","Venus","Sun","Mars","Jupiter","Saturn"];

function mediatorKind(a:number,m:number,b:number):"nakta"|"yamaya"|null {
  if (m>Math.max(a,b)+precision) return "nakta";
  if (m<Math.min(a,b)-precision) return "yamaya";
  return null;
}

export function mediationCandidates(pairs:TajikaPair[]) {
  const found=[];
  const leg=(outer:Body,m:Lord)=>pairs.find(p=>
    (p.a.name===m && p.b.name===outer.name) || (p.b.name===m && p.a.name===outer.name));
  for (const outer of pairs) {
    // 2/12 and 6/8 only. Missing the orb of a real aspect is insufficient.
    if (outer.aspect && outer.aspect.kind!=="semi-sextile") continue;
    const {a,b}=outer;
    for (const m of order) {
      const kind=mediatorKind(-order.indexOf(a.name),-order.indexOf(m),-order.indexOf(b.name));
      if (!kind) continue;
      const left=leg(a,m),right=leg(b,m);
      if (!left || !right) continue;
      const via=left.a.name===m ? left.a : left.b;
      // Each leg uses the mediator's own deeptamsha, even if the other
      // planet has a smaller orb. Never widen the ordinary pair list.
      if (![left,right].every(p=>p.aspect && p.aspect.kind!=="semi-sextile" &&
          p.aspect.deviation<=via.orb+precision)) continue;
      const measured=mediatorKind(Math.abs(a.speed),Math.abs(via.speed),Math.abs(b.speed));
      found.push({kind,outer,via,left,right,measured});
    }
  }
  return found;
}

export function additionalLegs(pairs:TajikaPair[]) {
  const needed=new Set(mediationCandidates(pairs).flatMap(c=>[c.left.key,c.right.key]));
  return pairs.filter(p=>needed.has(p.key) && !p.aspect?.withinMutual);
}

/** The chart was validated by readMunthaYears. Only seven moving bodies
 * participate. Rebuild in canonical order so every pair appears once. */
export function tajikaAspects<T extends Pick<SolarYear,"start"|"end"|"planets">>(year:T) {
  if (!Array.isArray(year.planets)) return null;
  const bodies:Body[] = [];
  for (const name of CLASSICAL) {
    const items = year.planets.filter(p=>p?.name===name);
    if (items.length!==1) return null;
    const { longitude, speed } = items[0];
    if (!Number.isFinite(longitude) || longitude<0 || longitude>=360 || !Number.isFinite(speed)) return null;
    bodies.push({name,sign:Math.floor(longitude/30),degree:longitude%30,speed,orb:orbs[name]});
  }
  const pairs = bodies.flatMap((a,i)=>bodies.slice(i+1).map(b=>link(a,b)));
  return {method:TAJIKA_METHOD,start:year.start,end:year.end,pairs};
}

/** One endpoint from each clock. Repeated lords, Lagna and nodes cannot
 * produce a self-aspect or a substitute lord. Keep neutral contacts distinct. */
export function betweenClocks(pairs: TajikaPair[], pat: Active, mudda: Active) {
  const contains = (p:Active,n:Lord)=>p.major===n || p.sub===n;
  return pairs.filter(({a,b})=>
    (contains(pat,a.name) && contains(mudda,b.name)) ||
    (contains(pat,b.name) && contains(mudda,a.name)));
}

/** Bound the join to a single return year. A new year needs new aspects. */
export function tajikaIntervals(chart: NonNullable<ReturnType<typeof tajikaAspects>>,
  pat: AnnualPeriod[], mudda: AnnualPeriod[], range: Bounds) {
  const coversYear = (ps:AnnualPeriod[])=>ps[0]?.start===chart.start && ps.at(-1)?.end===chart.end;
  if (!coversYear(pat) || !coversYear(mudda) || range.start<chart.start || range.end>chart.end) return null;
  const comparison = compareAnnualPeriods(pat,mudda,range);
  if (!comparison) return null;
  return comparison.segments.map(({start,end,left,right})=>({
    start,end,pat:left,mudda:right,
    contacts:betweenClocks(chart.pairs,left,right).filter(p=>p.aspect?.withinMutual),
  }));
}
