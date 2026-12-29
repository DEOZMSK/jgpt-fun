import { CLASSICAL, signLord, type Lord } from "./d1-links";
import type { MunthaRow } from "./muntha";
import { verifiedContact } from "./tajika-contact";
import { transitHouse } from "./transit-contract";
import { returnPhase } from "./varshaphala";

export const SAHAM_METHOD = "annual-sahams-rao74-lahiri-v1";
export const SAHAMS = ["punya","karma","rajya","paradesa","artha","vivaha"] as const;
export type SahamId = typeof SAHAMS[number];

// All six use the annual ascendant as C. For house points retain its
// in-sign degree, as in Rao example 121. Never use a house's first degree.
type Source = Lord | "H2" | "H9";
type Term = { source:Source; longitude:number };
type Phase = "day" | "night" | null;
const valid=(x:number)=>Number.isFinite(x) && x>=0 && x<360;
function wrap(x:number) {
  const r=x%360;
  return r<0 ? (r+360)%360 : r;
}

/** Directed zodiacal arc B to A, inclusive at both ends. Equal endpoints
 * define a zero-length arc. Apply the sign adjustment after night reversal. */
export function sahamArc(a:number,b:number,c:number) {
  if (![a,b,c].every(valid)) throw new RangeError("Invalid saham longitude");
  const arc=wrap(a-b), toAsc=wrap(c-b);
  const correction=toAsc>arc ? 30 : 0;
  const longitude=wrap(arc+c+correction);
  const sign=Math.floor(longitude/30);
  return {arc,toAsc,correction,longitude,sign,degree:longitude%30,
    house:transitHouse(sign,Math.floor(c/30)),lord:signLord(sign)};
}

export function sahamPositions(ascendant:number, positions:Record<Lord,number>, phase:Phase) {
  if (!valid(ascendant) || CLASSICAL.some(name=>!valid(positions[name]))) return null;
  const planet=(source:Lord):Term=>({source,longitude:positions[source]});
  const house=(n:2|9):[Term,Term]=>{
    const longitude=wrap(ascendant+(n-1)*30);
    return [{source:n===2?"H2":"H9",longitude},planet(signLord(Math.floor(longitude/30)))];
  };
  const formula:Record<SahamId,[Term,Term]>={
    punya:[planet("Moon"),planet("Sun")],
    karma:[planet("Mars"),planet("Mercury")],
    rajya:[planet("Saturn"),planet("Sun")],
    paradesa:house(9),
    artha:house(2),
    vivaha:[planet("Venus"),planet("Saturn")],
  };
  function solve(id:SahamId) {
    const fixed=id==="artha" || id==="paradesa";
    if (!phase && !fixed) return null;
    const [first,second]=formula[id];
    const reversed=!fixed && phase==="night";
    const a=reversed ? second : first, b=reversed ? first : second;
    // Charak keeps Vivaha fixed at night. Expose this as a sensitivity
    // check only. The alternative never enters grouping or clock summaries.
    const alternative=id==="vivaha" && reversed
      ? sahamArc(first.longitude,second.longitude,ascendant) : null;
    return {id,a,b,fixed,reversed,alternative,...sahamArc(a.longitude,b.longitude,ascendant)};
  }
  return SAHAMS.map(solve).filter(p=>p!==null);
}

export function annualSahams({year,houses}:MunthaRow) {
  const positions={} as Record<Lord,number>;
  for (const name of CLASSICAL) {
    const matches=year.planets.filter(p=>p.name===name);
    if (matches.length!==1) return null;
    positions[name]=matches[0].longitude;
  }
  const phase=returnPhase(year.start,year.light);
  const points=sahamPositions(year.ascendant,positions,phase);
  if (!points) return null;
  const rising=houses[0].lord;
  const groups=[...new Set(points.map(p=>p.lord))].map(lord=>{
    const key=CLASSICAL.filter(n=>n===lord || n===rising).join("-");
    const contact=year.contacts.events.find(e=>e.key===key && verifiedContact(e));
    return {
      lord,house:transitHouse(Math.floor(positions[lord]/30),Math.floor(year.ascendant/30)),
      ids:points.filter(p=>p.lord===lord).map(p=>p.id),contact,
    };
  });
  return {method:SAHAM_METHOD,phase,rising,points,groups};
}
