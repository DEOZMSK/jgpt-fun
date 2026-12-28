import { CLASSICAL, signLord, type Lord } from "./d1-links";
import { divisionalLongitude } from "./jyotish";
import { angleDistance } from "./strength-time";
import { tajikaBySign } from "./tajika";
import type { SolarYear } from "./varshaphala";

export const PANCHAVARGIYA_METHOD = "tajika-charak-hadda72-v1";

// Upper bounds are exclusive. Rao table 72 supplies an unambiguous sequence
// for Aquarius as well. These are Tajika terms, not the natal D30.
const hadda: readonly [number[], Lord[]][] = [
  [[6,12,20,25,30],["Jupiter","Venus","Mercury","Mars","Saturn"]],
  [[8,14,22,27,30],["Venus","Mercury","Jupiter","Saturn","Mars"]],
  [[6,12,17,24,30],["Mercury","Venus","Jupiter","Mars","Saturn"]],
  [[7,13,19,26,30],["Mars","Venus","Mercury","Jupiter","Saturn"]],
  [[6,11,18,24,30],["Jupiter","Venus","Saturn","Mercury","Mars"]],
  [[7,17,21,28,30],["Mercury","Venus","Jupiter","Mars","Saturn"]],
  [[6,14,21,28,30],["Saturn","Mercury","Jupiter","Venus","Mars"]],
  [[7,11,19,24,30],["Mars","Venus","Mercury","Jupiter","Saturn"]],
  [[12,17,21,26,30],["Jupiter","Venus","Mercury","Mars","Saturn"]],
  [[7,14,22,26,30],["Mercury","Jupiter","Venus","Saturn","Mars"]],
  [[7,13,20,25,30],["Mercury","Venus","Jupiter","Mars","Saturn"]],
  [[12,16,19,28,30],["Venus","Jupiter","Mercury","Mars","Saturn"]],
];
const exaltation: Record<Lord, number> = {
  Sun:10, Moon:33, Mars:298, Mercury:165, Jupiter:95, Venus:357, Saturn:200,
};

export function annualDivisions(longitude:number) {
  if (!(longitude>=0 && longitude<360)) throw new RangeError("Invalid annual longitude");
  const sign=Math.floor(longitude/30), degree=longitude%30;
  const [ends,lords]=hadda[sign];
  const term=ends.findIndex(limit=>degree<limit);
  // Charak VI-6. The three columns start with Mars, Sun, Venus respectively
  // and advance one weekday lord per sign. Keep the natal D3 unchanged.
  const decan=Math.floor(degree/10);
  const drekkana=CLASSICAL[(sign+[2,0,5][decan])%7];
  const navamsha=Math.floor(divisionalLongitude(longitude,"D9")/30);
  return {
    sign, kshetra:signLord(sign), hadda:lords[term], from:term ? ends[term-1] : 0, to:ends[term],
    decan:decan+1, drekkana, navamsha, navamshaLord:signLord(navamsha),
  };
}

export function annualRelation(from:number, to:number) {
  const {kind}=tajikaBySign(from,to);
  if (kind==="sextile" || kind==="trine") return "friendly";
  if (kind==="semi-sextile" || !kind) return "neutral";
  return "tense";
}

const weights={own:1, friendly:.75, neutral:.5, tense:.25};

/** Charak VI-3 to VI-10. All relations use the annual D1 positions of
 * both planets, including when evaluating a term or division lord. */
export function panchavargiya(year: SolarYear) {
  const positions=new Map<Lord,number>();
  for (const name of CLASSICAL) {
    const bodies=year.planets.filter(p=>p.name===name);
    if (bodies.length!==1 || !(bodies[0].longitude>=0 && bodies[0].longitude<360)) return null;
    positions.set(name,bodies[0].longitude);
  }
  return CLASSICAL.map(name=>{
    const longitude=positions.get(name)!;
    const divisions=annualDivisions(longitude);
    const part=(lord:Lord,max:number)=>{
      const relation: keyof typeof weights = lord===name ? "own" : annualRelation(divisions.sign,Math.floor(positions.get(lord)!/30));
      return {lord,relation,value:max*weights[relation]};
    };
    const fall=(exaltation[name]+180)%360;
    const kshetra=part(divisions.kshetra,30), uchcha=angleDistance(longitude,fall)/9;
    const term=part(divisions.hadda,15), drekkana=part(divisions.drekkana,10), navamsha=part(divisions.navamshaLord,5);
    const total=(kshetra.value+uchcha+term.value+drekkana.value+navamsha.value)/4;
    return {name,longitude,divisions,kshetra,fall,uchcha,term,drekkana,navamsha,total};
  });
}
export type AnnualStrength = NonNullable<ReturnType<typeof panchavargiya>>[number];
