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
import { betweenClocks, tajikaAspects, tajikaIntervals } from "./astrology/tajika";
import { timingPlan } from "./astrology/timing-comparison";
import { solarOverlap, varshaInput } from "./astrology/varshaphala";
import { calculateVarshaphala } from "./astrology/varshaphala-core";

const examples = [
  {date:"1980-02-29",time:"03:14:15",timezone:"Australia/Sydney",latitude:-33.86,longitude:151.21,nodes:"mean"},
  {date:"1996-09-18",time:"14:50:00",timezone:"Asia/Kolkata",latitude:28.61,longitude:77.21,nodes:"true"},
] as const;
const cases = examples.map(b=>{
  const c=calculateAstrology({...b,accuracy:"exact",place:"Synthetic"});
  const plan=timingPlan("2026-12-26",b.timezone,b.nodes);
  const input=varshaInput(c,plan,b);
  const data=readMunthaYears(c,input,calculateVarshaphala(input))!;
  const mudda=readMudda(data,calculateMudda(muddaInput(data)))!;
  const years=data.rows.map(({year},i)=>{
    const chart=tajikaAspects(year)!;
    const pat=patyayini(year);
    assert.equal(pat.issue,null);
    const range=solarOverlap(year,plan)!;
    const intervals=tajikaIntervals(chart,pat.periods,mudda[i],range)!;
    return {year,chart,pat:pat.periods,mudda:mudda[i],range,intervals};
  });
  return {c,plan,years};
});
const {year,chart}=cases[0].years[0];
type Motion = [Lord,number,number];
function check(a:Motion,b:Motion) {
  const planets=year.planets.map(p=>{
    const m=[a,b].find(x=>x[0]===p.name);
    return m ? {...p,longitude:m[1],speed:m[2]} : p;
  });
  return tajikaAspects({...year,planets})!.pairs.find(p=>p.key===a[0]+"-"+b[0])!.aspect;
}

test("Rao 28.2 uses sign relations in both directions, even at the zodiac seam",()=>{
  const expected=["conjunction","semi-sextile","sextile","square","trine",null,
    "opposition",null,"trine","square","sextile","semi-sextile"];
  for(const [i,kind] of expected.entries()) {
    const b=(i*30+342)%360;
    const x=check(["Sun",340,1],["Moon",b,13]);
    const y=check(["Sun",b,13],["Moon",340,1]);
    assert.equal(x?.kind??null,kind);
    assert.equal(y?.kind??null,kind);
    if (x) {
      assert.equal(x.deviation,2);
      assert.equal(x.angle,Math.min(i,12-i)*30);
      assert.equal(x.phase,"separating");
      assert.equal(y?.phase,x.phase);
    }
  }
  const seam=check(["Sun",359,1],["Moon",1,13])!;
  assert.equal(seam.kind,"semi-sextile");
  assert.equal(seam.nature,"neutral");
  assert.equal(seam.deviation,28);
  assert.equal(seam.withinMean,false);
});

test("Rao 29.2.3–4 applying and separating examples include retrograde exceptions",()=>{
  const moon=(deg:number)=>check(["Moon",120+deg,13],["Venus",199,1])!;
  assert.deepEqual([moon(14).kind,moon(14).deviation,moon(14).phase],["sextile",5,"applying"]);
  assert.equal(Math.round(moon(18+25/60).deviation*60),35);
  assert.equal(moon(23).phase,"separating");
  assert.equal(moon(19).phase,"exact");
  const retro=check(["Mars",198+10/60,.5],["Mercury",78,-.2])!;
  assert.deepEqual([retro.kind,Math.round(retro.deviation*60),retro.phase],["trine",10,"separating"]);
  assert.equal(check(["Mars",291,.5],["Mercury",173,-.2])?.phase,"applying");
  assert.equal(check(["Mercury",13,.5],["Venus",74,.5])?.phase,"steady");
});

test("Rao mutual and Charak mean orb thresholds remain distinct, including the boundary",()=>{
  const at=(gap:number)=>check(["Moon",130,13],["Venus",190+gap,1])!;
  assert.ok(at(7).withinMutual);
  assert.ok(!at(7.00001).withinMutual);
  assert.deepEqual([at(7.75).withinMutual,at(7.75).withinMean],[false,true]);
  assert.ok(at(9.5).withinMean);
  assert.ok(!at(9.50001).withinMean);
  const x=check(["Sun",120+3+50/60,1],["Mars",210+7+42/60,.55])!;
  assert.deepEqual([x.kind,Math.round(x.deviation*60),x.meanOrb,x.phase],["square",232,11.5,"applying"]);
  assert.equal(x.nature,"weak-tense");
});

test("Each annual chart has 21 unique planetary pairs with no node or Lagna aliases",()=>{
  assert.equal(chart.pairs.length,21);
  assert.equal(new Set(chart.pairs.map(p=>p.key)).size,21);
  assert.deepEqual(tajikaAspects({...year,ascendant:0,planets:[...year.planets].reverse()}),chart);
  const a={major:"Mars",sub:"Moon"} as const;
  assert.equal(betweenClocks(chart.pairs,a,a).length,1);
  assert.equal(betweenClocks(chart.pairs,a,{major:"Rahu",sub:"Ketu"}).length,0);
  assert.equal(betweenClocks(chart.pairs,a,{major:"Lagna",sub:"Mars"}).length,1);
  const planets=year.planets;
  for (const items of [planets.slice(1),[...planets,planets[0]],[{...planets[0],speed:NaN},...planets.slice(1)],
    [{...planets[0],longitude:360},...planets.slice(1)]]) assert.equal(tajikaAspects({...year,planets:items}),null);
});

test("Swiss longitudes one minute after each return confirm every instantaneous direction",()=>{
  let checked=0;
  for(const {years,plan} of cases) for(const row of years) {
    const [jd]=utcToJulianDays(DateTime.fromISO(row.year.start,{zone:"UTC"}).plus({minutes:1}));
    for(const {a,b,aspect} of row.chart.pairs) {
      if (!aspect) continue;
      const nextA=lahiriMotion(jd,a.name,plan.nodes).longitude;
      const nextB=lahiriMotion(jd,b.name,plan.nodes).longitude;
      const separation=Math.min(Math.abs(nextA-nextB),360-Math.abs(nextA-nextB));
      const deviation=Math.abs(separation-aspect.angle);
      assert.equal(aspect.phase,deviation<aspect.deviation?"applying":"separating");
      checked++;
    }
  }
  assert.equal(checked,52);
});

test("Relocation snapshots, three annual charts, all dasha boundaries and missing coverage",()=>{
  for(const [i,{years,plan}] of cases.entries()) {
    const all=years.flatMap(y=>y.intervals);
    assert.equal(all.length,i===0?85:74);
    assert.equal(all[0].start,plan.start);
    assert.equal(all.at(-1)!.end,plan.end);
    assert.ok(all.every((s,j)=>s.start<s.end && (!j || all[j-1].end===s.start)));
    const active=["2026-12-26","2027-06-26"].map(date=>{
      const u=DateTime.fromISO(date+"T12:00",{zone:plan.zone}).toUTC().toISO()!;
      return all.find(s=>s.start<=u && u<s.end)!.contacts.map(t=>[t.key,t.aspect?.kind,t.aspect?.phase]);
    });
    assert.deepEqual(active,i===0
      ? [[["Mars-Saturn","semi-sextile","applying"],["Mercury-Jupiter","trine","applying"]],[]]
      : [[],[["Mercury-Saturn","opposition","separating"]]]);
  }
  const [first,last]=cases[0].years;
  assert.equal(tajikaIntervals(first.chart,first.pat,first.mudda,cases[0].plan),null);
  assert.equal(tajikaIntervals(first.chart,last.pat,first.mudda,first.range),null);
  assert.equal(tajikaIntervals(first.chart,first.pat,[],first.range),null);
});

test("Only specific annual terms prompt the annual panel",()=>{
  const pick=(q:string)=>questionTools(cases[0].c.charts.D1,q)!;
  for (const q of ["аспекты Таджаки","Таджака","Tājika aspects","Tajaka","Deeptamsha","Диптамша"]) {
    assert.ok(pick(q).asksVarsha && pick(q).needsTiming,q);
  }
  for (const q of ["аспекты D1","Джаймини","aspects","Tajikas"]) assert.equal(pick(q).asksVarsha,false);
});
