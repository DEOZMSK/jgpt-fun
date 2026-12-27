import test from "node:test";
import assert from "node:assert/strict";
import { calculateAstrology } from "./astrology/engine-core";
import { LEGACY_ASTROLOGY_VERSION, type AstrologyCalculation, type PlanetName, type VargaChart } from "./astrology/contracts";
import { navamshaChildren, navamshaCycle, navamshaDasha, navamshaInterval } from "./astrology/navamsha-dasha";
import { VARGA_METHODS } from "./astrology/varga-methods";

const sample = calculateAstrology({ date: "2000-01-01", time: "12:00:00", timezone: "Asia/Kolkata",
  latitude: 28.6139, longitude: 77.209, nodes: "mean", accuracy: "exact", place: "Synthetic" });
const shift = (s: string, delta: number) => new Date(Date.parse(s) + delta).toISOString();
const year = 31_556_925_216;

// Synthetic signs reconstructed from the durations in Goel, ch. 7, method 1.
// Tests the counting rules, not the birth chart or the source's calendar.
function exercise(rising = 11): VargaChart {
  const signs = { Sun: 4, Moon: 10, Mars: 4, Mercury: 6, Jupiter: 1, Venus: 6, Saturn: 9, Rahu: 1, Ketu: 7 };
  return { method: VARGA_METHODS.D9, ascendant: rising * 30,
    planets: (Object.keys(signs) as PlanetName[]).map(name => ({ name, longitude: signs[name] * 30, sign: signs[name] })) };
}

test("D9 inclusive years, own and preceding signs, classical rulers and direct order", () => {
  const { rows } = navamshaCycle(exercise())!;
  assert.deepEqual(rows.map(r => r.years), [12,12,4,6,12,12,11,5,8,5,6,12]);
  assert.deepEqual(rows.map(r => r.lord), ["Mercury","Venus","Mars","Jupiter","Saturn","Saturn","Jupiter","Mars","Venus","Mercury","Moon","Sun"]);
  for (const [rising, first] of [0,7,2,9,4,11,6,1,8,3,10,5].entries()) {
    const cycle = navamshaCycle(exercise(rising))!;
    assert.equal(cycle.first,first);
    assert.deepEqual(cycle.rows.map(r => r.sign),Array.from({length:12},(_,i)=>(first+i)%12));
    for (const r of cycle.rows) assert.equal(r.count, r.sign % 2 ? -1 : 1);
  }
});

test("D9 two complete cycles, equal subperiods from the parent and stable unique references", () => {
  const before = structuredClone(sample);
  const a = navamshaDasha(sample);
  assert.equal(a.status,"available");
  assert.equal(a.cycleYears,104);
  assert.deepEqual(a.rows.map(r=>r.years),[12,12,5,6,7,12,8,9,12,5,12,4]);
  assert.equal(a.periods.length,24);
  assert.equal(a.periods[12].start,shift(a.birth,104*year));
  const refs = new Set<string>();
  for (const [i,p] of a.periods.entries()) {
    assert.equal(p.sign,(6+i)%12);
    assert.equal(p.start, i ? a.periods[i-1].end : a.birth);
    const duration: number = a.rows[i%12].years * year;
    assert.equal(p.end,shift(p.start,duration));
    const children = navamshaChildren(p);
    assert.equal(children.length,12);
    for (const [j,s] of children.entries()) {
      assert.equal(s.sign,(p.sign+j)%12);
      assert.equal(s.start, j ? children[j-1].end : p.start);
      assert.equal(s.end,shift(p.start,(j+1)*duration/12));
      assert.deepEqual(navamshaChildren(s),[]);
    }
    assert.equal(children.at(-1)!.end,p.end);
    for (const s of [p,...children]) {
      assert.equal(s.ref,`workshop/navamsha/v1/${s.level}/${s.sign}/${s.start}`);
      refs.add(s.ref);
    }
  }
  assert.equal(refs.size,312);
  assert.deepEqual(sample,before);
});

test("D9 transitions are right-continuous through the repeated cycle and refuse gaps", () => {
  const a = navamshaDasha(sample);
  assert.equal(a.status,"available");
  for (const p of [a.periods[1],a.periods[12],navamshaChildren(a.periods[12])[1]]) {
    const pair: NonNullable<ReturnType<typeof navamshaInterval>> = navamshaInterval(a,shift(p.start,-1),shift(p.start,1))!;
    assert.equal(pair.length,2);
    assert.equal(pair[0].end,p.start);
    assert.equal(pair[1].start,p.start);
    assert.equal(pair[1].path[p.level].ref,p.ref);
    assert.deepEqual(pair[1].changed,p.level ? [1] : [0,1]);
  }
  const last = a.periods.at(-1)!.end;
  for (const [start,end] of [[a.birth,a.birth],[shift(a.birth,-1),a.birth],[last,shift(last,1)],
    [a.birth,shift(a.birth,371*86400000)]]) assert.equal(navamshaInterval(a,start,end),null);
});

test("No substitute D1 or timeline for invalid, inconsistent, imprecise or legacy snapshots", () => {
  assert.equal(navamshaCycle(sample.charts.D1),null);
  const duplicate = exercise();
  assert.equal(navamshaCycle({...duplicate,planets:[duplicate.planets[1],...duplicate.planets.slice(1)]}),null);
  assert.equal(navamshaCycle({...exercise(),ascendant:360}),null);
  const old = navamshaDasha({...sample,version:LEGACY_ASTROLOGY_VERSION} as unknown as AstrologyCalculation);
  assert.equal(old.status,"requires-v6");
  const broken = structuredClone(sample);
  broken.charts.D9.planets[0].sign = (broken.charts.D9.planets[0].sign + 1) % 12;
  for (const result of [broken,{...sample,charts:{...sample.charts,D9:exercise()}},
    {...sample,birth:{...sample.birth,accuracy:"unknown"}},{...sample,birth:{...sample.birth,utc:"invalid"}}]) {
    const a = navamshaDasha(result as AstrologyCalculation);
    assert.equal(a.status,"invalid");
    assert.equal(navamshaInterval(a,"2026-12-26T00:00:00Z","2027-01-26T00:00:00Z"),null);
  }
});
