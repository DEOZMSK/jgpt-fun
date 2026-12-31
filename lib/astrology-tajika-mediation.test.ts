import assert from "node:assert/strict";
import test from "node:test";
import { DateTime } from "luxon";
import type { Lord } from "./astrology/d1-links";
import { calculateAstrology } from "./astrology/engine-core";
import { muddaInput, readMudda } from "./astrology/mudda";
import { calculateMudda } from "./astrology/mudda-core";
import { readMunthaYears } from "./astrology/muntha";
import { utcToJulianDays } from "./astrology/panchanga-core";
import { patyayini } from "./astrology/patyayini";
import { lahiriMotion } from "./astrology/positions-core";
import { questionTools } from "./astrology/question-tools";
import { additionalLegs, mediationCandidates, tajikaAspects } from "./astrology/tajika";
import { validContacts, type Contact } from "./astrology/tajika-contact";
import { annualMediation, annualMediationSummary, mediationSequence, mediationWindows } from "./astrology/tajika-mediation";
import { timingPlan } from "./astrology/timing-comparison";
import { annualHouses, solarOverlap, validVarshaphala, varshaInput } from "./astrology/varshaphala";
import { calculateVarshaphala } from "./astrology/varshaphala-core";

const cases=[
  {date:"1980-02-29",time:"03:14:15",timezone:"Australia/Sydney",latitude:-33.86,longitude:151.21,nodes:"mean"},
  {date:"1996-09-18",time:"14:50:00",timezone:"Asia/Kolkata",latitude:28.61,longitude:77.21,nodes:"true"},
] as const;
const samples=cases.map(b=>{
  const c=calculateAstrology({...b,place:"Synthetic",accuracy:"exact"});
  const plan=timingPlan("2026-12-26",b.timezone,b.nodes),input=varshaInput(c,plan,b);
  const data=readMunthaYears(c,input,calculateVarshaphala(input))!;
  return {c,input,data,plan,mudda:readMudda(data,calculateMudda(muddaInput(data)))!};
});
const rows=samples.flatMap(s=>s.data.rows);
const selected=[2,4,7,10,12];

function pattern(angles:Partial<Record<Lord,number>>,via:Lord) {
  const planets=rows[0].year.planets.map(p=>({...p,longitude:angles[p.name as Lord] ?? p.longitude}));
  const {pairs}=tajikaAspects({...rows[0].year,planets})!;
  return mediationCandidates(pairs).find(c=>c.via.name===via &&
    Object.hasOwn(angles,c.outer.a.name) && Object.hasOwn(angles,c.outer.b.name));
}

test("Hayana-ratna 3.5 and 3.6 examples use the in-sign degrees across different signs",()=>{
  assert.equal(pattern({Mercury:130,Moon:251,Jupiter:342},"Moon")?.kind,"nakta");
  assert.equal(pattern({Venus:16,Moon:36,Jupiter:100},"Jupiter")?.kind,"yamaya");
  // No requirement to be between the endpoints in the Charak X-13 example.
  const c=pattern({Mercury:15+44/60,Jupiter:37+43/60,Saturn:106+25/60},"Saturn")!;
  assert.equal(c.kind,"yamaya");
  assert.ok(Math.abs(c.left.aspect!.deviation-41/60)<1e-8);
  assert.ok(Math.abs(c.right.aspect!.deviation-522/60)<1e-8);
});

test("require two real legs within the mediator's individual orb and non-aspecting endpoints",()=>{
  const at=(degree:number)=>pattern({Moon:36,Mercury:16,Saturn:90+degree},"Saturn");
  assert.equal(at(15)?.kind,"yamaya");
  assert.equal(at(15.00001),undefined);
  assert.equal(pattern({Moon:36,Venus:16,Mercury:100},"Mercury"),undefined);
  assert.equal(pattern({Moon:36,Venus:16,Jupiter:40},"Jupiter"),undefined);
  // A direct sextile still excludes the triple when it misses the mutual orb.
  assert.equal(pattern({Mercury:1,Venus:81,Moon:191},"Moon"),undefined);
  // A mediator can be inside its own orb but outside both endpoint orbs.
  const c=pattern({Mercury:1,Venus:51,Moon:101},"Moon")!;
  assert.equal(c.kind,"nakta");
  assert.ok(!c.left.aspect!.withinMutual && !c.right.aspect!.withinMutual);
});

function control(date:string) {
  const [tt]=utcToJulianDays(DateTime.fromISO(date+"T06:00:00Z",{zone:"UTC"}));
  const input={...samples[0].input,start:date+"T07:00:00.000Z",end:date+"T08:00:00.000Z",
    sun:lahiriMotion(tt,"Sun","mean").longitude};
  const result=calculateVarshaphala(input);
  const year=result.years[0];
  assert.equal(year.start,date+"T06:00:00.000Z");
  const r={...rows[0],year,houses:annualHouses(year)};
  const pairs=tajikaAspects(year)!.pairs;
  const summary=annualMediationSummary(r,pairs,selected);
  return {input,result,year,pairs,hits:summary.matches,summary};
}

test("a real Yamaya needs one extra leg without changing the mutual-orb list or accepting forged coverage",()=>{
  const {input,result,year,pairs,hits}=control("2026-01-04");
  const {contacts}=year, {mediation}=contacts;
  assert.deepEqual(hits.map(h=>[h.kind,h.via.name,h.sequence]),[["yamaya","Saturn","mixed"]]);
  assert.deepEqual(additionalLegs(pairs).map(p=>p.key),["Mercury-Saturn"]);
  const [extra]=mediation.extra;
  assert.equal(extra.event,"eesarpha");
  assert.equal(extra.key,"Mercury-Saturn");
  assert.equal(contacts.events.some(e=>e.key===extra.key),false);
  const [jd]=utcToJulianDays(DateTime.fromISO(extra.at!,{zone:"UTC"}));
  const deg=(name:Lord)=>lahiriMotion(jd,name,"mean").longitude%30;
  assert.ok(Math.abs(deg("Saturn")-deg("Mercury"))<1e-6);
  assert.ok(validVarshaphala(result,input,result.engineVersion));
  for (const altered of [[],[extra,extra],[{...extra,at:year.end}],[{...extra,event:"ithasala"}],
    [{...extra,key:"Moon-Saturn"}],[{...extra,at:null}],[null]]) {
    const changed={...contacts,mediation:{...mediation,extra:altered}};
    assert.equal(validVarshaphala({...result,years:[{...year,contacts:changed}]},input,result.engineVersion),false);
  }
  assert.ok(!validContacts({...contacts,mediation:undefined},year));
  assert.ok(!validContacts({...contacts,mediation:{...mediation,method:"old"}},year));
});

test("a station is not an exact contact and measured speeds need not follow traditional rank",()=>{
  const {hits,summary}=control("2026-07-19");
  const c=hits.find(h=>h.via.name==="Mercury")!;
  assert.equal(c.kind,"nakta");
  assert.equal(c.sequence,"incomplete");
  assert.equal(c.measured,null);
  assert.deepEqual(c.legs.map(leg=>leg.event.event),["station","station"]);
  assert.ok(summary.incomplete>0 && summary.confirmed<=summary.pairs-2);
  assert.ok(!summary.shared.some(s=>c.legs.some(l=>l.event.key===s.pair.key)));
  const complete=control("2026-02-21").summary;
  const linked=complete.matches.find(h=>h.linked.length)!;
  assert.equal(complete.linked,1);
  // Gemini rises. Mercury rules the first house, the Moon rules the second.
  assert.deepEqual([linked.kind,linked.other,linked.linked,linked.sequence],["yamaya","Moon",[2],"past"]);
});

test("simultaneity, exact at return, interruptions and unavailable data stay distinct",()=>{
  const t=rows[0].year.start;
  const e:Contact={key:"x",event:"exact",at:t,planet:null};
  const later:Contact={...e,event:"ithasala",at:rows[0].year.end};
  assert.equal(mediationSequence(e,e,t),"simultaneous");
  assert.equal(mediationSequence(e,later,t),"at-return");
  assert.equal(mediationSequence(later,{...later,at:rows[1].year.end},t),"future");
  for (const event of ["ingress","station","steady","turn","limit","unavailable","uncertain"] as const) {
    assert.equal(mediationSequence({...e,event},e,t),"incomplete");
  }
});

test("Sydney and Delhi distinguish a background configuration from a link to the question",()=>{
  const summaries=rows.map(r=>annualMediationSummary(r,tajikaAspects(r.year)!.pairs,selected));
  const groups=summaries.map(s=>s.matches);
  assert.deepEqual(summaries.map(s=>[s.background,s.incomplete,s.linked,s.pairs,s.confirmed]),[
    [0,0,0,0,0], [3,0,0,4,4], [1,0,0,2,2],
  ]);
  assert.deepEqual(summaries.map(s=>s.shared.map(c=>[c.pair.key,c.uses])),[[],[["Sun-Moon",3]],[]]);
  assert.deepEqual(groups.map(g=>g.length),[0,3,1]);
  assert.ok(groups.flat().every(c=>c.kind==="nakta" && c.via.name==="Moon" && !c.linked.length));
  assert.deepEqual(groups.flat().map(c=>c.sequence),["mixed","mixed","past","mixed"]);
  assert.deepEqual(groups[1].map(c=>c.other),[null,null,"Sun"]);
  const eighth=annualMediationSummary(rows[1],tajikaAspects(rows[1].year)!.pairs,[8]);
  assert.deepEqual(eighth.matches[2].linked,[8]);
  assert.deepEqual([eighth.linked,eighth.background,eighth.confirmed],[1,2,4]);
  for (const c of groups.flat()) assert.ok(c.legs[0].event.at!<c.legs[1].event.at!);
});

test("one unavailable shared leg makes every dependent pattern incomplete, including a house link",()=>{
  const row=rows[1], block=row.year.contacts;
  const missing=(e:Contact):Contact=>e.key==="Sun-Moon" ? {...e,event:"unavailable",at:null,planet:null} : e;
  const contacts={...block,events:block.events.map(missing),
    mediation:{...block.mediation,extra:block.mediation.extra.map(missing)}};
  assert.ok(validContacts(contacts,row.year));
  const result=annualMediationSummary({...row,year:{...row.year,contacts}},tajikaAspects(row.year)!.pairs,[8]);
  assert.deepEqual(result.matches[2].linked,[8]);
  assert.deepEqual([result.incomplete,result.linked,result.background],[3,0,0]);
  assert.deepEqual([result.pairs,result.confirmed,result.shared.length],[4,3,0]);
});

test("annual periods count the endpoints on opposite clocks and the mediator as an included subset",()=>{
  const values=[];
  for (const {data,plan,mudda} of samples) for (const [i,r] of data.rows.entries()) {
    const pat=patyayini(r.year);
    assert.equal(pat.issue,null);
    for (const w of [plan.windows[0],plan.windows[2]]) {
      const bounds=solarOverlap(r.year,w);
      if (!bounds) continue;
      for (const c of annualMediation(r,tajikaAspects(r.year)!.pairs,selected)) {
        const t=mediationWindows(c,pat.periods,mudda[i],bounds)!;
        assert.equal(mediationWindows(c,[],mudda[i],bounds),null);
        assert.equal(mediationWindows({...c,sequence:"incomplete"},pat.periods,mudda[i],bounds),null);
        assert.ok(t.full<=t.elapsed && t.spans.every((p,j)=>p.start>=bounds.start && p.end<=bounds.end &&
          (j===0 || t.spans[j-1].end<=p.start)));
        values.push([t.elapsed,t.full]);
      }
    }
  }
  assert.deepEqual(values,[[693073164,151855453],[652254578,0],[774657952,0],[113128844,24093125],[97626953,0]]);
});

test("only explicit names activate the workshop mediation request",()=>{
  const ask=(s:string)=>questionTools(samples[0].c.charts.D1,s)!;
  for (const name of ["Накта","Ямая","Накту и Ямаю","Nakta yoga","Yamayā"]) {
    const r=ask(name);
    assert.ok(r.asksMediation && r.asksVarsha && r.needsTiming);
  }
  for (const s of ["Naktal","яма","Yamayama","самая"]) assert.ok(!ask(s).asksMediation);
});
