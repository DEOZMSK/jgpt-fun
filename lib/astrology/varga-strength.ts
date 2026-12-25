import type { PlanetName, Varga, VargaChart } from "./contracts";
import { CLASSICAL, d1Links, D1_LINKS_METHOD, type Lord } from "./d1-links";
import { signDignity } from "./planet-condition";
import { VARGA_METHODS } from "./varga-methods";

export const VARGA_STRENGTH_METHOD = "varga-d1-maitri-own-exalted-v1";
export const VARGA_GROUPS = ["shad", "sapta", "dasha", "shodasha"] as const;
export type VargaGroup = typeof VARGA_GROUPS[number];

// BPHS ch. 7. This Saptavarga reading gives D9 2.5 and D12 4.5.
// Each column sums to 20. See docs/varga-strength.md for the conventions.
const weights: Record<VargaGroup, Partial<Record<Varga, number>>> = {
  shad: { D1: 6, D2: 2, D3: 4, D9: 5, D12: 2, D30: 1 },
  sapta: { D1: 5, D2: 2, D3: 3, D7: 1, D9: 2.5, D12: 4.5, D30: 2 },
  dasha: { D1: 3, D2: 1.5, D3: 1.5, D7: 1.5, D9: 1.5, D10: 1.5, D12: 1.5, D16: 1.5, D30: 1.5, D60: 5 },
  shodasha: { D1: 3.5, D2: 1, D3: 1, D4: 0.5, D7: 0.5, D9: 3, D10: 0.5, D12: 0.5,
    D16: 2, D20: 0.5, D24: 0.5, D27: 0.5, D30: 1, D40: 0.5, D45: 0.5, D60: 4 },
};
const points = { own: 20, "great-friend": 18, friend: 15, neutral: 10, enemy: 7, "great-enemy": 5 } as const;
const planets: readonly PlanetName[] = [...CLASSICAL, "Rahu", "Ketu"];

function usable(chart: VargaChart | undefined, varga: Varga) {
  return chart?.method === VARGA_METHODS[varga] && Number.isFinite(chart.ascendant) &&
    chart.ascendant >= 0 && chart.ascendant < 360 && Array.isArray(chart.planets) &&
    chart.planets.length === planets.length && chart.planets.every(p => p && planets.includes(p.name) &&
      Number.isFinite(p.longitude) && p.longitude >= 0 && p.longitude < 360 && p.sign === Math.floor(p.longitude / 30)) &&
    new Set(chart.planets.map(p => p.name)).size === planets.length;
}

type Detail = {
  varga: Varga; sign: number; lord: Lord; relation: keyof typeof points; weight: number; points: number;
  qualified: boolean; exalted: boolean; ref: string;
};
type StrengthRow = { name: Lord; vimsopaka: number; vaiseshikamsa: number; details: Detail[] };

/** One saved calculation, one group. No partial scores or normalization over missing divisions. */
export function vargaStrength(charts: Partial<Record<Varga, VargaChart>>, group: VargaGroup = "shodasha") {
  if (!VARGA_GROUPS.includes(group)) throw new RangeError("Unknown varga group");
  const set = weights[group];
  const divisions = Object.keys(set) as Varga[];
  const missing = divisions.filter(v => !usable(charts[v], v));
  const result = { method: VARGA_STRENGTH_METHOD, relationshipMethod: D1_LINKS_METHOD,
    group, size: divisions.length, missing, rows: [] as StrengthRow[] };
  if (missing.length) return result;
  const natal = d1Links(charts.D1!);
  if (!natal) return { ...result, missing: ["D1" as const] };
  for (const name of CLASSICAL) {
    const details: Detail[] = divisions.map(varga => {
      const sign = charts[varga]!.planets.find(p => p.name === name)!.sign;
      const lord = natal.houses.find(h => h.sign === sign)!.lord.name;
      const relation = name === lord ? "own" : natal.links.find(r => r.from === name && r.to === lord)!.compound;
      const { own, exalted } = signDignity(name, sign);
      return { varga, sign, lord, relation, weight: set[varga]!, points: points[relation],
        qualified: own || exalted, exalted, ref: `charts/${varga}/planets/${name}` };
    });
    // Sum exact half-integer products first. A qualifying sign contributes at most once.
    result.rows.push({ name, vimsopaka: details.reduce((sum, d) => sum + d.weight * d.points, 0) / 20,
      vaiseshikamsa: details.filter(d => d.qualified).length, details });
  }
  return result;
}
