import type { Varga, VargaChart } from "./contracts";
import { CLASSICAL, type Lord } from "./d1-links";
import { planetaryMoolatrikona } from "./planet-condition";
import { vargaStrength } from "./varga-strength";

// All quantities are virupas. These are two separate components of Shadbala.
export const STHANA_METHOD = "sthana-bphs-d1-maitri-v1";
export const NAISARGIKA_METHOD = "naisargika-bphs-sevenths-v1";

// BPHS 3.49–50, 27.1–6 and 27.14. Conventions and references in docs/sthana-bala.md.
const debility: Record<Lord, number> = {
  Sun: 190, Moon: 213, Mars: 118, Mercury: 345, Jupiter: 275, Venus: 177, Saturn: 20,
};
const ranks: Record<Lord, number> = {
  Sun: 7, Moon: 6, Mars: 2, Mercury: 3, Jupiter: 4, Venus: 5, Saturn: 1,
};
const decans: Record<Lord, number> = {
  Sun: 0, Moon: 1, Mars: 0, Mercury: 2, Jupiter: 0, Venus: 1, Saturn: 2,
};
const saptaPoints = {
  moolatrikona: 45, own: 30, "great-friend": 20, friend: 15, neutral: 10, enemy: 4, "great-enemy": 2,
} as const;

export function ucchaBala(name: Lord, longitude: number) {
  if (!CLASSICAL.includes(name) || !Number.isFinite(longitude) || longitude < 0 || longitude >= 360) {
    throw new RangeError("Invalid natal planet or longitude");
  }
  const arc = Math.abs(longitude - debility[name]);
  return Math.min(arc, 360 - arc) / 3;
}

export function naisargikaBala(name: Lord) {
  if (!CLASSICAL.includes(name)) throw new RangeError("Invalid natural strength planet");
  return 60 * ranks[name] / 7;
}

export function sthanaBala(charts: Partial<Record<Varga, VargaChart>>) {
  const natal = charts.D1;
  // Share only validated positions and directed relationships with Vimsopaka.
  // Its weighted scores do not enter this calculation.
  const sapta = vargaStrength(charts, "sapta");
  const missing: Varga[] = sapta.missing;
  if (!natal || missing.includes("D1")) return null;
  const rising = Math.floor(natal.ascendant / 30);
  const navamsha = missing.includes("D9") ? undefined : charts.D9;
  const rows = CLASSICAL.map(name => {
    const p = natal.planets.find(p => p.name === name)!;
    const house = (p.sign - rising + 12) % 12 + 1;
    const uccha = ucchaBala(name, p.longitude);
    const mt = planetaryMoolatrikona(name, natal.planets).status === "in-range";
    const source = sapta.rows.find(r => r.name === name);
    const vargas = (source?.details ?? []).map(d => {
      const relation = d.varga === "D1" && mt ? "moolatrikona" : d.relation;
      return { varga: d.varga, sign: d.sign, lord: d.lord, relation, points: saptaPoints[relation] };
    });
    const saptavargaja = missing.length || vargas.length !== 7 ? null : vargas.reduce((sum, v) => sum + v.points, 0);
    const navSign = navamsha?.planets.find(p => p.name === name)?.sign;
    // Aries is sign index zero and zodiac sign number one.
    const parity = name === "Moon" || name === "Venus" ? 1 : 0;
    const oddEven = (sign: number) => sign % 2 === parity ? 15 : 0;
    const ojayugma = navSign === undefined ? null : oddEven(p.sign) + oddEven(navSign);
    const kendra = [60, 30, 15][(house - 1) % 3];
    const drekkana = Math.floor((p.longitude - p.sign * 30) / 10) === decans[name] ? 15 : 0;
    const total = saptavargaja === null || ojayugma === null ? null : uccha + saptavargaja + ojayugma + kendra + drekkana;
    return { name, uccha, saptavargaja, ojayugma, kendra, drekkana, total, naisargika: naisargikaBala(name), vargas };
  });
  return { method: STHANA_METHOD, naturalMethod: NAISARGIKA_METHOD, missing, rows };
}
