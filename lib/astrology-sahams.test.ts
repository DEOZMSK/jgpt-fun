import assert from "node:assert/strict";
import test from "node:test";
import { calculateAstrology } from "./astrology/engine-core";
import { readMunthaYears } from "./astrology/muntha";
import { questionTools } from "./astrology/question-tools";
import { annualSahams, SAHAMS, sahamArc, sahamPositions } from "./astrology/sahams";
import { timingPlan } from "./astrology/timing-comparison";
import { varshaInput } from "./astrology/varshaphala";
import { calculateVarshaphala } from "./astrology/varshaphala-core";
import { varshesha } from "./astrology/varshesha";

const close=(a:number,b:number,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance, a+" vs "+b);
const positions={Sun:123+50/60,Moon:39+40/60,Mars:217+42/60,Mercury:138+19/60,
  Jupiter:249+38/60,Venus:141+45/60,Saturn:197+13/60};

test("directed arcs cross Aries, include both endpoints and never accept invalid angles",()=>{
  for (const c of [355,0,5]) assert.equal(sahamArc(5,355,c).correction,0);
  assert.equal(sahamArc(355,5,0).correction,30);
  assert.equal(sahamArc(355,5,0).longitude,20);
  assert.equal(sahamArc(3,3,3).correction,0);
  assert.equal(sahamArc(3,3,4).correction,30);
  assert.equal(sahamArc(10,0,350).house,3);
  for (const bad of [NaN,Infinity,-0.1,360]) {
    assert.throws(()=>sahamArc(20,bad,10),RangeError);
    assert.equal(sahamPositions(0,{...positions,Moon:bad},"day"),null);
    assert.equal(sahamPositions(bad,positions,"night"),null);
  }
});

test("Rao example 121 retains the lagna degree for house two even at night",()=>{
  const asc=280+50/60;
  const artha=sahamPositions(asc,{...positions,Saturn:19+10/60},"night")!.find(p=>p.id==="artha")!;
  close(artha.a.longitude,310+50/60);
  assert.equal(artha.b.source,"Saturn");
  assert.equal(artha.correction,0);
  close(artha.longitude,212.5);
  close(sahamArc(19+10/60,354+58/60,asc).longitude,335+2/60);
});

test("day example, reversed terms and the fixed night alternative stay distinct",()=>{
  const asc=219+26/60;
  const day=sahamPositions(asc,positions,"day")!;
  const night=sahamPositions(asc,positions,"night")!;
  close(day[0].longitude,135+16/60);
  close(day[2].longitude,322+49/60);
  assert.deepEqual(day.map(p=>p.id),SAHAMS);
  for (const [i,p] of day.entries()) {
    assert.equal(p.alternative,null);
    if (p.id==="paradesa" || p.id==="artha") assert.deepEqual(night[i],p);
    else {
      assert.deepEqual(night[i].a,p.b);
      assert.deepEqual(night[i].b,p.a);
      assert.equal(night[i].reversed,true);
    }
  }
  assert.equal(night.filter(p=>p.alternative).length,1);
  close(night[5].alternative!.longitude,day[5].longitude);
  assert.deepEqual(sahamPositions(asc,positions,null),[day[3],day[4]]);
});

const sydney={date:"1980-02-29",time:"03:14:15",timezone:"Australia/Sydney",latitude:-33.86,longitude:151.21,nodes:"mean"} as const;
function sample(b:{date:string;time:string;timezone:string;latitude:number;longitude:number;nodes:"mean"|"true"}) {
  const c=calculateAstrology({...b,accuracy:"exact",place:"Synthetic"});
  const input=varshaInput(c,timingPlan("2026-12-26",b.timezone,b.nodes),b);
  const {rows}=readMunthaYears(c,input,calculateVarshaphala(input))!;
  return {d1:c.charts.D1,rows};
}
const au=sample(sydney);
const delhi=sample({date:"1996-09-18",time:"14:50:00",timezone:"Asia/Kolkata",latitude:28.61,longitude:77.21,nodes:"true"});

test("three solar years, one group per ruler and no extra vote for a second rule",()=>{
  const rows=[...au.rows,...delhi.rows];
  assert.equal(au.rows.length,2);
  assert.equal(delhi.rows.length,1);
  const expected=[
    [58.82761,254.63468,179.00854,343.62658,127.47183,239.88893],
    [12.53960,102.33122,255.06485,189.30390,257.62193,1.89944],
    [257.79364,116.57795,1.85977,50.33772,200.33772,7.98583],
  ];
  const [first,second,third]=rows.map((row,i)=>{
    const s=annualSahams(row)!;
    assert.equal(s.phase,i===2?"day":"night");
    assert.equal(s.points.length,6);
    s.points.forEach((p,j)=>close(p.longitude,expected[i][j],0.0001));
    assert.deepEqual(s.groups.flatMap(g=>g.ids).sort(),[...SAHAMS].sort());
    assert.equal(new Set(s.groups.map(g=>g.lord)).size,s.groups.length);
    assert.equal(s.groups.find(g=>g.lord===s.rising)?.contact,undefined);
    return s;
  });
  assert.deepEqual(first.groups.find(g=>g.lord==="Jupiter")!.ids,["karma","paradesa"]);
  assert.equal(first.groups.find(g=>g.lord==="Mercury")!.contact?.event,"eesarpha");
  assert.equal(first.points[5].lord,varshesha(rows[0])!.choice?.lord?.name);
  assert.equal(first.points[5].alternative?.lord,"Venus");
  assert.equal(second.points[5].alternative?.lord,"Jupiter");
  const jupiter=second.groups.find(g=>g.lord==="Jupiter")!;
  assert.deepEqual(jupiter.ids,["rajya","artha"]);
  assert.equal(jupiter.contact?.event,"ithasala");
  assert.equal(jupiter.lord,varshesha(rows[1])!.choice?.lord?.name);
  assert.deepEqual(third.groups.find(g=>g.lord==="Venus")!.ids,["paradesa","artha"]);
  assert.equal(third.points[5].alternative,null);
});

test("a one-minute perturbation can change the ruler of Sydney Vivaha",()=>{
  const late=sample({...sydney,time:"03:15:15"});
  const shifted=annualSahams(late.rows[0])!.points[5];
  close(shifted.longitude,240.20974,0.0001);
  assert.equal(shifted.lord,"Jupiter");
  assert.equal(annualSahams(au.rows[0])!.points[5].lord,"Mars");
});

test("unavailable light, duplicate planets and node order cannot make up positions",()=>{
  const r=au.rows[0],year=r.year;
  const dark=annualSahams({...r,year:{...year,light:null}})!;
  assert.deepEqual(dark.points.map(p=>p.id),["paradesa","artha"]);
  assert.deepEqual(annualSahams({...r,year:{...year,planets:[...year.planets].reverse()}}),annualSahams(r));
  assert.equal(annualSahams({...r,year:{...year,planets:[...year.planets,year.planets[0]]}}),null);
  assert.equal(annualSahams({...r,year:{...year,planets:year.planets.slice(1)}}),null);
});

test("owner focus recognizes names and separates foreign travel from a local move",()=>{
  const ask=(q:string)=>questionTools(au.d1,q)!;
  for (const [i,q] of ["Пунья-сахам","Karma Saham","Rājya Saham","Paradeśa Saham","Артха-сахам","Виваха-сахам"].entries()) {
    assert.deepEqual(ask(q).sahamFocus,[SAHAMS[i]]);
    assert.equal(ask(q).asksVarsha,true);
  }
  assert.deepEqual(ask("Сахамы").sahamFocus,SAHAMS);
  assert.equal(ask("Samartha Saham").asksSaham,true);
  assert.deepEqual(ask("Samartha Saham").sahamFocus,[]);
  assert.deepEqual(ask("Самартха-сахам").sahamFocus,[]);
  assert.deepEqual(ask("Меня зовут руководить командой за границей, супруг остаётся дома, придётся платить за два жилья. Стоит ли ехать сейчас?").sahamFocus,
    ["paradesa","karma","rajya","artha","vivaha"]);
  assert.deepEqual(ask("Lead a team abroad").sahamFocus,["paradesa","karma","rajya"]);
  assert.equal(ask("Moving to a new flat in my city").asksVarsha,false);
  assert.equal(ask("Sahamsomething").asksVarsha,false);
});
