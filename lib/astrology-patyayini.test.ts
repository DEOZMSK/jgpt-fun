import assert from "node:assert/strict";
import test from "node:test";
import { DateTime } from "luxon";
import { annualAt, annualSlice, compareAnnualPeriods, compareLords, type AnnualPeriod } from "./astrology/annual-dasha";
import { calculateAstrology } from "./astrology/engine-core";
import { muddaInput, readMudda } from "./astrology/mudda";
import { calculateMudda } from "./astrology/mudda-core";
import { readMunthaYears } from "./astrology/muntha";
import { patyayini } from "./astrology/patyayini";
import { questionTools } from "./astrology/question-tools";
import { timingPlan } from "./astrology/timing-comparison";
import { varshaInput, type Bounds, type SolarYear } from "./astrology/varshaphala";
import { calculateVarshaphala } from "./astrology/varshaphala-core";

const DAY = 86_400_000;
const iso = (ms:number) => new Date(ms).toISOString();
const span = (p:Bounds) => Date.parse(p.end)-Date.parse(p.start);
function read(year:SolarYear) {
  const d = patyayini(year);
  assert.equal(d.issue,null);
  return d;
}
const examples = [
  {date:"1980-02-29",time:"03:14:15",timezone:"Australia/Sydney",latitude:-33.86,longitude:151.21,nodes:"mean"},
  {date:"1996-09-18",time:"14:50:00",timezone:"Asia/Kolkata",latitude:28.61,longitude:77.21,nodes:"true"},
] as const;
const charts = examples.map(b=>calculateAstrology({...b,accuracy:"exact",place:"Synthetic"}));
function run(c: typeof charts[number], site=c.birth) {
  const plan = timingPlan("2026-12-26",c.birth.timezone,c.birth.nodes);
  const input = varshaInput(c,plan,site);
  const data = readMunthaYears(c,input,calculateVarshaphala(input))!;
  const mudda = readMudda(data,calculateMudda(muddaInput(data)))!.flat();
  const years = data.rows.map(r=>r.year);
  const pat = years.flatMap(y=>read(y).periods);
  return {plan,years,pat,mudda};
}
const [s,d] = charts.map(c=>run(c));
const order = ["Venus","Mercury","Moon","Saturn","Lagna","Jupiter","Sun","Mars"];
function table(minutes=[98,287,289,390,434,659,1025,1433]) {
  const year = d.years[0];
  const start = "1993-06-01T08:00:04.000Z";
  const planets = year.planets.map(p=>{
    const i = order.indexOf(p.name);
    return {...p,longitude:i<0 ? minutes[0]/60 : i*30+minutes[i]/60};
  }).reverse();
  return {...year,start,end:iso(Date.parse(start)+365.25*DAY),ascendant:120+minutes[4]/60,planets};
}

test("Rao table 75, printed minutes and 365.2425 days, independently of ephemeris precision",()=>{
  const {weights,reference,periods,driftMs} = read(table());
  assert.deepEqual(weights.map(p=>p.lord),order);
  assert.deepEqual(weights.map(p=>Math.round(60*p.gap)),[98,189,2,101,44,225,366,408]);
  assert.deepEqual(reference.map(p=>+(span(p)/DAY).toFixed(2)),[24.98,48.17,0.51,25.74,11.21,57.35,93.29,103.99]);
  assert.equal(+(span(reference[0].parts[2])/DAY).toFixed(5),0.03486);
  assert.equal(driftMs,648000);
  const july = annualAt(reference,"1993-07-24T12:00:00.000Z")!;
  assert.deepEqual([july.major,july.sub],["Mercury","Sun"]);
  assert.equal(july.start,"1993-07-15T04:05:19.327Z");
  assert.equal(july.end,"1993-07-27T11:22:29.417Z");
  assert.equal(annualAt(reference,reference[0].end)?.major,"Mercury");
  assert.equal(annualAt(periods,reference[0].end)?.major,"Venus");
  assert.equal(annualAt(reference,reference[7].end),undefined);
  assert.equal(annualAt(periods,reference[7].end)?.major,"Mars");
});

test("Swiss example 122 reproduces the annual order and July Mercury, without rounding to the printed chart",()=>{
  const c=calculateAstrology({date:"1972-06-01",time:"04:16:00",timezone:"Asia/Kolkata",latitude:16.25,longitude:81.2,
    nodes:"mean",accuracy:"exact",place:"Example 122"});
  const y=calculateVarshaphala(varshaInput(c,timingPlan("1993-06-02",c.birth.timezone,c.birth.nodes),c.birth)).years[0];
  const {weights,periods}=read(y);
  assert.deepEqual(weights.map(w=>w.lord),order);
  assert.ok(Math.abs(weights[4].degrees*60-435.405)<0.01);
  assert.equal(annualAt(periods,"1993-07-24T12:00:00.000Z")?.major,"Mercury");
});

test("Every return restarts the rotated sequence, half open and continuous to the millisecond",()=>{
  for(const year of [...s.years,...d.years]) {
    const {weights,periods}=read(year);
    assert.equal(periods.length,8);
    assert.equal(periods[0].start,year.start);
    assert.equal(periods.at(-1)!.end,year.end);
    assert.equal(annualAt(periods,year.end),undefined);
    for(const [i,p] of periods.entries()) {
      assert.equal(p.parts.length,8);
      assert.ok(Math.abs(span(p)-weights[i].share*span(year))<=1);
      for(const [j,a] of p.parts.entries()) {
        const w=weights[(i+j)%8];
        assert.equal(a.sub,w.lord);
        assert.ok(Math.abs(span(a)-w.share*weights[i].share*span(year))<=1);
        assert.equal(annualAt(periods,a.start),a);
        assert.equal(annualAt(periods,iso(Date.parse(a.end)-1)),a);
      }
    }
  }
  const t=Date.parse(s.years[1].start);
  const slice=annualSlice(s.pat,{start:iso(t-1),end:iso(t+1)});
  assert.deepEqual(slice.map(p=>[p.major,p.sub,span(p)]),[["Venus","Mercury",1],["Mars","Mars",1]]);
});

test("Ties, invalid data, zero weights and small real differences do not create invented periods",()=>{
  const bad=table([98,98,289,390,434,659,1025,1433]);
  assert.equal(patyayini(bad).issue,"tied-degrees");
  const near=read(table([98,98.0001,289,390,434,659,1025,1433]));
  assert.equal(near.periods.length,8);
  const y=table([0,287,289,390,434,659,1025,1433]);
  const zero=read(y);
  assert.equal(zero.weights[0].share,0);
  assert.equal(zero.periods.length,7);
  assert.equal(zero.periods.flatMap(p=>p.parts).length,49);
  assert.equal(zero.periods[0].start,y.start);
  for(const patch of [{planets:y.planets.filter(p=>p.name!=="Sun")},{planets:[...y.planets,...y.planets]},
    {ascendant:NaN},{ascendant:360},{end:y.start}]) assert.equal(patyayini({...y,...patch}).issue,"invalid-chart");
});

test("A common planet across levels is distinct from matching the complete pair. Reject missing or repeated time",()=>{
  const x=s.pat[0].parts[0];
  assert.deepEqual(compareLords({...x,major:"Mars",sub:"Lagna"},{...x,major:"Sun",sub:"Mars"}),
    {major:false,sub:false,both:false,shared:["Mars"]});
  assert.deepEqual(compareLords(x,x).shared,["Mars"]);
  assert.equal(compareAnnualPeriods(s.pat.slice(0,8),s.mudda,s.plan),null);
  assert.equal(compareAnnualPeriods(s.pat,[...s.mudda,...s.mudda],s.plan),null);
  const same=compareAnnualPeriods(s.pat,s.pat,s.plan)!;
  assert.equal(same.both,same.total);
  assert.equal(same.shared,same.total);
});

test("Relocation on both charts compares real durations across DST and the return, not a vote per segment",()=>{
  for(const [i,{plan,pat,mudda}] of [s,d].entries()) {
    const pair=(ps:AnnualPeriod[],u:string)=>{
      const part=annualAt(ps,u)!;
      return [part.major,part.sub].join("/");
    };
    const dates=["2026-12-26","2027-06-26"].map(date=>DateTime.fromISO(date+"T12:00",{zone:plan.zone}).toUTC().toISO()!);
    assert.deepEqual(dates.map(u=>[pair(pat,u),pair(mudda,u)]),i===0
      ? [["Mercury/Mars","Saturn/Jupiter"],["Sun/Sun","Rahu/Rahu"]]
      : [["Venus/Lagna","Mars/Mars"],["Saturn/Lagna","Mercury/Mercury"]]);
    const all=compareAnnualPeriods(pat,mudda,plan)!;
    const parts=plan.windows.map(w=>compareAnnualPeriods(pat,mudda,w)!);
    assert.equal(all.total,212*DAY+(i===0?3600000:0));
    assert.equal(all.segments.reduce((n,r)=>n+span(r),0),all.total);
    for(const key of ["major","sub","both","shared"] as const) {
      assert.equal(parts.reduce((n,r)=>n+r[key],0),all[key]);
    }
    assert.deepEqual(parts.map(p=>+(100*p.both/p.total).toFixed(2)),i===0?[8.36,0,0]:[0,0.30,15.74]);
    assert.equal(+(100*all.major/all.total).toFixed(2),i===0?23.68:24.31);
    assert.equal(+(100*all.both/all.total).toFixed(2),i===0?1.18:2.44);
  }
});

test("Only Patyayini responds to the return site and annual ascendant",()=>{
  const other=run(charts[1],charts[0].birth);
  assert.deepEqual(other.mudda,d.mudda);
  assert.notEqual(other.years[0].ascendant,d.years[0].ascendant);
  assert.notDeepEqual(other.pat,d.pat);
  const later=run(calculateAstrology({...examples[1],time:"14:50:04",accuracy:"exact",place:"Synthetic"}));
  const lagna=(a:typeof later)=>a.pat.find(p=>p.lord==="Saturn")!.parts.find(p=>p.sub==="Lagna")!.start;
  assert.ok(Math.abs(Date.parse(lagna(later))-Date.parse(lagna(d)))>30*60000);
});

test("Patyayini opens owner annual timing in both languages",()=>{
  for (const q of ["Патьяини-даша","Патьяйини","Патйайини","Patyayini Dasha","Patyāyinī Daśā","Patyaini"]) {
    const r=questionTools(charts[0].charts.D1,q)!;
    assert.ok(r.asksVarsha && r.needsTiming,q);
  }
  for (const q of ["Patyayinism","Патьяинина","D9","Вимшоттари"]) assert.equal(questionTools(charts[0].charts.D1,q)!.asksVarsha,false);
});
