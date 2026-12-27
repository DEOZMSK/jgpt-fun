import assert from "node:assert/strict";
import test from "node:test";
import { DateTime } from "luxon";
import * as sweph from "sweph";
import { AstrologyInputError, NAKSHATRAS } from "./astrology/contracts";
import { calculateAstrology } from "./astrology/engine-core";
import { muddaArcs, muddaAt, muddaInput, muddaSeed, muddaSlice, readMudda } from "./astrology/mudda";
import { calculateMudda } from "./astrology/mudda-core";
import { readMunthaYears } from "./astrology/muntha";
import { utcToJulianDays } from "./astrology/panchanga-core";
import { lahiriMotion } from "./astrology/positions-core";
import { questionTools } from "./astrology/question-tools";
import { timingPlan } from "./astrology/timing-comparison";
import { solarError, varshaInput } from "./astrology/varshaphala";
import { calculateVarshaphala } from "./astrology/varshaphala-core";

const examples = [
  {date:"1980-02-29",time:"03:14:15",timezone:"Australia/Sydney",latitude:-33.86,longitude:151.21,nodes:"mean"},
  {date:"1996-09-18",time:"14:50:00",timezone:"Asia/Kolkata",latitude:28.61,longitude:77.21,nodes:"true"},
] as const;
const charts = examples.map(b=>calculateAstrology({...b,accuracy:"exact",place:"Synthetic"}));
function run(c: typeof charts[number], date="2026-12-26", site=c.birth) {
  const plan = timingPlan(date,c.birth.timezone,c.birth.nodes);
  const request = varshaInput(c,plan,site);
  const data = readMunthaYears(c,request,calculateVarshaphala(request))!;
  const input = muddaInput(data), raw = calculateMudda(input);
  const scales = readMudda(data,raw)!;
  return { plan, data, input, raw, scales };
}
const [s,d] = charts.map(c=>run(c));
const iso = (ms:number) => new Date(ms).toISOString();
const jd = (ms:number) => utcToJulianDays(DateTime.fromMillis(ms,{zone:"UTC"}))[0];

test("Rao 122 and Charak V give the published opening balances and a split first lord",()=>{
  const a = muddaSeed(269+28/60,21);
  assert.deepEqual([a.star,a.natal,a.opening],["Uttara Ashadha","Sun","Rahu"]);
  assert.ok(Math.abs(a.balance-42.66)<1e-9);
  const arcs = muddaArcs({...d.input,first:a.first,elapsed:a.elapsed},0);
  assert.equal(arcs[0].sub,"Jupiter");
  assert.ok(Math.abs(arcs[0].end-3.96)<1e-9);
  assert.ok(Math.abs(arcs.filter(p=>p.major!=="Rahu").at(-1)!.end-(360-11.34))<1e-9);
  const b = muddaSeed(11*40/3-9-32/60,40);
  assert.equal(b.opening,"Rahu");
  assert.ok(Math.abs(b.balance-38.61)<1e-9);
});

test("Rao 122 with the engine Moon reaches Jupiter before July 24 by actual solar arc",()=>{
  const c = calculateAstrology({date:"1972-06-01",time:"04:16:00",timezone:"Asia/Kolkata",latitude:16.25,
    longitude:81.2,nodes:"mean",accuracy:"exact",place:"Published example 122"});
  const {data,scales} = run(c,"1993-06-02");
  assert.equal(data.rows[0].muntha.completed,21);
  assert.equal(scales[0][0].lord,"Rahu");
  assert.equal(scales[0][0].end.slice(0,10),"1993-07-16");
  assert.equal(muddaAt(scales[0],"1993-07-24T06:30:00.000Z")?.major,"Jupiter");
});

test("All 27 mansion starts, first lords and near-edge balances cover one full circle",()=>{
  const order = ["Ketu","Venus","Sun","Moon","Mars","Rahu","Jupiter","Saturn","Mercury"];
  const weights = [21,60,18,30,21,54,48,57,51];
  for (let n=0;n<27;n++) {
    const a = muddaSeed(n*360/27,0);
    assert.deepEqual([a.star,a.opening,a.elapsed],[NAKSHATRAS[n],order[n%9],0]);
    for (const elapsed of [0,0.17,0.99999999]) {
      const arcs = muddaArcs({...d.input,first:a.first,elapsed},0);
      assert.equal(arcs.length,elapsed ? 82 : 81);
      assert.equal(arcs.at(-1)?.end,360);
      for (const [i,major] of order.entries()) {
        const total = arcs.reduce((sum,p,j)=>sum+(p.major===major?p.end-(arcs[j-1]?.end??0):0),0);
        assert.ok(Math.abs(total-weights[i])<1e-9);
      }
    }
  }
  for (const value of [NaN,360,-0.1]) assert.throws(()=>muddaSeed(value,0));
  assert.throws(()=>muddaSeed(0,-1));
});

test("Every AD crossing agrees with Swiss solcross in TT and is half-open at millisecond resolution",()=>{
  for (const {input,raw,scales} of [s,d]) for (const [i,periods] of scales.entries()) {
    const arcs = muddaArcs(input,i);
    assert.equal(periods.length,10);
    assert.equal(periods[0].start,input.returns[i]);
    assert.equal(periods.at(-1)?.end,input.returns[i+1]);
    const parts = periods.flatMap(p=>p.parts);
    assert.equal(parts.length,82);
    for (const [j,ms] of raw.ends[i].entries()) {
      const target = (input.sun+arcs[j].end)%360;
      const error = (t:number)=>solarError(lahiriMotion(jd(t),"Sun","mean").longitude,target);
      assert.ok(error(ms-1)<0 && error(ms)>=0 && error(ms)<2e-8);
      const cross = sweph.solcross(target,jd(ms)-10,sweph.constants.SEFLG_SWIEPH | sweph.constants.SEFLG_SIDEREAL);
      assert.ok(Math.abs(jd(ms)-cross.date)*86400000<1.2);
      assert.equal(muddaAt(periods,iso(ms-1)),parts[j]);
      assert.equal(muddaAt(periods,iso(ms)),parts[j+1]);
    }
  }
});

test("Relocation at noon differs from midnight in Delhi. Sydney changes years in the gap",()=>{
  for (const [i,{plan,scales}] of [s,d].entries()) {
    const sample = (day:string) => {
      const utc = DateTime.fromISO(day,{zone:plan.zone}).toUTC().toISO()!;
      const p = scales.flatMap(year=>muddaAt(year,utc) ?? [])[0];
      return [p.major,p.sub];
    };
    assert.deepEqual(sample("2026-12-26T12:00"),i?["Mars","Mars"]:["Saturn","Jupiter"]);
    assert.deepEqual(sample("2027-06-26T12:00"),i?["Mercury","Mercury"]:["Rahu","Rahu"]);
    if (i) {
      assert.deepEqual(sample("2026-12-26T00:00"),["Moon","Sun"]);
      assert.deepEqual(sample("2027-06-26T00:00"),["Saturn","Jupiter"]);
    } else assert.deepEqual(sample("2027-06-26T23:59"),["Rahu","Jupiter"]);
    for (const w of plan.windows) {
      const visible = scales.flatMap(year=>muddaSlice(year,w));
      assert.equal(visible[0].start,w.start);
      assert.equal(visible.at(-1)?.end,w.end);
      assert.ok(visible.every((part,j)=>part.start<part.end && (!j || visible[j-1].end===part.start)));
    }
  }
  assert.equal(s.scales[0][0].lord,"Ketu");
  assert.equal(s.scales[1][0].lord,"Venus");
  assert.deepEqual(run(charts[0],"2027-06-26",charts[1].birth).scales[0],s.scales[1]);
});

test("Owner request is bounded to two real years and cannot be replayed against a different chart",()=>{
  const {input,raw,data} = d;
  assert.deepEqual(Object.keys(input).sort(),["elapsed","first","returns","sun"]);
  const shifted = input.returns.map(t=>iso(Date.parse(t)+1));
  for (const change of [{first:9},{first:1.1},{elapsed:-1},{elapsed:1},{sun:360},{sun:NaN},{sun:0},{extra:0},
    {returns:shifted},{returns:[...input.returns,...input.returns]},{returns:[]},{returns:["bad","dates"]}]) {
    assert.throws(()=>calculateMudda({...input,...change}),AstrologyInputError);
  }
  for (const value of [null,s.raw,{...raw,input:{...input,elapsed:0}},{...raw,method:"wrong"},
    {...raw,engineVersion:"wrong"},{...raw,ends:[]},{...raw,ends:[raw.ends[0].slice(1)]},
    {...raw,ends:[[0,...raw.ends[0].slice(1)]]}]) assert.equal(readMudda(data,value),null);
});

test("Bilingual Mudda questions open annual timing without hijacking natal dasha requests",()=>{
  const select = (q:string)=>questionTools(charts[0].charts.D1,q)!;
  for (const q of ["Мудда-даша","Мудда дашу","Мудда","Mudda Dasha","Mudda","Muddā Daśā","Varsha Vimshottari"]) {
    assert.equal(select(q).asksVarsha,true);
    assert.equal(select(q).needsTiming,true);
  }
  for (const q of ["Vimshottari","Вимшоттари-даша","Yearly transits","Muddal"]) {
    assert.equal(select(q).asksVarsha,false);
  }
});
