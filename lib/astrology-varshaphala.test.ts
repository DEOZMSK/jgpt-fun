import test from "node:test";
import assert from "node:assert/strict";
import { DateTime } from "luxon";
import * as sweph from "sweph";
import { AstrologyInputError } from "./astrology/contracts";
import { calculateAstrology } from "./astrology/engine-core";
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
});

test("Recognize explicit annual chart questions without confusing annual transits", () => {
  const pick = (question: string) => questionTools(charts[0].charts.D1,question)!;
  for (const question of ["Варшапхала", "Годовую карту переезда", "Солнечное возвращение", "возвращение Солнца",
    "Varṣaphala", "Varshaphala", "annual chart", "Solar return"]) {
    assert.equal(pick(question).asksVarsha,true);
    assert.equal(pick(question).needsTiming,true);
  }
  for (const q of ["Yearly transits","Транзиты на год","Solar eclipse"]) assert.equal(pick(q).asksVarsha,false);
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
