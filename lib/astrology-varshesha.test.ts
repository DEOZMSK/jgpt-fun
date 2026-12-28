import test from "node:test";
import assert from "node:assert/strict";
import { calculateAstrology } from "./astrology/engine-core";
import { readMunthaYears } from "./astrology/muntha";
import { muddaInput, readMudda } from "./astrology/mudda";
import { calculateMudda } from "./astrology/mudda-core";
import { annualDivisions, annualRelation, panchavargiya } from "./astrology/panchavargiya";
import { patyayini } from "./astrology/patyayini";
import { questionTools } from "./astrology/question-tools";
import { timingPlan } from "./astrology/timing-comparison";
import { calculateVarshaphala } from "./astrology/varshaphala-core";
import { returnPhase, varshaInput } from "./astrology/varshaphala";
import { lordPeriods, selectVarshesha, sharedLordTimes, varshesha } from "./astrology/varshesha";

const sydney = {date:"1980-02-29",time:"03:14:15",timezone:"Australia/Sydney",latitude:-33.86,longitude:151.21,nodes:"mean"} as const;
const delhi = {date:"1996-09-18",time:"14:50:00",timezone:"Asia/Kolkata",latitude:28.61,longitude:77.21,nodes:"true"} as const;
function run(b: {
  date:string;time:string;timezone:string;latitude:number;longitude:number;nodes:"mean"|"true";
}, date="2026-12-26", site: {latitude:number;longitude:number}=b) {
  const c=calculateAstrology({...b,accuracy:"exact",place:"Synthetic"});
  const plan=timingPlan(date,b.timezone,b.nodes);
  const input=varshaInput(c,plan,site);
  const result=calculateVarshaphala(input);
  const data=readMunthaYears(c,input,result);
  assert.ok(data);
  return {c,plan,input,result,data,rows:data.rows};
}
const a=run(sydney), b=run(delhi);
const y=a.rows[0].year;
const longitudes=[123+50/60,39+40/60,217+42/60,138+19/60,249+38/60,141+45/60,197+13/60];
const scores=panchavargiya({...y,planets:y.planets.map((p,i)=>({...p,longitude:longitudes[i]??p.longitude}))})!;

test("Charak tables VI-10 and VII: seven strengths, five offices, one Sun",()=>{
  const printed=[[14,20,15],[8,52,30],[14,1,0],[13,0,30],[14,46,0],[5,40,0],[16,47,45]];
  const exact=[14.337962962963,8.877314814815,14.019444444444,13.008796296296,14.767129629630,5.666666666667,16.797685185185];
  assert.equal(scores.length,7);
  scores.forEach((s,i)=>{
    const [u,m,sec]=printed[i];
    assert.ok(Math.abs(s.total-(u+m/60+sec/3600))<.003);
    assert.ok(Math.abs(s.total-exact[i])<1e-10);
  });
  assert.equal(scores[0].term.value,11.25);
  const choice=selectVarshesha(scores,7,4,"Jupiter","day");
  assert.deepEqual(choice.offices,["Sun","Sun","Jupiter","Mars","Mars"]);
  assert.equal(choice.candidates.length,3);
  assert.equal(choice.candidates[0].house,2);
  assert.equal(choice.lord?.name,"Sun");
  assert.equal(choice.lord?.house,10);
});

test("Tajika term, decan, navamsha and exaltation boundaries use raw degrees",()=>{
  assert.deepEqual([0,5.99999,6,12,20,25,29.99999,30].map(x=>annualDivisions(x).hadda),
    ["Jupiter","Jupiter","Venus","Mercury","Mars","Saturn","Saturn","Venus"]);
  for(let i=0;i<12;i++) {
    const rows=Array.from({length:30},(_,d)=>annualDivisions(30*i+d));
    assert.equal(new Set(rows.map(r=>r.hadda)).size,5);
    assert.ok(rows.every((r,d)=>r.from<=d && d<r.to));
    assert.deepEqual(rows.map(r=>r.navamsha),rows.map((_,d)=>((i*9)+Math.floor(d*3/10))%12));
  }
  assert.deepEqual([0,10,20,30].map(d=>annualDivisions(d).drekkana),["Mars","Sun","Venus","Mercury"]);
  assert.deepEqual(Array.from({length:12},(_,i)=>annualRelation(11,(11+i)%12)),[
    "tense","neutral","friendly","tense","friendly","neutral","tense","neutral","friendly","tense","friendly","neutral"]);
  for(const [offset,points] of [[0,20],[180,0],[270,10]]) {
    const s=panchavargiya({...y,planets:y.planets.map((p,i)=>({...p,longitude:([10,33,298,165,95,357,200,0,0][i]+offset)%360}))});
    assert.ok(s?.every(r=>r.uchcha===points && r.total>=0 && r.total<=20));
  }
  assert.throws(()=>annualDivisions(360));
  assert.equal(panchavargiya({...y,planets:[...y.planets,y.planets[0]]}),null);
});

test("Return light is local to the site, includes the preceding event and fails closed",()=>{
  const light=y.light!;
  assert.equal(returnPhase(light.sunset,light),"night");
  assert.equal(returnPhase(light.sunrise,light),null);
  assert.equal(returnPhase(b.rows[0].year.light!.sunrise,b.rows[0].year.light),"day");
  for(const invalid of [undefined,{...light,sunrise:light.sunset},{...light,sunrise:y.end},{...light,extra:1}]) {
    assert.equal(readMunthaYears(a.c,a.input,{...a.result,years:[{...y,light:invalid},a.rows[1].year]}),null);
  }
  const other=run(sydney,undefined,{latitude:0,longitude:0}).rows[0];
  assert.equal(other.year.start,y.start);
  assert.equal(varshesha(other)?.choice?.phase,"day");
  assert.deepEqual(varshesha(other)?.strengths,varshesha(a.rows[0])?.strengths);
  const polar=run(sydney,undefined,{latitude:88,longitude:60}).rows[0];
  assert.equal(polar.year.light,null);
  assert.equal(varshesha(polar)?.choice,null);
  assert.equal(varshesha(polar)?.strengths.length,7);
});

test("Annual choices use unrounded strength and separate friendly-first sensitivity",()=>{
  const rows=[...a.rows,...b.rows].map(r=>varshesha(r)!.choice!);
  assert.deepEqual(rows.map(r=>[r.phase,r.lord?.name,r.lord?.house,r.sensitivity?.name]),
    [["night","Mars",5,"Mars"],["night","Jupiter",7,"Saturn"],["day","Mercury",1,"Jupiter"]]);
  assert.deepEqual(rows[0].offices,["Moon","Saturn","Mars","Venus","Saturn"]);
  assert.equal(rows[0].candidates[0].moonRestricted,true);
  const gap=rows[0].lord!.total-rows[0].candidates.find(c=>c.name==="Venus")!.total;
  assert.ok(gap>.00153 && gap<.00154);
  assert.equal(rows[2].lord?.roles.length,3);
  assert.deepEqual(varshesha(run({...sydney,nodes:"true"}).rows[0]),varshesha(a.rows[0]));
  for(const [time,lord] of [["03:05:25","Jupiter"],["03:05:26","Mars"],["03:19:15","Mars"]]) {
    assert.equal(varshesha(run({...sydney,time}).rows[0])?.choice?.lord?.name,lord);
  }
});

test("Rao example 120 reproduces the offices and friendly-first winner, not his score scale",()=>{
  const row=run({date:"1967-03-08",time:"17:40:00",timezone:"Asia/Kolkata",latitude:26.3,longitude:73+4/60,nodes:"mean"},"2000-05-01").rows[0];
  const v=varshesha(row)!.choice!;
  assert.deepEqual(v.offices,["Jupiter","Sun","Venus","Saturn","Mars"]);
  assert.equal(v.sensitivity?.name,"Mars");
  assert.equal(v.sensitivity?.house,3);
});

test("Ties, absent aspects and weak candidates are not decided by array order",()=>{
  const same=scores.map(p=>({...p,total:10}));
  assert.equal(selectVarshesha(same,7,4,"Jupiter","day").reason,"tie");
  assert.equal(selectVarshesha(same,7,4,"Sun","day").reason,"roles");
  assert.equal(selectVarshesha(same,7,4,"Sun","day").lord?.name,"Sun");
  const weak=selectVarshesha(same.map(p=>({...p,total:4.99})),7,4,"Jupiter","day");
  assert.equal(weak.reason,"weak");
  assert.equal(weak.lord?.name,"Jupiter");
  const none=selectVarshesha(same.map(p=>({...p,divisions:annualDivisions(242)})),7,4,"Mars","day");
  assert.equal(none.reason,"none");
  assert.equal(none.lord?.name,"Mars");
  const equal=selectVarshesha(same.map(p=>({...p,divisions:annualDivisions(122)})),0,1,"Saturn","night");
  assert.equal(equal.reason,"equal");
  assert.equal(equal.lord?.name,"Saturn");
});

test("Moon requires an exception or a separate contact check",()=>{
  const make=(sign:number)=>scores.map(p=>p.name==="Moon" ? {...p,divisions:annualDivisions(sign*30),total:19}
    : {...p,divisions:annualDivisions(120)});
  assert.equal(selectVarshesha(make(3),3,1,"Mars","day").lord?.name,"Moon");
  assert.equal(selectVarshesha(make(7),1,1,"Mars","night").lord?.name,"Moon");
  const solo=selectVarshesha(make(6),3,1,"Mars","day");
  assert.equal(solo.reason,"moon");
  assert.equal(solo.lord,null);
});

test("Year ruler coverage counts a self-subperiod once and merges shared intervals",()=>{
  for(const [d,index,j,expected] of [[a,0,0,[0,606860529]],[a,1,2,[652254578,0]],[b,0,0,[252118213,0]],[b,0,2,[2566793562,1447068159]]] as const) {
    const m=readMudda(d.data,calculateMudda(muddaInput(d.data)))![index];
    const row=d.rows[index], w=d.plan.windows[j], lord=varshesha(row)!.choice!.lord!.name;
    const pat=patyayini(row.year);
    assert.equal(pat.issue,null);
    const first=lordPeriods(m,w,lord)!, second=lordPeriods(pat.periods,w,lord)!;
    assert.ok([first.ms,second.ms].every((ms,i)=>Math.abs(ms-expected[i])<100));
    const shared=sharedLordTimes(first,second);
    if (d===b && j===2) {
      assert.equal(shared.length,1);
      assert.ok(Math.abs(Date.parse(shared[0].start)-Date.parse("2027-07-04T09:17:21.292Z"))<100);
      assert.ok(Math.abs(Date.parse(shared[0].end)-Date.parse("2027-07-21T03:15:09.451Z"))<100);
    } else assert.deepEqual(shared,[]);
    assert.equal(lordPeriods([],w,lord),null);
  }
});

test("Explicit year lord questions route only to the owner annual tools",()=>{
  for(const q of ["Varshesha","Varṣeśa","Varsheshvara","Lord of the year","Panchavargiya Bala","Варшеша","управитель года","Панча-варгия-бала"]) {
    assert.ok(questionTools(a.c.charts.D1,q)?.asksVarsha,q);
  }
  for(const q of ["Transits this year","шадбала","управитель дома"]) assert.equal(questionTools(a.c.charts.D1,q)?.asksVarsha,false);
});
