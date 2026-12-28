import assert from "node:assert/strict";
import test from "node:test";
import { DateTime } from "luxon";
import { calculateAstrology } from "./astrology/engine-core";
import { readMunthaYears } from "./astrology/muntha";
import { muddaInput, readMudda } from "./astrology/mudda";
import { calculateMudda } from "./astrology/mudda-core";
import { patyayini } from "./astrology/patyayini";
import { utcToJulianDays } from "./astrology/panchanga-core";
import { lahiriMotion, lahiriPositions } from "./astrology/positions-core";
import { questionTools } from "./astrology/question-tools";
import { tajikaAspects, tajikaIntervals } from "./astrology/tajika";
import { CONTACT_LIMIT, contactCoverage, contactPairs, validContacts, verifiedContact } from "./astrology/tajika-contact";
import { returnContacts, traceContact } from "./astrology/tajika-contact-core";
import { timingPlan } from "./astrology/timing-comparison";
import { solarOverlap, varshaInput } from "./astrology/varshaphala";
import { calculateVarshaphala } from "./astrology/varshaphala-core";
import { varshesha } from "./astrology/varshesha";

const examples=[
  {date:"1980-02-29",time:"03:14:15",timezone:"Australia/Sydney",latitude:-33.86,longitude:151.21,nodes:"mean"},
  {date:"1996-09-18",time:"14:50:00",timezone:"Asia/Kolkata",latitude:28.61,longitude:77.21,nodes:"true"},
] as const;
const cases=examples.map(b=>{
  const c=calculateAstrology({...b,accuracy:"exact",place:"Synthetic"});
  const input=varshaInput(c,timingPlan("2026-12-26",b.timezone,b.nodes),b);
  const result=calculateVarshaphala(input);
  const data=readMunthaYears(c,input,result)!;
  return {c,input,result,data};
});
const years=cases.flatMap(d=>d.data.annual.years);
const epoch=Date.parse(years[0].start);
const day=86400000;
const jd=(ms:number)=>utcToJulianDays(DateTime.fromMillis(ms,{zone:"UTC"}));
type Path=(days:number)=>[number,number];
function run(left:Path,right:Path) {
  function position(path:Path,ms:number) {
    const [degrees,speed]=path((ms-epoch)/day);
    return {longitude:(degrees%360+360)%360,speed};
  }
  const planets=years[0].planets.map(p=>p.name==="Moon" || p.name==="Venus" ?
    {...p,...position(p.name==="Moon"?left:right,epoch)} : p);
  const pair=tajikaAspects({...years[0],planets})!.pairs.find(p=>p.key==="Moon-Venus")!;
  const hit=traceContact(pair,epoch,(n,t)=>position(n==="Moon"?left:right,t));
  return {...hit,days:(Date.parse(hit.at!)-epoch)/day};
}

test("Rao 29.2.3–4 Moon–Venus sextiles and real rates instead of fixed speed order",()=>{
  const venus:Path=t=>[199+t,1];
  const forward=run(t=>[134+13*t,13],venus);
  assert.equal(forward.event,"ithasala");
  assert.ok(Math.abs(forward.days-5/12)<2/day);
  const back=run(t=>[143+13*t,13],venus);
  assert.equal(back.event,"eesarpha");
  assert.ok(Math.abs(back.days+4/12)<2/day);
  assert.equal(run(t=>[138+12*t,12],t=>[204-t,-1]).event,"ithasala");
  assert.equal(run(t=>[139+13*t,13],venus).event,"exact");
  assert.equal(run(t=>[138+t,1],venus).event,"steady");
  assert.equal(run(t=>[135+.012*t,.012],t=>[199+.01*t,.01]).event,"limit");
  assert.throws(()=>run(t=>[134+13*t,13],t=>[169+t,1])); // neutral
  assert.throws(()=>run(t=>[131+13*t,13],venus)); // mean orb only
});

test("Pisces seam and a sign exit before a station even inside a single sampling step",()=>{
  const hit=run(t=>[359+13*t,13],t=>[59.99+t,1]);
  assert.equal(hit.event,"ingress");
  assert.equal(hit.planet,"Venus");
  assert.ok(Math.abs(hit.days-.01)<2/day);
  // Leaves Pisces and re-enters before the six-hour sample.
  const loop=run(t=>[359.99+.6*t-3*t*t,.6-6*t],t=>[59.4+t,1]);
  assert.equal(loop.event,"ingress");
  assert.equal(loop.planet,"Moon");
  assert.ok(loop.days>0 && loop.days<.1);
  const concurrent=run(t=>[359+2*t,2],t=>[59.5+t,1]);
  assert.equal(concurrent.event,"uncertain");
});

test("Return the first crossing before a reversal and never continue past a failed approach",()=>{
  const curved:Path=t=>[15+3*t-10*t*t,3-20*t];
  const double=run(curved,t=>[75.075+t,1]);
  assert.equal(double.event,"ithasala");
  assert.ok(Math.abs(double.days-.05)<2/day);
  const miss=run(curved,t=>[75.2+t,1]);
  assert.equal(miss.event,"turn");
  assert.ok(Math.abs(miss.days-.1)<2/day);
  assert.equal(run(curved,t=>[77-t,-1]).event,"station");
  assert.equal(run(t=>[15-3*t-10*t*t,-3-20*t],t=>[77+t,1]).event,"station");
});

test("Real Mercury and Jupiter stations truncate future and past searches, respectively",()=>{
  for (const [start,key,name] of [
    ["2026-02-24T00:00:00.000Z","Mercury-Venus","Mercury"],
    ["2026-03-14T00:00:00.000Z","Sun-Jupiter","Jupiter"],
  ] as const) {
    const [jdTT,jdUT1]=jd(Date.parse(start));
    const chart={...years[0],start,...lahiriPositions({jdTT,jdUT1},examples[0])};
    const found=returnContacts(chart).events.find(c=>c.key===key)!;
    assert.equal(found.event,"station");
    assert.equal(found.planet,name);
    const at=Date.parse(found.at!);
    const speed=(n:number)=>lahiriMotion(jd(at+n)[0],name,"mean").speed;
    assert.ok(speed(-60000)*speed(60000)<0);
    assert.equal(at>Date.parse(start),name==="Mercury");
  }
});

test("14 crossings, two interrupted arcs and all seven lunar pairs on the three return charts",()=>{
  const all=years.flatMap(y=>y.contacts.events);
  assert.equal(all.length,16);
  assert.equal(all.filter(c=>c.event==="ithasala").length,7);
  assert.equal(all.filter(c=>c.event==="eesarpha").length,7);
  assert.equal(all.filter(c=>c.key.includes("Moon") && verifiedContact(c)).length,7);
  assert.equal(years[1].contacts.events.find(e=>e.key==="Mercury-Jupiter")?.event,"turn");
  assert.equal(years[2].contacts.events.find(e=>e.key==="Sun-Mars")?.planet,"Mars");
  assert.deepEqual(cases.flatMap(d=>d.data.rows.map(r=>varshesha(r)!.choice!.lord?.name)),["Mars","Jupiter","Mercury"]);
  for(const year of years) {
    const events=year.contacts.events;
    for(const [i,p] of contactPairs(year).entries()) {
      const e=events[i], at=Date.parse(e.at!), start=Date.parse(year.start);
      const direction=Math.sign(at-start);
      const state=(ms:number)=>{
        const [tt]=jd(ms);
        const a=lahiriMotion(tt,p.a.name,"mean"), b=lahiriMotion(tt,p.b.name,"mean");
        return {a,b,angle:b.longitude-a.longitude-30*(p.b.sign-p.a.sign)};
      };
      // Recheck the open arc at one-hour spacing on the same ephemeris.
      for(let dt=0;dt<Math.abs(at-start);dt+=3600000) {
        const {a,b,angle}=state(start+dt*direction);
        assert.equal(Math.floor(a.longitude/30),p.a.sign);
        assert.equal(Math.floor(b.longitude/30),p.b.sign);
        assert.ok(a.speed*p.a.speed>0 && b.speed*p.b.speed>0);
        assert.ok(angle*(p.b.degree-p.a.degree)>0);
        assert.ok((b.speed-a.speed)*p.aspect!.relative>0);
      }
      if (verifiedContact(e)) {
        assert.ok(Math.abs(state(at).angle)<3e-7);
        assert.ok(state(at-60000).angle*state(at+60000).angle<0);
        assert.equal(direction,e.event==="ithasala" ? 1 : -1);
      } else if (e.event==="turn") {
        const gap=(ms:number)=>Math.abs(state(ms).angle);
        assert.ok(gap(at)>1.405 && gap(at)<1.406 && gap(at)<gap(at-60000) && gap(at)<gap(at+60000));
      } else {
        assert.equal(e.event,"ingress");
        assert.ok(state(at+60000).b.longitude>90 && state(at-60000).b.longitude<90);
      }
    }
  }
});

test("Reject mismatched event data and keep site, node and single-instant choices independent",()=>{
  const {c,input,result}=cases[0];
  const year=years[0], {events}=year.contacts;
  const first=events[0];
  for(const patch of [{event:"eesarpha"},{at:year.start},{planet:"Mars"},{key:events[1].key},
    {at:new Date(epoch+CONTACT_LIMIT+1).toISOString()},{event:"ingress"},{at:"bad"}]) {
    const contacts={...year.contacts,events:[{...first,...patch},...events.slice(1)]};
    assert.equal(readMunthaYears(c,input,{...result,years:[{...year,contacts},years[1]]}),null);
  }
  assert.equal(validContacts({...year.contacts,events:events.slice(1)},year),false);
  assert.equal(validContacts(years[1].contacts,year),false);
  const other=calculateVarshaphala({...input,latitude:10,longitude:8,nodes:"true",end:new Date(Date.parse(input.start)+1).toISOString()});
  assert.deepEqual(other.years[0].contacts,year.contacts);
});

test("Both dasha clocks cover 159 slices across the windows and gap, without double counting",()=>{
  const expected=[
    [9,5,0,0,1343424749],[20,4,0,0,717019794],[49,14,2,14,2783906577],[9,1,0,1,151855453],
    [13,3,0,2,272403684],[47,18,7,3,5253056360],[16,9,7,1,1696053454],
  ];
  for (const {c,data} of cases) {
    const clocks=readMudda(data,calculateMudda(muddaInput(data)))!;
    const plan=timingPlan("2026-12-26",c.birth.timezone,c.birth.nodes);
    data.rows.forEach((row,i)=>{
      const {year}=row, pat=patyayini(year);
      assert.equal(pat.issue,null);
      const lord=varshesha(row)!.choice!.lord!.name;
      for(const w of plan.windows) {
        const range=solarOverlap(year,w);
        if (!range) continue;
        const segments: ReturnType<typeof tajikaIntervals> = tajikaIntervals(tajikaAspects(year)!,pat.periods,clocks[i],range);
        assert.ok(segments);
        const v=contactCoverage(year.contacts,segments,lord);
        const [size,count,withLord,lunar,ms]=expected.shift()!;
        assert.deepEqual([segments.length,v.count,v.withLord,v.lunar],[size,count,withLord,lunar]);
        assert.ok(Math.abs(v.ms-ms)<100);
      }
    });
  }
  assert.equal(expected.length,0);
});

test("Named contacts prompt for annual charts in the owner workshop",()=>{
  const chart=cases[0].c.charts.D1;
  for (const q of ["Итхасала","Исарапха","Ишрафа","Ithasala","Eesarpha","Ishrafa","Itthasala"]) {
    assert.equal(questionTools(chart,q)?.asksVarsha,true,q);
  }
  assert.equal(questionTools(chart,"Moon phase")?.asksVarsha,false);
});
