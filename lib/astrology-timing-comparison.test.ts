import test from "node:test";
import assert from "node:assert/strict";
import { calculateAstrology } from "./astrology/engine-core";
import { calculateYearTransits } from "./astrology/year-transit-core";
import { questionTools } from "./astrology/question-tools";
import { changeCounts, compareTiming, eventLinks, loadTiming, segmentSlice, timingPlan, TimingError } from "./astrology/timing-comparison";
import { calculationPeriods, dashaChildren, periodAt } from "./astrology/dasha";

const utc = "Etc/UTC", start = "2026-12-26";
const cases = [
  { date: "1980-02-29", time: "03:14:15", timezone: "Australia/Sydney", latitude: -33.86, longitude: 151.21, nodes: "mean",
    counts: [18, 93, 19], changes: [[[0,0,0,3],[0,1,3,22]],[[0,0,3,23],[0,1,8,66]],[[0,0,1,7],[0,0,1,9]]], split: 3 },
  { date: "1996-09-18", time: "14:50:00", timezone: "Asia/Kolkata", latitude: 28.61, longitude: 77.21, nodes: "true",
    counts: [28, 137, 27], changes: [[[0,0,1,4],[0,1,3,25]],[[0,0,1,13],[0,1,13,106]],[[0,0,0,2],[0,1,2,13]]], split: 7 },
] as const;
const fixtures = cases.map(({ counts, changes, split, ...birth }) => {
  const result = calculateAstrology({ ...birth, place: "Synthetic", accuracy: "exact" });
  const years = timingPlan(start, utc, birth.nodes).requests.map(calculateYearTransits);
  return { result, years, counts, changes, split };
});
const relocation = "Меня зовут руководить командой за границей, супруг остаётся дома, придётся платить за два жилья. Стоит ли ехать сейчас?";

for (const { result, years, counts, changes, split } of fixtures) {
  test(result.birth.timezone + ": both windows and the gap preserve every change and station", () => {
    const before = structuredClone(result);
    const { windows } = compareTiming(result, start, utc, years);
    assert.deepEqual(windows.map(w => w.transits.length), counts);
    assert.deepEqual(windows.map(w => w.periods.map(p => changeCounts(p.segments!))), changes);
    const startEvents = windows[0].transits.filter(t => t.at.utc.startsWith("2026"));
    assert.equal(startEvents.length, split);
    const all = windows.flatMap(w => w.transits);
    const expected = years.flatMap(y => y.events).filter(e => e.at.utc >= windows[0].start && e.at.utc < windows[2].end);
    assert.deepEqual(all.map(e => e.ref), expected.map(e => e.ref));
    assert.equal(new Set(all.map(e => e.ref)).size, all.length);
    assert.ok(all.some(e => e.kind === "ingress" && e.direction === "retrograde" && e.planet === "Jupiter"));
    assert.ok(all.some(e => e.kind === "station" && e.planet === "Mars" && e.direction === "retrograde"));
    const entered = all.filter(e => e.kind === "ingress" && e.planet === "Jupiter");
    assert.ok(entered.some(e => entered.some(r => r.toSign === e.fromSign && r.direction !== e.direction)));
    for (const w of windows) {
      assert.equal(w.opening.length, 9);
      for (const {system, segments} of w.periods) {
        const periods = calculationPeriods(result, system);
        assert.equal(segments![0].start, w.start);
        assert.equal(segments!.at(-1)!.end, w.end);
        for (const e of w.transits) {
          const active = segments!.filter(s => s.start <= e.at.utc && s.end > e.at.utc);
          assert.equal(active.length, 1);
          const major = periodAt(periods, e.at.utc)!;
          assert.equal(active[0].path[1].ref, periodAt(dashaChildren(major, system), e.at.utc)!.ref);
        }
      }
    }
    assert.deepEqual(result,before);
  });
}

test("The same Mars event contacts different natal houses. Mercury is one link with multiple roles in Delhi", () => {
  const maps = fixtures.map(({result,years}) => {
    const q = questionTools(result.charts.D1, relocation)!;
    const summer = compareTiming(result,start,utc,years).windows[2];
    const mars = summer.transits.find(e => e.planet === "Mars")!;
    const mercury = summer.transits.find(e => e.planet === "Mercury")!;
    return { mars, mercury: eventLinks(mercury,q) };
  });
  assert.equal(maps[0].mars.at.utc,maps[1].mars.at.utc);
  assert.deepEqual(maps.map(x => x.mars.fromLagna),[9,10]);
  assert.deepEqual(maps[1].mercury.rules,[7,10]);
  assert.deepEqual(maps[1].mercury.roles,["DK"]);
  assert.deepEqual(maps[1].mercury.touched,[7]);
});

test("Owner routing distinguishes implemented analyses, D9 and planned period systems", () => {
  const chart = fixtures[1].result.charts.D1;
  const pick = (s:string) => questionTools(chart,s)!;
  assert.deepEqual(pick("Ашттотари даша, Чара-даша, Навамша даша").pending,["ashtottari","chara","navamsha"]);
  assert.deepEqual(pick("Ashtottari, Chara Dasha and Navamsa Dasha").pending,["ashtottari","chara","navamsha"]);
  assert.deepEqual(pick("Navamsha D9, чара-караки").pending,[]);
  assert.equal(pick("анализ арудх").arudhas.length,12);
  assert.equal(pick("анализ карак").karakas.length,8);
  assert.equal(pick("переезд через полгода").needsTiming,true);
  assert.deepEqual(pick("They want me to head up our new office overseas. My wife and I would be paying rent in two places.").topics,
    ["work", "home", "money", "partner"]);
  assert.deepEqual(pick("career").houses.map(h=>h.number),[10]);
});

test("Civil midnights use the event zone and reject nonexistent or repeated clocks", () => {
  const p = timingPlan("2027-03-01","America/New_York","true");
  assert.equal(p.start,"2027-03-01T05:00:00.000Z");
  assert.equal(p.windows[0].end,"2027-03-31T04:00:00.000Z");
  assert.equal(p.windows[2].start,"2027-09-01T04:00:00.000Z");
  assert.equal(timingPlan("2027-08-31",utc,"true").windows[2].start,"2028-02-29T00:00:00.000Z");
  assert.equal(timingPlan("2027-01-01","Asia/Bishkek","true").requests.length,2);
  for (const [date,zone] of [["2027-01-02",""],["2027-02-29",utc],["2011-12-30","Pacific/Apia"],
    ["2024-11-03","America/Havana"],["2100-10-10",utc]]) {
    assert.throws(()=>timingPlan(date,zone,"true"), TimingError);
  }
});

test("Only the right interval owns a transition at its starting boundary", () => {
  const {result, years} = fixtures[0];
  const rows = compareTiming(result,start,utc,years).windows[0].periods[1].segments!;
  const boundary = rows[1].start, end = rows[2].start;
  assert.equal(segmentSlice(rows,{start:rows[0].start,end:boundary}).length,1);
  assert.deepEqual(segmentSlice(rows,{start:boundary,end})[0].changed,rows[1].changed);
  const middle = new Date(Date.parse(boundary)+1).toISOString();
  assert.deepEqual(segmentSlice(rows,{start:middle,end})[0].changed,[]);
});

test("Incomplete or mixed inputs are never reported as a quiet period", () => {
  const {result,years} = fixtures[0];
  for (const y of [[years[0]], [years[1],years[0]], [years[0],fixtures[1].years[1]],
    [years[0],{...years[1],events:[]}], [years[0],{...years[1],engineVersion:"mixed"}]]) {
    assert.throws(()=>compareTiming(result,start,utc,y),TimingError);
  }
  const mixed = {...result, planets:fixtures[1].result.planets};
  assert.throws(()=>compareTiming(mixed,start,utc,years),TimingError);
  const short = {...result, dashas:{...result.dashas, yogini:{...result.dashas.yogini,periods:[]}}};
  for (const w of compareTiming(short,start,utc,years).windows) {
    assert.equal(w.periods[1].segments,null);
    assert.ok(w.periods[0].segments?.length);
  }
});

test("Only node mode, UTC zone and year leave the browser. Aborting stops subsequent requests",async()=>{
  const {result,years} = fixtures[0];
  const calls:unknown[]=[];
  await loadTiming(result,start,utc,async input=>{ calls.push(input); return years[calls.length-1]; },new AbortController().signal);
  assert.deepEqual(calls,[2026,2027].map(year=>({year,timezone:utc,nodes:"mean"})));
  const abort = new AbortController();
  let i=0;
  await assert.rejects(loadTiming(result,start,utc,async()=>{ abort.abort();return years[i++]; },abort.signal),{name:"AbortError"});
  assert.equal(i,1);
});
