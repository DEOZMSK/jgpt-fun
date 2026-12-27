import test from "node:test";
import assert from "node:assert/strict";
import { calculateAstrology } from "./astrology/engine-core";
import { LEGACY_ASTROLOGY_VERSION, type AstrologyCalculation, type PlanetName, type VargaChart } from "./astrology/contracts";
import { charaChildren, charaCycle, charaDasha, charaInterval } from "./astrology/chara-dasha";
import { VARGA_METHODS } from "./astrology/varga-methods";

const year = 31_556_925_216;
const sample = calculateAstrology({ date: "2000-01-01", time: "12:00:00", timezone: "Asia/Kolkata",
  latitude: 28.6139, longitude: 77.209, nodes: "mean", accuracy: "exact", place: "Synthetic" });
const shift = (s: string, delta: number) => new Date(Date.parse(s) + delta).toISOString();

// Sign-only exercise, no personal birth record. Only relative degrees matter for the co-lord tie.
function chart(overrides: Partial<Record<PlanetName, number>> = {}, rising = 0): VargaChart {
  const positions = { Sun: 2, Moon: 181, Mars: 49.5, Mercury: 331, Jupiter: 4, Venus: 32, Saturn: 7,
    Rahu: 176.5, Ketu: 356.5, ...overrides };
  return { method: VARGA_METHODS.D1, ascendant: rising * 30,
    planets: (Object.keys(positions) as PlanetName[]).map(name => ({
      name, longitude: positions[name], sign: Math.floor(positions[name] / 30),
    })) };
}

test("K.N. Rao chapter 6, first illustration: the 86-year cycle and direct node degrees", () => {
  const cycle = charaCycle(chart())!;
  assert.deepEqual(cycle.rows.map(r => r.years), [1,12,9,9,4,6,7,4,4,9,10,11]);
  assert.deepEqual([cycle.rows[7].target, cycle.rows[7].rule], [11,"degrees"]);
  assert.deepEqual([cycle.rows[10].target, cycle.rows[10].rule], [0,"companions"]);
  assert.equal(cycle.rows.reduce((n,r) => n + r.years!, 0), 86);
});

test("The twelve starting signs use separate order and duration tables", () => {
  const forward = [0,4,5,6,10,11], countUp = [0,1,2,6,7,8];
  for (let lagna = 0; lagna < 12; lagna++) {
    const cycle = charaCycle(chart({}, lagna))!;
    for (const [i,row] of cycle.rows.entries()) {
      assert.equal(row.sign, (lagna + 12 + (forward.includes(lagna) ? i : -i)) % 12);
      assert.equal(row.count, countUp.includes(row.sign) ? 1 : -1);
      assert.ok(row.years && row.years >= 1 && row.years <= 12);
    }
  }
});

test("Co-lords at home, together elsewhere, outnumbered or exactly tied", () => {
  const row = (i: number, changes: Partial<Record<PlanetName, number>>) => charaCycle(chart(changes))!.rows[i];
  for (const [i,a,b] of [[7,"Mars","Ketu"], [10,"Saturn","Rahu"]] as const) {
    const home = i*30;
    assert.equal(row(i,{[a]:home,[b]:home+1}).years,12);
    assert.equal(row(i,{[a]:home,[b]:65}).target,2);
    assert.equal(row(i,{[a]:65,[b]:home}).target,2);
    assert.equal(row(i,{[a]:69,[b]:69}).target,2);
    assert.equal(row(i,{[a]:65,[b]:125}).years,null);
    assert.equal(row(i,{[a]:65,[b]:125.000001}).target,4);
    assert.equal(row(i,{[a]:89,[b]:121,Moon:63,Sun:123,Jupiter:125}).target,4);
  }
  assert.equal(charaCycle({...chart(),planets:chart().planets.slice(1)}),null);
});

test("Published synthetic Delhi example: 85 years, a Taurus subperiod, then two identical cycles", () => {
  const original = structuredClone(sample);
  const a = charaDasha(sample);
  assert.equal(a.status,"available");
  assert.equal(a.cycleYears,85);
  assert.deepEqual(a.rows.map(r=>r.years),[11,10,6,6,9,8,9,1,2,4,9,10]);
  assert.deepEqual(a.rows.filter(r=>r.candidates.length>1).map(r=>[r.rule,r.target]),[["degrees",9],["companions",0]]);
  assert.equal(a.periods.length,24);
  assert.equal(a.periods[0].start,a.birth);
  assert.equal(a.periods[12].start,shift(a.birth,85*year));
  const seen = new Set<string>();
  for (const [index,p] of a.periods.entries()) {
    if (index) assert.equal(p.start,a.periods[index-1].end);
    assert.equal(p.sign,(index+11)%12);
    assert.equal(p.end,shift(p.start,a.rows[index%12].years!*year));
    const children = charaChildren(p);
    assert.equal(children.length,12);
    assert.equal(children.at(-1)!.end,p.end);
    for (const [i,s] of children.entries()) {
      assert.equal(s.start, i ? children[i-1].end : p.start);
      assert.equal(s.end,shift(s.start,a.rows[index%12].years!*year/12));
      assert.equal(s.sign,(p.sign+12+([0,4,5,6,10,11].includes(p.sign)?1:-1)*(i+1))%12);
      assert.equal(charaChildren(s).length,0);
      assert.ok(!seen.has(s.ref));
      seen.add(s.ref);
    }
  }
  const path = charaInterval(a,"2026-11-29T00:00:00Z","2026-11-30T00:00:00Z")!;
  assert.deepEqual(path[0].path.map(p=>p.sign),[1,1]);
  assert.deepEqual(sample,original);
});

test("Shared boundaries belong to the new sign even when the subperiod sign is unchanged", () => {
  const a = charaDasha(sample);
  assert.equal(a.status,"available");
  const boundary = a.periods[3].start;
  const pair = charaInterval(a,shift(boundary,-1),shift(boundary,1))!;
  assert.deepEqual(pair.map(s=>s.path.map(p=>p.sign)),[[1,1],[2,1]]);
  assert.equal(pair[0].end,boundary);
  assert.equal(pair[1].start,boundary);
  assert.deepEqual(pair[1].changed,[0,1]);
  const last = a.periods.at(-1)!.end;
  for (const [start,end] of [[a.birth,a.birth],[shift(a.birth,-1),a.birth],[last,shift(last,1)],
    [a.birth,shift(a.birth,371*86400000)]]) assert.equal(charaInterval(a,start,end),null);
});

test("Legacy and inconsistent saved charts do not acquire sign periods", () => {
  const old = charaDasha({...sample,version:LEGACY_ASTROLOGY_VERSION} as unknown as AstrologyCalculation);
  assert.equal(old.status,"requires-v6");
  for (const broken of [{...sample,birth:{...sample.birth,nodes:"true"}},{...sample,charts:{...sample.charts,D1:chart()}},
    {...sample,birth:{...sample.birth,utc:"invalid"}},{...sample,birth:{...sample.birth,accuracy:"unknown"}}]) {
    const a = charaDasha(broken as AstrologyCalculation);
    assert.equal(a.status,"invalid");
    assert.equal(charaInterval(a,"2026-12-26T00:00:00Z","2027-01-26T00:00:00Z"),null);
  }
});
