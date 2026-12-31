import { compareAnnualPeriods, type AnnualPart, type AnnualPeriod } from "./annual-dasha";
import type { Lord } from "./d1-links";
import type { MunthaRow } from "./muntha";
import { mediationCandidates, type TajikaPair } from "./tajika";
import { verifiedContact, type Contact } from "./tajika-contact";
import type { Bounds } from "./varshaphala";

type Candidate = ReturnType<typeof mediationCandidates>[number];
type Sequence = "incomplete"|"simultaneous"|"at-return"|"past"|"future"|"mixed";

/** A geometric pattern need not complete both legs. Sort only actual
 * contacts, never the times of stations, ingresses or search cutoffs. */
export function mediationSequence(left:Contact,right:Contact,start:string):Sequence {
  if (!verifiedContact(left) || !verifiedContact(right) || !left.at || !right.at) return "incomplete";
  if (left.at===right.at) return "simultaneous";
  if (left.at===start || right.at===start) return "at-return";
  if (left.at<start && right.at<start) return "past";
  if (left.at>start && right.at>start) return "future";
  return "mixed";
}

export function annualMediation(row:MunthaRow,pairs:TajikaPair[],selected:number[]) {
  const {year,houses}=row;
  const traces=new Map([...year.contacts.events,...year.contacts.mediation.extra].map(e=>[e.key,e]));
  const rules=(lord:Lord)=>houses.filter(h=>h.lord===lord).map(h=>h.number);
  const focus=(lord:Lord)=>rules(lord).filter(n=>selected.includes(n));
  const rising=houses[0].lord;
  return mediationCandidates(pairs).map(c=>{
    const {a,b}=c.outer;
    const other=a.name===rising ? b.name : b.name===rising ? a.name : null;
    const left=traces.get(c.left.key),right=traces.get(c.right.key);
    if (!left || !right) throw new Error("Missing validated mediation contact");
    const sequence=mediationSequence(left,right,year.start);
    const legs=[{body:a,pair:c.left,event:left},{body:b,pair:c.right,event:right}];
    if (sequence!=="incomplete" && left.at && right.at && left.at>right.at) legs.reverse();
    return {...c,legs,sequence,other,
      // A mediator ruling a selected house is not an endpoint.
      linked:other ? focus(other) : [],
      roles:[a,c.via,b].map(p=>({body:p,houses:rules(p.name),selected:focus(p.name)})),
    };
  });
}

/** A pair has one trace per solar return, even if several patterns reuse it.
 * Keep the individual legs visible, but never count a stopping point as a contact. */
export function annualMediationSummary(row:MunthaRow,pairs:TajikaPair[],selected:number[]) {
  const matches=annualMediation(row,pairs,selected);
  const unique=new Set<string>();
  const contacts=new Map<string,{pair:TajikaPair;uses:number}>();
  let linked=0, background=0, incomplete=0;
  for (const m of matches) {
    if (m.sequence==="incomplete") incomplete++;
    else if (m.linked.length) linked++;
    else background++;
    for (const {event,pair} of m.legs) {
      unique.add(event.key);
      if (!verifiedContact(event) || !event.at) continue;
      const existing=contacts.get(event.key);
      if (existing) existing.uses++;
      else contacts.set(event.key,{pair,uses:1});
    }
  }
  const shared=[...contacts.values()].filter(c=>c.uses>1);
  return {matches,linked,background,incomplete,pairs:unique.size,confirmed:contacts.size,shared};
}

function active(part:AnnualPart,lord:Lord) {
  return part.major===lord || part.sub===lord;
}

/** Exploratory clock comparison only. Opposite clocks must cover distinct
 * endpoints. The third body is optional and never substitutes for either. */
export function mediationWindows(c:Candidate & {sequence:Sequence},pat:AnnualPeriod[],mudda:AnnualPeriod[],range:Bounds) {
  if (c.sequence==="incomplete") return null;
  const comparison=compareAnnualPeriods(pat,mudda,range);
  if (!comparison) return null;
  const a=c.outer.a.name,b=c.outer.b.name;
  const spans:(Bounds & {allThree:boolean})[]=[];
  let elapsed=0,full=0;
  for (const {start,end,left,right} of comparison.segments) {
    if (!(active(left,a) && active(right,b)) && !(active(left,b) && active(right,a))) continue;
    const allThree=active(left,c.via.name) || active(right,c.via.name);
    const ms=Date.parse(end)-Date.parse(start);
    elapsed+=ms;
    if (allThree) full+=ms;
    const last=spans.at(-1);
    if (last?.end===start && last.allThree===allThree) last.end=end;
    else spans.push({start,end,allThree});
  }
  return {elapsed,full,spans};
}
