import { annualSlice, type AnnualPeriod } from "./annual-dasha";
import { signLord, type Lord } from "./d1-links";
import type { MunthaRow } from "./muntha";
import { annualRelation, panchavargiya, type AnnualStrength } from "./panchavargiya";
import { transitHouse } from "./transit-contract";
import { returnPhase, solarOverlap, type Bounds } from "./varshaphala";

export const VARSHESHA_METHOD = "varshesha-charak-signs-v1";
type Phase = "day" | "night";
// Rao §28.6, table 73. Indexed from Aries.
const trirashi: Record<Phase, Lord[]> = {
  day: ["Sun","Venus","Saturn","Venus","Jupiter","Moon","Mercury","Mars","Saturn","Mars","Jupiter","Moon"],
  night: ["Jupiter","Moon","Mercury","Mars","Sun","Venus","Saturn","Venus","Saturn","Mars","Jupiter","Moon"],
};

type Candidate = {
  name: Lord; house: number; aspect: ReturnType<typeof annualRelation>;
  total: number; roles: number[]; moonRestricted: boolean;
};
const eps = 1e-9;

function rank(pool: Candidate[]) {
  const top = Math.max(...pool.map(c=>c.total));
  const tied = pool.filter(c=>top-c.total<=eps);
  const count = Math.max(...tied.map(c=>c.roles.length));
  const leaders = tied.filter(c=>c.roles.length===count);
  return { leader:leaders.length===1 ? leaders[0] : null, byRoles:tied.length>1 };
}

// Same scores, changing the selection priority only. Not Rao's own scoring method.
function friendlyFirst(candidates: Candidate[], first: Lord) {
  const friendly = candidates.filter(c=>c.aspect==="friendly");
  if (friendly.length) return rank(friendly).leader;
  const tense = candidates.filter(c=>c.aspect==="tense");
  if (tense.length) return rank(tense).leader;
  const strong = candidates.filter(c=>c.total>=15);
  return strong.length ? rank(strong).leader : candidates.find(c=>c.name===first)!;
}

export function selectVarshesha(strengths: AnnualStrength[], rising: number, natal: number, muntha: Lord, phase: Phase) {
  const luminary = strengths.find(p=>p.name===(phase==="day" ? "Sun" : "Moon"))!;
  const offices = [luminary.divisions.kshetra, signLord(natal), muntha, signLord(rising), trirashi[phase][rising]];
  const candidates = [...new Set(offices)].map<Candidate>(name=>{
    const {total,divisions} = strengths.find(p=>p.name===name)!;
    const house = transitHouse(divisions.sign,rising);
    const roles = offices.flatMap((p,i)=>p===name ? [i] : []);
    return {name,total,roles,house,aspect:annualRelation(divisions.sign,rising),moonRestricted:false};
  }).sort((a,b)=>b.total-a.total);

  // Charak VII. Use opposition for the night "full aspect" exception.
  const moon = candidates.find(c=>c.name==="Moon");
  if (moon) {
    const special = (rising===3 && moon.house===1) || (phase==="night" && moon.house===7 && offices[4]==="Moon");
    moon.moonRestricted = !special || candidates[0].total-moon.total>eps;
  }
  const sensitivity = friendlyFirst(candidates,offices[0]);
  const aspects = candidates.filter(c=>c.aspect!=="neutral");
  const eligible = aspects.filter(c=>!c.moonRestricted);
  const equal = candidates.length===5 && candidates.every(c=>
    candidates[0].total-c.total<=eps && candidates[0].aspect===c.aspect);
  const fallback = !aspects.length ? "none" as const : candidates[0].total<5 ? "weak" as const : equal ? "equal" as const : null;
  const common = {phase,offices,candidates,sensitivity};
  if (fallback) {
    const ruler = candidates.find(c=>c.name===muntha)!;
    return { ...common, reason:ruler.moonRestricted ? "moon" as const : fallback, lord:ruler.moonRestricted ? null : ruler };
  }
  // Do not invent an Ithasala or silently break a tie in array order.
  if (!eligible.length) return { ...common, reason:"moon" as const, lord:null };
  const {leader,byRoles} = rank(eligible);
  return { ...common, reason:!leader ? "tie" as const : byRoles ? "roles" as const : "strength" as const, lord:leader };
}

export function varshesha({year,muntha}: MunthaRow) {
  const strengths = panchavargiya(year);
  if (!strengths) return null;
  const phase = returnPhase(year.start,year.light);
  const choice = phase && selectVarshesha(strengths,Math.floor(year.ascendant/30),muntha.natalSign,muntha.ruler,phase);
  return { method:VARSHESHA_METHOD, strengths, choice };
}

/** Clip to this return and window before counting either level, including
 * a self-subperiod exactly once. Do not interpret missing periods as zero. */
export function lordPeriods(periods: AnnualPeriod[], bounds: Bounds, name: Lord) {
  const parts = annualSlice(periods,bounds);
  if (parts.at(-1)?.end!==bounds.end || parts.some((p,i)=>
    p.start>=p.end || p.start!==(i ? parts[i-1].end : bounds.start))) return null;
  const matches = parts.filter(p=>p.major===name || p.sub===name);
  const ms = matches.reduce((sum,p)=>sum+(Date.parse(p.end)-Date.parse(p.start)),0);
  return { matches, ms };
}

type Coverage = NonNullable<ReturnType<typeof lordPeriods>>;
export function sharedLordTimes(a: Coverage, b: Coverage) {
  const spans: Bounds[] = [];
  for (const left of a.matches) for (const right of b.matches) {
    const hit = solarOverlap(left,right);
    if (!hit) continue;
    const last = spans.at(-1);
    if (last?.end===hit.start) last.end=hit.end;
    else spans.push(hit);
  }
  return spans;
}
