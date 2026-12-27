import type { PlanetName, VargaChart } from "./contracts";
import { signDignity } from "./planet-condition";
import { VARGA_METHODS } from "./varga-methods";

export const D1_LINKS_METHOD = "d1-seven-lords-maitri-v1";
export const CLASSICAL = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"] as const;
export type Lord = typeof CLASSICAL[number];

// Rows are directed: the Moon treats Mercury differently from Mercury's view of the Moon.
// P.V.R. Narasimha Rao, Vedic Astrology, 3.4, tables 7 and 8.
const natural: Record<Lord, { friends: Lord[]; enemies: Lord[] }> = {
  Sun: { friends: ["Moon", "Mars", "Jupiter"], enemies: ["Venus", "Saturn"] },
  Moon: { friends: ["Sun", "Mercury"], enemies: [] },
  Mars: { friends: ["Sun", "Moon", "Jupiter"], enemies: ["Mercury"] },
  Mercury: { friends: ["Sun", "Venus"], enemies: ["Moon"] },
  Jupiter: { friends: ["Sun", "Moon", "Mars"], enemies: ["Mercury", "Venus"] },
  Venus: { friends: ["Mercury", "Saturn"], enemies: ["Sun", "Moon"] },
  Saturn: { friends: ["Mercury", "Venus"], enemies: ["Sun", "Moon", "Mars"] },
};
const compound = ["great-enemy", "enemy", "neutral", "friend", "great-friend"] as const;
const distance = (from: number, to: number) => (to - from + 12) % 12 + 1;

export function signLord(sign: number) {
  const lord = CLASSICAL.find(name => signDignity(name, sign).own);
  if (!lord) throw new RangeError("Missing classical ruler");
  return lord;
}

function maitri(from: Lord, to: Lord, offset: number) {
  const { friends, enemies } = natural[from];
  const base = friends.includes(to) ? 1 : enemies.includes(to) ? -1 : 0;
  const temporary = [2, 3, 4, 10, 11, 12].includes(offset) ? 1 : -1;
  return { from, to, offset, natural: base, temporary, compound: compound[2 + base + temporary] };
}

/** Derived from unrounded, natal D1 only. Unavailable charts never become negative evidence. */
export function d1Links(chart: VargaChart) {
  const valid = (n: number) => Number.isFinite(n) && n >= 0 && n < 360;
  const names: readonly PlanetName[] = [...CLASSICAL, "Rahu", "Ketu"];
  if (chart.method !== VARGA_METHODS.D1 || !valid(chart.ascendant) || !Array.isArray(chart.planets) ||
      chart.planets.length !== names.length ||
      chart.planets.some(p => !p || !names.includes(p.name) || !valid(p.longitude) || p.sign !== Math.floor(p.longitude / 30)) ||
      new Set(chart.planets.map(p => p.name)).size !== names.length) return null;
  const rising = Math.floor(chart.ascendant / 30);
  const positions = CLASSICAL.map(name => {
    const { sign } = chart.planets.find(p => p.name === name)!;
    return { name, sign, house: distance(rising, sign), dispositor: signLord(sign), ref: `charts/D1/planets/${name}` };
  });
  const houses = Array.from({ length: 12 }, (_, i) => {
    const sign = (rising + i) % 12;
    return { number: i + 1, sign, lord: positions.find(p => p.name === signLord(sign))! };
  });
  const exchanges = positions.flatMap((a, i) => positions.slice(i + 1)
    .filter(b => a.dispositor === b.name && b.dispositor === a.name)
    .map(b => ({ a, b })));
  const links = positions.flatMap(a => positions.filter(b => b !== a)
    .map(b => maitri(a.name, b.name, distance(a.sign, b.sign))));
  return { method: D1_LINKS_METHOD, basis: "charts/D1", rising, paka: houses[0].lord, houses, exchanges, links };
}
