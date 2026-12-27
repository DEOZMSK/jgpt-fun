import test from "node:test";
import assert from "node:assert/strict";
import { calculateAstrology } from "./astrology/engine-core";
import { calculateYearTransits } from "./astrology/year-transit-core";
import { questionTools } from "./astrology/question-tools";
import { changeCounts, charaLinks, navamshaLinks, compareTiming, eventLinks, loadTiming, periodLinks, segmentSlice, sharedSignChanges, timingPlan, TimingError } from "./astrology/timing-comparison";
import { navamshaChildren, type NavamshaPeriod } from "./astrology/navamsha-dasha";
import { charaChildren, type CharaPeriod } from "./astrology/chara-dasha";
import { calculationPeriods, dashaChildren, periodAt } from "./astrology/dasha";
import { ashtottariChildren, type AshtottariPeriod } from "./astrology/ashtottari";
import { DateTime } from "luxon";
import { activeAt, chandraBala, eventInstants, lunarComparison, lunarOverlap, navaTara, navaTaraTable } from "./astrology/lunar-bala";
import { calculateLunarTrack } from "./astrology/lunar-track-core";
import { utcToJulianDays } from "./astrology/panchanga-core";
import { lahiriMotion } from "./astrology/positions-core";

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
    const { windows, ashtottari } = compareTiming(result, start, utc, years);
    assert.deepEqual(windows.map(w => w.transits.length), counts);
    assert.deepEqual(windows.map(w => w.periods.slice(0,2).map(p => changeCounts(p.segments!))), changes);
    if (result.birth.timezone === "Asia/Kolkata") {
      assert.equal(ashtottari.status,"applicable");
      assert.deepEqual(windows.map(w => changeCounts(w.periods[2].segments!)),[[0,0,0,1],[0,0,1,8],[0,0,0,1]]);
    } else {
      assert.equal(ashtottari.status,"excluded");
      assert.ok(windows.every(w=>w.periods.length===2));
    }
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
        assert.equal(segments![0].start, w.start);
        assert.equal(segments!.at(-1)!.end, w.end);
        for (const e of w.transits) {
          const active = segments!.filter(s => s.start <= e.at.utc && s.end > e.at.utc);
          assert.equal(active.length, 1);
          if (system === "ashtottari") {
            assert.equal(ashtottari.status,"applicable");
            let level: readonly AshtottariPeriod[] = ashtottari.periods;
            for (const item of active[0].path) {
              const p: AshtottariPeriod = activeAt(level, e.at.utc)!;
              assert.deepEqual(item, p);
              level = ashtottariChildren(p);
            }
          } else {
            const major = periodAt(calculationPeriods(result, system), e.at.utc)!;
            assert.equal(active[0].path[1].ref, periodAt(dashaChildren(major, system), e.at.utc)!.ref);
          }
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

test("The Delhi relocation uses one D1 link per Ashtottari lord, including repeated Venus and AmK Rahu", () => {
  const { result, years } = fixtures[1];
  const { windows } = compareTiming(result,start,result.birth.timezone,years);
  const question = questionTools(result.charts.D1,relocation)!;
  const [first,later] = [0,2].map(i => periodLinks(windows[i].periods[2].segments![0].path, question));
  const rahu = first.find(p => p.name === "Rahu")!;
  assert.deepEqual([rahu.house,rahu.touched,rahu.roles,rahu.levels],[10,[10],["AmK"],[3]]);
  assert.deepEqual(first.find(p => p.name === "Jupiter")!.rules,[4]);
  assert.equal(later.filter(p => p.name === "Venus").length,1);
  const venus = later.find(p => p.name === "Venus")!;
  assert.deepEqual([venus.house,venus.levels,venus.relevant],[8,[2,3],false]);
  assert.equal(later.some(p=>p.name==="Rahu"),false);
});

test("Relocation sign periods retain all transitions, including between the two local departure dates", () => {
  for (const [index,{result,years}] of fixtures.entries()) {
    const question = questionTools(result.charts.D1,relocation)!;
    for (const zone of [utc,result.birth.timezone]) {
      const {chara,windows} = compareTiming(result,start,zone,years);
      assert.equal(chara.status,"available");
      assert.deepEqual(windows.map(w=>changeCounts(w.chara!)),[[0,0],[0,index ? 0 : 1],[0,0]]);
      for (const w of windows) {
        assert.equal(w.chara![0].start,w.start);
        assert.equal(w.chara!.at(-1)!.end,w.end);
        for (const e of w.transits) {
          const major: CharaPeriod = activeAt(chara.periods,e.at.utc)!;
          assert.deepEqual(activeAt(w.chara!,e.at.utc)!.path,[major,activeAt(charaChildren(major),e.at.utc)]);
        }
      }
      const paths = [0,2].map(i=>activeAt(windows[i].chara!,eventInstants(i?"2027-06-26":start,"12:00",zone)[0])!.path);
      assert.deepEqual(paths.map(path=>path.map(p=>p.sign)),index ? [[5,11],[5,11]] : [[3,7],[3,6]]);
      const [first,later] = paths.map(p=>charaLinks(p,question));
      if (!index) {
        assert.equal(windows[1].chara![1].start,"2027-02-28T01:25:40.152Z");
        assert.deepEqual(first[1].contacts[0].arudhas,["A2"]);
        assert.equal(later[1].contacts[0].house,10);
        assert.deepEqual(later[1].contacts.find(x=>x.target===4)!.arudhas,["A10"]);
      } else {
        assert.deepEqual(first,later);
        assert.deepEqual(first[0].contacts[0].karakas,[{role:"AmK",name:"Rahu"},{role:"DK",name:"Mercury"}]);
        assert.deepEqual(first[1].contacts.find(x=>x.target===2)!.arudhas,["A4","A10"]);
        const both = charaLinks([paths[0][0],{...paths[0][1],sign:5}],question);
        assert.deepEqual(both.map(s=>s.levels),[[1,2]]);
        const uncertain = charaLinks(paths[0],{...question,
          karakas:question.karakas.map(k=>({...k,status:"shared" as const})),
          arudhas:question.arudhas.map(a=>({...a,sign:null}))});
        assert.ok(uncertain.every(s=>s.contacts.every(c=>!c.karakas.length&&!c.arudhas.length)));
      }
    }
  }
});

test("Two relocation charts keep D9 houses and projected D1 roles separate at the local transitions", () => {
  for (const [index, { result, years }] of fixtures.entries()) {
    const { windows, navamsha } = compareTiming(result,start,result.birth.timezone,years);
    assert.equal(navamsha.status,"available");
    const [a,gap,b] = windows.map(w=>w.navamsha!);
    assert.deepEqual([a,gap,b].map(changeCounts),[[0,0],[0,1],[0,0]]);
    assert.deepEqual([a,b].map(rows=>rows[0].path.map(p=>p.sign)),index ? [[4,0],[4,1]] : [[9,6],[9,7]]);
    const edge = index ? "2027-03-20T06:36:59.088Z" : "2027-02-28T01:25:40.152Z";
    assert.equal(gap[0].end,edge);
    assert.deepEqual(windows.flatMap(sharedSignChanges),index ? [] : [edge]);
    assert.deepEqual(sharedSignChanges({...windows[1],chara:null}),[]);
    assert.deepEqual(sharedSignChanges({...windows[1],navamsha:null}),[]);
    for (const w of windows) {
      for (const e of w.transits) {
        const major: NavamshaPeriod = activeAt(navamsha.periods,e.at.utc)!;
        assert.deepEqual(activeAt(w.navamsha!,e.at.utc)!.path,[major,activeAt(navamshaChildren(major),e.at.utc)]);
      }
    }
    for (const [i,date] of [[0,start],[2,"2027-06-26"]] as const) {
      const [noon] = eventInstants(date,"12:00",result.birth.timezone);
      assert.deepEqual(activeAt(windows[i].navamsha!,noon)?.path,windows[i].navamsha![0].path);
    }
    assert.equal(activeAt(gap,edge),gap[1]);
    assert.equal(a[0].path[1].ref,gap[0].path[1].ref);
    assert.equal(b[0].path[1].ref,gap[1].path[1].ref);
    const question = questionTools(result.charts.D1,relocation)!;
    const [first,later] = [a,b].map(s=>navamshaLinks(s[0].path,question,navamsha));
    assert.deepEqual([first[1].house,later[1].house],index ? [6,7] : [10,11]);
    assert.deepEqual(later[1].contacts.filter(c=>c.house).map(c=>c.house),index ? [7,12] : [4,7]);
    assert.deepEqual(later[1].contacts.flatMap(c=>c.arudhas),index ? ["A7"] : ["A7","A4"]);
    assert.deepEqual(later[1].contacts.flatMap(c=>c.karakas),index ?
      [{role:"AmK",name:"Rahu"},{role:"DK",name:"Mercury"}] : [{role:"DK",name:"Saturn"}]);
    const both = navamshaLinks([b[0].path[0],{...b[0].path[1],sign:b[0].path[0].sign}],question,navamsha);
    assert.equal(both.length,1);
    assert.deepEqual(both[0].levels,[1,2]);
  }
});

test("Owner routing distinguishes D9, Navamsha periods and Chara periods", () => {
  const chart = fixtures[1].result.charts.D1;
  const pick = (s:string) => questionTools(chart,s)!;
  for (const q of ["Ашттотари даша, Чара-даша, Навамша даша", "Ashtottari, Chara Dasha and Navamsa Dasha",
    "Navāṃśa Daśā", "по Навамша-даше", "Navamsha Dasa", "покажи Навамшу дашу"]) {
    assert.equal(pick(q).asksNavamsha,true);
    assert.equal(pick(q).needsTiming,true);
  }
  for (const q of ["Navamsha D9, чара-караки", "Навамша", "D9", "Chara Dasha"]) assert.equal(pick(q).asksNavamsha,false);
  for (const q of ["Чара-даша", "по Чара даше", "Chara Dasha", "Chara Dasa", "Cara Daśā"]) {
    assert.equal(pick(q).asksChara,true);
    assert.equal(pick(q).needsTiming,true);
  }
  for (const q of ["Chara karakas", "чара-караки", "Navamsha Dasha"]) assert.equal(pick(q).asksChara,false);
  for (const q of ["Ашттотари","Аштоттари-даша","Ashtottari","Aṣṭottarī"]) {
    assert.equal(pick(q).asksAshtottari,true);
    assert.equal(pick(q).needsTiming,true);
  }
  assert.equal(pick("анализ арудх").arudhas.length,12);
  assert.equal(pick("анализ карак").karakas.length,8);
  assert.equal(pick("переезд через полгода").needsTiming,true);
  for (const q of ["Nava Tara","Чандра-бала","Тара-бала","нава-тара-чакра","Tarabala","Chandra Bala"]) {
    assert.equal(pick(q).needsTiming, true);
  }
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

test("The annual transport sends only node mode, UTC zone and year. Aborting stops subsequent requests",async()=>{
  const {result,years} = fixtures[0];
  const calls:unknown[]=[];
  await loadTiming(result,start,utc,async input=>{ calls.push(input); return years[calls.length-1]; },new AbortController().signal);
  assert.deepEqual(calls,[2026,2027].map(year=>({year,timezone:utc,nodes:"mean"})));
  const abort = new AbortController();
  let i=0;
  await assert.rejects(loadTiming(result,start,utc,async()=>{ abort.abort();return years[i++]; },abort.signal),{name:"AbortError"});
  assert.equal(i,1);
});

test("Nava Tara covers 27 distinct stars once, with inclusive wraparound in each of three cycles", () => {
  assert.deepEqual(navaTara(26, 0), { number: 2, count: 2, cycle: 1, supported: true });
  assert.deepEqual(navaTara(18, 23), { number: 6, count: 6, cycle: 1, supported: true });
  for (let natal = 0; natal < 27; natal++) {
    const table = navaTaraTable(natal);
    assert.equal(new Set(table.flatMap(r => r.stars)).size, 27);
    assert.deepEqual(table.filter(r => r.supported).map(r => r.number), [2,4,6,8,9]);
    for (const r of table) for (const [i, star] of r.stars.entries()) {
      assert.deepEqual(navaTara(natal,star), {
        number: r.number, count: r.number + i * 9, cycle: i + 1, supported: r.supported,
      });
    }
  }
  assert.throws(() => navaTara(0,27));
  assert.throws(() => navaTara(-1,0));
});

test("Chandra Bala separates the phase variant from the six base signs for every natal Moon", () => {
  for (let natal = 0; natal < 12; natal++) for (const phase of [0,1]) {
    const all = Array.from({length:12}, (_, i) => chandraBala(natal,(natal+i)%12,phase));
    assert.deepEqual(all.filter(c => c.base).map(c => c.house),[1,3,6,7,10,11]);
    assert.deepEqual(all.filter(c => c.phaseOnly).map(c => c.house),phase ? [4,8,12] : [2,5,9]);
    assert.ok(all.every(c => !(c.base && c.phaseOnly)));
  }
  assert.throws(() => chandraBala(12,0,0));
  assert.throws(() => chandraBala(0,0,2));
});

test("local civil events preserve offsets, both occurrences of a fold, and never normalize a missing time", () => {
  assert.deepEqual(eventInstants("2027-04-04","02:30","Australia/Sydney"),
    ["2027-04-03T15:30:00.000Z","2027-04-03T16:30:00.000Z"]);
  assert.deepEqual(eventInstants("2027-10-03","02:30","Australia/Sydney"),[]);
  assert.deepEqual(eventInstants("2011-12-30","12:00","Pacific/Apia"),[]);
  assert.deepEqual(eventInstants("2027-06-26","12:52:29","Asia/Kolkata"),
    eventInstants("2027-06-26","17:22:29","Australia/Sydney"));
  for (const [date,time,zone] of [["2027-02-29","01:00",utc],[start,"24:00",utc],[start,"","Asia/Kolkata"],
    [start,"12:00",""],[start,"12:00","Invalid/Zone"]]) assert.deepEqual(eventInstants(date,time,zone),[]);
});

const reference = calculateLunarTrack({ start: "2026-12-26T00:00:00.000Z", end: "2027-07-26T00:00:00.000Z" });
for (const [i,{result,years}] of fixtures.entries()) {
  test(result.birth.timezone + ": one lunar state per transit, dasha boundary and instant across the full UTC range", () => {
    const timing = compareTiming(result,start,utc,years);
    const before = structuredClone(timing);
    const analysis = lunarComparison(timing,reference);
    assert.deepEqual(analysis.natal, i ? {sign:7,nakshatra:16} : {sign:3,nakshatra:8});
    assert.deepEqual(analysis.windows.map(r => r.length),[42,210,43]);
    for (const [j,w] of timing.windows.entries()) {
      const rows = analysis.windows[j];
      assert.equal(rows[0].start,w.start);
      assert.equal(rows.at(-1)!.end,w.end);
      assert.equal(activeAt(rows,w.end),undefined);
      let cursor = w.start;
      for (const r of rows) {
        assert.equal(r.start,cursor);
        assert.equal(activeAt(rows,r.start),r);
        assert.ok(r.end > r.start);
        const middle = DateTime.fromMillis(Math.floor((Date.parse(r.start)+Date.parse(r.end))/2),{zone:utc});
        const tt = utcToJulianDays(middle)[0];
        const moon = lahiriMotion(tt,"Moon",result.birth.nodes).longitude;
        const sun = lahiriMotion(tt,"Sun",result.birth.nodes).longitude;
        assert.equal(r.sign,Math.floor(moon/30));
        assert.equal(r.star,Math.floor(moon*27/360));
        assert.equal(r.paksha,(moon-sun+360)%360 < 180 ? 0 : 1);
        cursor = r.end;
      }
      for (const e of w.transits) {
        const row = activeAt(rows,e.at.utc)!;
        assert.ok(row);
        if (e.planet === "Moon") {
          assert.equal(row.sign,e.toSign);
          assert.equal(row.start,e.at.utc);
          assert.equal(row.chandra.house,e.fromMoon);
        }
      }
      for (const p of w.periods) for (const s of p.segments!) assert.ok(activeAt(rows,s.start));
    }
    assert.deepEqual(before,timing);
  });

  test(result.birth.timezone + ": local relocation windows and the June ingress distinguish the natal Moons", () => {
    const zone = result.birth.timezone;
    const timing = compareTiming(result,start,zone,years);
    const track = calculateLunarTrack({start:timing.windows[0].start,end:timing.windows[2].end});
    const { windows } = lunarComparison(timing,track);
    const first = activeAt(windows[0],eventInstants(start,"12:00",zone)[0])!;
    const later = activeAt(windows[2],eventInstants("2027-06-26","12:00",zone)[0])!;
    assert.deepEqual([first.star,first.tara.number,first.chandra.house,first.chandra.base],i ? [7,1,9,false] : [7,9,1,true]);
    assert.deepEqual([later.star,later.tara.number,later.chandra.house,later.chandra.phaseOnly],i ? [24,9,4,true] : [24,8,8,true]);
    assert.equal(later.end.slice(0,19),"2027-06-26T07:22:29");
    const after = activeAt(windows[2],later.end)!;
    assert.equal(after.star,later.star);
    assert.equal(after.chandra.house,i ? 5 : 9);
    assert.equal(after.chandra.phaseOnly,false);
    assert.equal(after.chandra.base,false);
    assert.deepEqual([0,2].map(k => Math.round(lunarOverlap(windows[k]).coreMs/60000)), i ? [9184,9059] : [12420,10828]);
    const mercury = timing.windows[2].transits.find(e => e.planet==="Mercury" && e.kind==="station")!;
    assert.ok(mercury.at.utc.startsWith("2027-07-04"));
    assert.equal(DateTime.fromISO(mercury.at.utc,{zone}).toISODate(),"2027-07-05");
    assert.equal(activeAt(windows[2],mercury.at.utc)!.chandra.house,i ? 8 : 12);
  });
}

test("never combine a different range, engine or inconsistent Moon with valid timing data",()=>{
  const {result,years} = fixtures[0];
  const timing = compareTiming(result,start,utc,years);
  assert.throws(()=>lunarComparison(timing,{...reference,engineVersion:"different"}));
  assert.throws(()=>lunarComparison(compareTiming(result,start,"Asia/Kolkata",years),reference));
  const changed = structuredClone(reference);
  const i = changed.nakshatra.findIndex(s=>s.index === 9);
  changed.nakshatra[i-1].end = changed.nakshatra[i].start = new Date(Date.parse(changed.nakshatra[i].start)+1000).toISOString();
  assert.throws(()=>lunarComparison(timing,changed),/Unmatched/);
  assert.equal(timing.windows[0].transits.length,18);
});
