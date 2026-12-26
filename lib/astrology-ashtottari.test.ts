import assert from "node:assert/strict";
import test from "node:test";
import { calculateAstrology } from "./astrology/engine-core";
import { LEGACY_ASTROLOGY_VERSION, type AstrologyCalculation } from "./astrology/contracts";
import { ASHTOTTARI_METHOD, ashtottari, ashtottariChildren, ashtottariInterval, ashtottariSeed, rahuCondition, type AshtottariPeriod } from "./astrology/ashtottari";
import type { DashaSegment } from "./astrology/dasha-interval";
import { resolveCalculationRef } from "./astrology/dasha";
import { changeCounts, segmentSlice, timingPlan } from "./astrology/timing-comparison";
import { activeAt, eventInstants } from "./astrology/lunar-bala";

const sydney = calculateAstrology({ date: "1980-02-29", time: "03:14:15", timezone: "Australia/Sydney",
  latitude: -33.86, longitude: 151.21, nodes: "mean", accuracy: "exact", place: "Synthetic" });
const delhiAt = (time: string) => calculateAstrology({ date: "1996-09-18", time, timezone: "Asia/Kolkata",
  latitude: 28.61, longitude: 77.21, nodes: "true", accuracy: "exact", place: "Synthetic" });
const delhi = delhiAt("14:50:00");
const start = "2026-12-26T00:00:00.000Z", end = "2027-07-26T00:00:00.000Z";
const plus = (utc: string, ms: number) => new Date(Date.parse(utc)+ms).toISOString();
const YEAR = 31_556_925_216;

test("Rahu rule is relative to the Lagna lord, with an absolute Lagna exclusion", () => {
  for (let rising = 0; rising < 12; rising++) for (let lord = 0; lord < 12; lord++) for (let rahu = 0; rahu < 12; rahu++) {
    const expected = rahu === rising ? "in-lagna" : [0,3,4,6,8,9].map(step => (lord + step) % 12).includes(rahu) ? "eligible" : "outside";
    assert.equal(rahuCondition(rising, lord, rahu).reason, expected);
  }
  for (const invalid of [-1,12,0.1,NaN]) assert.throws(() => rahuCondition(0,invalid,5));
  // Two synthetic time variants exercise a conjunction with and without the exclusion.
  const overlap = ashtottari(delhiAt("08:00:00"));
  assert.equal(overlap.status,"excluded");
  assert.equal(overlap.gate.reason,"in-lagna");
  assert.equal(overlap.gate.fromLord,1);
  assert.equal(ashtottari(delhiAt("04:00:00")).status,"applicable");
});

test("The same relocation charts yield opposite Rahu and light rules, without a fallback timeline", () => {
  const before = structuredClone([sydney,delhi]);
  const a = ashtottari(sydney), b = ashtottari(delhi);
  assert.equal(a.status,"excluded");
  assert.equal(a.gate.lord,"Saturn");
  assert.deepEqual([a.gate.fromLagna,a.gate.fromLord],[8,12]);
  assert.deepEqual(a.light,{day:false,waxing:true,matches:true});
  assert.ok(!("periods" in a));
  assert.equal(ashtottariInterval(a,start,end),null);
  assert.equal(b.status,"applicable");
  assert.deepEqual(b.light,{day:true,waxing:true,matches:false});
  assert.equal(b.gate.lord,"Jupiter");
  assert.deepEqual([b.gate.fromLagna,b.gate.fromLord],[10,10]);
  assert.equal(b.method,ASHTOTTARI_METHOD);
  assert.equal(b.basis.longitude,delhi.dashaBasis.longitude);
  assert.notEqual(b.basis.longitude,delhi.planets.find(p=>p.name==="Moon")!.longitude);
  assert.deepEqual([sydney,delhi],before);
  assert.deepEqual(Object.keys(delhi.dashas),["vimshottari","yogini"]);
});

test("Rao example 59, Aries wrap and eight half-open arcs including the short Saturn arc", () => {
  for (const [longitude,lord,years] of [[144,"Moon",6],[350,"Rahu",8.25],[0,"Rahu",6],[10,"Rahu",3.75],[280,"Saturn",10/3]] as const) {
    const seed = ashtottariSeed(longitude);
    assert.equal(seed.lord,lord);
    assert.ok(Math.abs(seed.remainingYears-years)<1e-10);
  }
  const boundaries = [80,200,360,480,640,760,880,1000].map(n => n/3);
  const sequence = ["Venus","Sun","Moon","Mars","Mercury","Saturn","Jupiter","Rahu"];
  for (const [i,a] of boundaries.entries()) {
    assert.equal(ashtottariSeed(a).lord,sequence[i]);
    assert.equal(ashtottariSeed(a).elapsedMs,0);
    const prev = ashtottariSeed(a-1e-10);
    assert.equal(prev.lord,sequence[(i+7)%8]);
    assert.ok(prev.remainingMs>=1 && prev.remainingMs<10);
  }
  for (const value of [NaN,Infinity,-0.1,360]) assert.throws(()=>ashtottariSeed(value));
});

test("The birth balance retains the full Mercury span. Jupiter opens with Rahu and ends with Jupiter", () => {
  const result = ashtottari(delhi);
  assert.equal(result.status,"applicable");
  const roots = result.periods;
  assert.equal(roots[0].start,"1995-04-19T12:13:11.289Z");
  assert.equal(roots[0].end,"2012-04-18T15:01:59.961Z");
  assert.equal(Date.parse(roots[0].end)-Date.parse(delhi.birth.utc),result.seed.remainingMs);
  assert.equal(Date.parse(roots[8].start)-Date.parse(roots[0].start),108*YEAR);
  assert.equal(roots[2].start,"2022-04-19T01:09:32.121Z");
  const sub = ashtottariChildren(roots[2]);
  assert.deepEqual(sub.map(p=>p.lord),["Rahu","Venus","Sun","Moon","Mars","Mercury","Saturn","Jupiter"]);
  assert.equal(sub[1].start,"2024-05-29T02:45:47.577Z");
  assert.equal(sub[1].end,"2028-02-07T11:34:14.625Z");
  assert.equal(resolveCalculationRef(delhi,sub[1].ref),undefined);
  assert.equal(ashtottariInterval(result,result.birth,plus(result.birth,1))![0].path[0].start,roots[0].start);
  const weights = {Sun:6,Moon:15,Mars:8,Mercury:17,Saturn:10,Jupiter:19,Rahu:12,Venus:21};
  let level = [...roots];
  const refs = new Set<string>();
  for (let depth = 0; depth < 4; depth++) {
    for (const p of level) {
      assert.ok(!refs.has(p.ref)); refs.add(p.ref);
      assert.equal(p.level,depth);
      const children = ashtottariChildren(p);
      if (depth === 3) { assert.equal(children.length,0); continue; }
      assert.equal(children.length,8);
      assert.equal(children.at(-1)!.lord,p.lord);
      assert.equal(children.at(-1)!.end,p.end);
      for (const [i,c] of children.entries()) {
        assert.equal(c.start,i ? children[i-1].end : p.start);
        assert.ok(c.end>c.start);
        const expected = (Date.parse(p.end)-Date.parse(p.start))*weights[c.lord]/108;
        assert.ok(Math.abs(Date.parse(c.end)-Date.parse(c.start)-expected)<=1);
      }
    }
    level = level.flatMap(ashtottariChildren);
  }
});

test("Delhi local and UTC windows retain every change and assign the exact millisecond to the new path", () => {
  const a = ashtottari(delhi);
  assert.equal(a.status,"applicable");
  for (const zone of ["Etc/UTC","Asia/Kolkata"]) {
    const plan = timingPlan("2026-12-26",zone,"true");
    const full: DashaSegment<AshtottariPeriod>[] = ashtottariInterval(a,plan.start,plan.end)!;
    const parts = plan.windows.map(w=>segmentSlice(full,w));
    assert.deepEqual(parts.map(changeCounts),[[0,0,0,1],[0,0,1,8],[0,0,0,1]]);
    assert.equal(full.length,11);
    for (const [i,s] of full.entries()) {
      if (!i) continue;
      const ms = s.start;
      assert.equal(full[i-1].end,ms);
      const pair: DashaSegment<AshtottariPeriod>[] = ashtottariInterval(a,plus(ms,-1),plus(ms,1))!;
      assert.deepEqual(pair.map(r=>r.path),[full[i-1].path,s.path]);
      assert.deepEqual(pair[1].changed,s.changed);
    }
    const may = full.find(s=>s.changed.includes(2))!;
    assert.equal(may.start,"2027-05-21T02:31:29.366Z");
    assert.deepEqual(may.changed,[2,3]);
    for (const [date,lords] of [["2026-12-26","Jupiter/Venus/Rahu/Venus"],["2027-06-26","Jupiter/Venus/Venus/Moon"]] as const) {
      const selected = activeAt(full,eventInstants(date,"12:00",zone)[0])!;
      assert.equal(selected.path.map(p=>p.lord).join("/"),lords);
    }
  }
  const transition = a.periods[2].start;
  assert.deepEqual(ashtottariInterval(a,plus(transition,-1),plus(transition,1))![1].changed,[0,1,2,3]);
  for (const [from,to] of [[plus(a.birth,-1),a.birth],[start,start],[end,start],[start,plus(start,371*86400000)],
    [a.periods.at(-1)!.end,plus(a.periods.at(-1)!.end,1)]]) assert.equal(ashtottariInterval(a,from,to),null);
});

test("Never use legacy, inconsistent or incomplete data to create Ashtottari periods", () => {
  assert.equal(ashtottari({...delhi,version:LEGACY_ASTROLOGY_VERSION}).status,"requires-v6");
  for (const broken of [{...delhi,dashaBasis:undefined},{...delhi,dashaBasis:{...delhi.dashaBasis,longitude:20}},
    {...delhi,birth:{...delhi.birth,nodes:"mean"}},{...delhi,charts:{...delhi.charts,D1:sydney.charts.D1}},
    {...delhi,birth:{...delhi.birth,utc:"invalid"}},{...delhi,dashaBasis:{...delhi.dashaBasis,method:"other"}}]) {
    const unavailable = ashtottari(broken as AstrologyCalculation);
    assert.equal(unavailable.status,"invalid");
    assert.equal(ashtottariInterval(unavailable,start,end),null);
  }
});
