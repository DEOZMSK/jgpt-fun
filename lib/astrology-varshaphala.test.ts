import test from "node:test";
import assert from "node:assert/strict";
import { DateTime } from "luxon";
import * as sweph from "sweph";
import { AstrologyInputError } from "./astrology/contracts";
import { calculateAstrology } from "./astrology/engine-core";
import { munthaPosition, readMunthaYears } from "./astrology/muntha";
import { utcToJulianDays } from "./astrology/panchanga-core";
import { lahiriMotion } from "./astrology/positions-core";
import { questionTools } from "./astrology/question-tools";
import { timingPlan } from "./astrology/timing-comparison";
import { calculateVarshaphala } from "./astrology/varshaphala-core";
import { annualHouses, solarError, solarOverlap, validVarshaphala, varshaInput, type VarshaInput } from "./astrology/varshaphala";

const examples = [
  {date:"1980-02-29",time:"03:14:15",timezone:"Australia/Sydney",latitude:-33.86,longitude:151.21,nodes:"mean"},
  {date:"1996-09-18",time:"14:50:00",timezone:"Asia/Kolkata",latitude:28.61,longitude:77.21,nodes:"true"},
] as const;
const charts = examples.map(data => calculateAstrology({...data,accuracy:"exact",place:"Synthetic"}));
const plans = charts.map(c => timingPlan("2026-12-26",c.birth.timezone,c.birth.nodes));
const inputs = charts.map((c,i) => varshaInput(c,plans[i],c.birth));
const shift = (s:string,delta:number) => new Date(Date.parse(s)+delta).toISOString();
const jd = (s:string) => utcToJulianDays(DateTime.fromISO(s,{zone:"UTC"}))[0];

function verifyCrossing(input: VarshaInput, utc: string) {
  const at = jd(utc);
  const error = (t: number) => solarError(lahiriMotion(t,"Sun",input.nodes).longitude,input.sun);
  assert.ok(error(jd(shift(utc,-1))) < 0);
  assert.ok(error(at) >= 0 && error(at) < 2e-8);
  // Independent crossing routine, same Swiss data. Compare in TT.
  const flags = sweph.constants.SEFLG_SWIEPH | sweph.constants.SEFLG_SIDEREAL;
  const cross = sweph.solcross(input.sun,at-25,flags);
  assert.ok(Math.abs(at-cross.date)*86_400_000 < 1.2);
}

test("Solar returns split Sydney in the gap and cover both Delhi dates with one year", () => {
  for (const [i,input] of inputs.entries()) {
    const v = calculateVarshaphala(input);
    assert.ok(validVarshaphala(v,input,charts[i].engineVersion));
    assert.deepEqual(v.years.map(y=>Math.floor(y.ascendant/30)),i ? [5] : [6,9]);
    assert.deepEqual(v.years.map(y=>plans[i].windows.map(w=>!!solarOverlap(y,w))),
      i ? [[true,true,true]] : [[true,true,false],[false,true,true]]);
    for (const y of v.years) {
      verifyCrossing(input,y.start);
      verifyCrossing(input,y.end);
      assert.equal(annualHouses(y).flatMap(h=>h.occupants).length,9);
      assert.equal(annualHouses(y).length,12);
    }
    const local = v.years.map(y=>DateTime.fromISO(y.start,{zone:charts[i].birth.timezone}).toFormat("yyyy-MM-dd HH:mm:ss ZZ"));
    assert.deepEqual(local,i ? ["2026-09-19 07:13:31 +05:30"] : ["2026-02-28 22:26:46 +11:00","2027-03-01 04:34:01 +11:00"]);
    const selected = v.years.map(y=>annualHouses(y,[4,7,10]).map(h=>[h.lord,h.lordHouse]));
    assert.deepEqual(selected,i ? [[["Jupiter",11],["Jupiter",11],["Mercury",1]]] :
      [[["Saturn",6],["Mars",5],["Moon",10]],[["Mars",8],["Moon",11],["Venus",1]]]);
  }
});

test("At the exact return, keep only the new year and never duplicate a clipped interval", () => {
  const input = inputs[0], v = calculateVarshaphala(input);
  const edge = v.years[1].start;
  const left = {start:shift(edge,-1),end:edge}, right = {start:edge,end:shift(edge,1)};
  assert.deepEqual(calculateVarshaphala({...input,...left}).years,[v.years[0]]);
  assert.deepEqual(calculateVarshaphala({...input,...right}).years,[v.years[1]]);
  assert.equal(solarOverlap(v.years[0],right),null);
  assert.equal(solarOverlap(v.years[1],left),null);
  assert.deepEqual(solarOverlap(v.years[1],right),right);
});

test("A location changes angles only. Alternating true and mean nodes keeps solar boundaries", () => {
  const a = calculateVarshaphala(inputs[0]);
  const moved = calculateVarshaphala({...inputs[0],latitude:28.61,longitude:77.21});
  const alternate = calculateVarshaphala({...inputs[0],nodes:"true"});
  for (const [i,y] of a.years.entries()) {
    assert.equal(y.start,moved.years[i].start);
    assert.equal(y.start,alternate.years[i].start);
    assert.deepEqual(y.planets,moved.years[i].planets);
    assert.notEqual(y.ascendant,moved.years[i].ascendant);
    assert.notEqual(y.planets[7].longitude,alternate.years[i].planets[7].longitude);
  }
  assert.deepEqual(calculateVarshaphala(inputs[0]),a);
});

test("Zero-degree wrap, opposite phase and supported date limits never create a false crossing", () => {
  for (const day of ["1900-01-01","2026-10-16","2100-12-31"]) {
    for (const sun of [0,359.99999999]) {
      const start = day+"T00:00:00.000Z", input = {...inputs[0],sun,start,end:shift(start,86400000)};
      const {years:[y]} = calculateVarshaphala(input);
      verifyCrossing(input,y.start);
      verifyCrossing(input,y.end);
    }
  }
});

test("A four-second Delhi shift is evaluated from the saved Sun, not a cached civil birthday", () => {
  const later = calculateAstrology({...examples[1],time:"14:50:04",accuracy:"exact",place:"Synthetic"});
  const base = calculateVarshaphala(inputs[1]).years[0];
  const changed = calculateVarshaphala(varshaInput(later,plans[1],later.birth)).years[0];
  assert.ok(Math.abs(Date.parse(changed.start)-Date.parse(base.start)-4000)<100);
  assert.notEqual(base.ascendant,changed.ascendant);
  assert.deepEqual(annualHouses(base),annualHouses(changed));
  const point = (c: typeof later) => {
    const input = varshaInput(c,plans[1],c.birth);
    return readMunthaYears(c,input,calculateVarshaphala(input))!.rows[0].muntha;
  };
  const a = point(charts[1]), b = point(later);
  assert.notEqual(a.degree,b.degree);
  assert.deepEqual([a.sign,a.house,a.ruler,a.lord.house],[b.sign,b.house,b.ruler,b.lord.house]);
});

test("Recognize explicit annual chart questions without confusing annual transits", () => {
  const pick = (question: string) => questionTools(charts[0].charts.D1,question)!;
  for (const question of ["Варшапхала", "Годовую карту переезда", "Солнечное возвращение", "возвращение Солнца",
    "Varṣaphala", "Varshaphala", "annual chart", "Solar return", "Где Мунтха?", "Управитель Мунтхи",
    "Мунтхеша", "Проверить Мунтхешу", "Muntha ruler", "Munthā", "Munthesh", "Muntheśa"]) {
    assert.equal(pick(question).asksVarsha,true);
    assert.equal(pick(question).needsTiming,true);
  }
  for (const q of ["Yearly transits","Транзиты на год","Solar eclipse","Munthana","Мунтхар"]) assert.equal(pick(q).asksVarsha,false);
});

test("Reject malformed requests, unsupported natal data and dates before birth", () => {
  const input = inputs[0], c = charts[0];
  for (const bad of [{sun:-1},{sun:360},{sun:NaN},{latitude:90},{longitude:181},{nodes:"other"},{name:"extra"},
    {start:"2026-02-30T00:00:00.000Z"},{start:input.end},{end:shift(input.start,217*86400000)}]) {
    assert.throws(()=>calculateVarshaphala({...input,...bad}),AstrologyInputError);
  }
  assert.throws(()=>varshaInput(c,{start:shift(c.birth.utc,-1),end:c.birth.utc},c.birth),AstrologyInputError);
  const broken = {...c,charts:{...c.charts,D1:{...c.charts.D1,planets:[]}}};
  assert.throws(()=>varshaInput(broken,input,c.birth),AstrologyInputError);
  assert.deepEqual(Object.keys(input).sort(),["end","latitude","longitude","nodes","start","sun"]);
});

test("Refuse unrelated, corrupted and incomplete responses before rendering", () => {
  const input = inputs[0], v = calculateVarshaphala(input), [a,b] = v.years;
  const valid = (raw:unknown) => validVarshaphala(raw,input,v.engineVersion);
  for (const bad of [null,{...v,method:"other"},{...v,engineVersion:"other"},{...v,input:inputs[1]},
    {...v,years:[a]},{...v,years:[b]},{...v,years:[a,{...b,start:shift(b.start,1)}]},
    {...v,years:[a,{...b,ascendant:360}]},{...v,years:[a,{...b,planets:[...b.planets].reverse()}]},
    {...v,years:[a,{...b,planets:a.planets.slice(1)}]}]) assert.equal(valid(bad),false);
});

test("Muntha counts completed returns from natal D1 with the classical ruler and natal degree", () => {
  const lords = ["Mars","Venus","Mercury","Moon","Sun","Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter"];
  for (let s=0;s<12;s++) for (const completed of [0,1,11,12,13,31,200]) {
    const asc = s * 30 + 29.99999999;
    const p = munthaPosition(asc,completed);
    assert.equal(p.sign,(s+completed)%12);
    assert.equal(p.ruler,lords[p.sign]);
    assert.equal(p.degree,asc % 30);
  }
  assert.equal(munthaPosition(210,31).sign,2); // Rao §28.1, Scorpio to Gemini
  assert.equal(munthaPosition(120+14.6,46).sign,2); // Charak, Leo to Gemini
  for (const [asc,n] of [[-1,0],[360,0],[NaN,1],[1,-1],[1,0.5],[1,Infinity]]) {
    assert.throws(()=>munthaPosition(asc,n),RangeError);
  }
});

test("Rao examples 118 and 120 reproduce Taurus in house 5 and Venus in house 1", () => {
  const c = calculateAstrology({date:"1967-03-08",time:"17:40:00",timezone:"Asia/Kolkata",latitude:26.3,
    longitude:73+4/60,nodes:"mean",accuracy:"exact",place:"Published example 118"});
  const input = varshaInput(c,{start:"2000-05-01T00:00:00.000Z",end:"2000-05-02T00:00:00.000Z"},c.birth);
  const data = readMunthaYears(c,input,calculateVarshaphala(input))!;
  const { year, muntha: m } = data.rows[0];
  assert.deepEqual([m.natalSign,m.completed,Math.floor(year.ascendant/30),m.sign,m.house],[4,33,9,1,5]);
  assert.deepEqual([m.ruler,m.lord.planet.sign,m.lord.house],["Venus",9,1]);
});

test("Two relocation windows show a ruler change in Sydney and just one annual reference in Delhi", () => {
  for (const [i,c] of charts.entries()) {
    const v = calculateVarshaphala(inputs[i]);
    const before = structuredClone(v);
    const data = readMunthaYears(c,inputs[i],v)!;
    assert.deepEqual(data.rows.map(({muntha:m})=>[m.completed,m.sign,m.house,m.ruler,m.lord.planet.sign,
      m.lord.house,m.lord.rules,m.lord.planet.speed < 0]),i ?
      [[30,2,10,"Mercury",5,1,[1,10],false]] :
      [[46,7,2,"Mars",10,5,[2,7],false],[47,8,12,"Jupiter",3,7,[3,12],true]]);
    for (const {year,muntha:m} of data.rows) {
      assert.equal(m.degree,c.charts.D1.ascendant%30);
      assert.equal(m.lord.planet,year.planets.find(p=>p.name===m.ruler));
      assert.deepEqual(m.occupants,[]);
    }
    assert.deepEqual(v,before);
  }
  const moved = varshaInput(charts[0],plans[0],charts[1].birth);
  const data = readMunthaYears(charts[0],moved,calculateVarshaphala(moved))!;
  assert.deepEqual(data.rows.map(({muntha:m})=>[m.sign,m.house,m.ruler,m.lord.house]),[[7,5,"Mars",8],[8,3,"Jupiter",10]]);
});

test("Return zero, a UTC year wrap and the millisecond of change use astronomical boundaries", () => {
  const c = calculateAstrology({...examples[0],date:"2000-12-31",time:"23:59:55",timezone:"UTC",place:"Synthetic",accuracy:"exact"});
  const first = varshaInput(c,{start:c.birth.utc,end:shift(c.birth.utc,1)},c.birth);
  const d = readMunthaYears(c,first,calculateVarshaphala(first))!.rows[0];
  assert.equal(d.muntha.completed,0);
  assert.equal(d.muntha.house,1);
  assert.deepEqual(d.muntha.occupants,["Moon","Venus"]);
  assert.ok(d.year.end.startsWith("2002-01-01"));
  for (const [chart,edge,count] of [[c,d.year.end,1],[charts[0],calculateVarshaphala(inputs[0]).years[1].start,47]] as const) {
    for (const offset of [-1,0,1]) {
      const input = varshaInput(chart,{start:shift(edge,offset),end:shift(edge,offset+1)},chart.birth);
      const rows = readMunthaYears(chart,input,calculateVarshaphala(input))!.rows;
      assert.deepEqual(rows.map(r=>r.muntha.completed),[offset < 0 ? count-1 : count]);
    }
  }
});

test("Reject a wrong natal basis, displaced return, engine mismatch or missing ruler before displaying Muntha", () => {
  const c = charts[1], input = inputs[1], v = calculateVarshaphala(input), [y] = v.years;
  const shifted = {...y,start:shift(y.start,10*86400000),end:shift(y.end,10*86400000)};
  for (const raw of [null,{...v,years:[shifted]},{...v,engineVersion:"other"},
    {...v,years:[{...y,planets:y.planets.filter(p=>p.name!=="Mercury")}]}]) {
    assert.equal(readMunthaYears(c,input,raw),null);
  }
  assert.equal(readMunthaYears(charts[0],input,v),null);
  assert.equal(readMunthaYears(c,{...input,latitude:0},v),null);
  assert.equal(readMunthaYears({...c,ascendant:0},input,v),null);
});
