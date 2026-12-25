import type { VargaChart } from "./contracts";
import { CLASSICAL, d1Links, type Lord } from "./d1-links";
import { normalizeDegrees } from "./jyotish";

export const DRIK_BALA_METHOD = "d1-bphs26-raman-quarter-v1";

// BPHS 26.6–12, Santhanam translation. Each 30° interval includes its
// starting point. Use the special curves instead of adding fixed bonuses.
export function drikArcStrength(source: Lord, arc: number): number {
  if (!CLASSICAL.includes(source)) throw new RangeError("Invalid aspect source");
  const x = normalizeDegrees(arc);
  if (x < 30 || x >= 300) return 0;
  const band = Math.floor(x / 30), d = x % 30;
  if (source === "Saturn") {
    if (band === 1) return 2 * d;
    if (band === 2) return 60 - d / 2;
    if (band === 8) return 30 + d;
    if (band === 9) return 60 - 2 * d;
  }
  if (source === "Mars") {
    if (band === 2) return 15 + 1.5 * d;
    if (band === 3 || band === 7) return 60 - d;
    if (band === 6) return 60;
  }
  if (source === "Jupiter") {
    if (band === 3 || band === 7) return 45 + d / 2;
    if (band === 4 || band === 8) return 60 - d;
  }
  if (x < 60) return (x - 30) / 2;
  if (x < 90) return x - 45;
  if (x < 120) return (120 - x) / 2 + 30;
  if (x < 150) return 150 - x;
  if (x < 180) return (x - 150) * 2;
  return (300 - x) / 2;
}

/** Polarity for planetary targets only. For bhavas Mercury and Jupiter are full benefics. */
export function drikNature(chart: VargaChart): Record<Lord, 1 | -1> | null {
  if (!d1Links(chart)) return null;
  const position = (name: Lord) => chart.planets.find(p => p.name === name)!;
  const waxing = normalizeDegrees(position("Moon").longitude - position("Sun").longitude) < 180;
  const negatives: Lord[] = ["Sun", "Mars", "Saturn"];
  if (!waxing) negatives.push("Moon");
  const mercury = position("Mercury").sign;
  const afflicted = negatives.some(name => position(name).sign === mercury);
  return { Sun: -1, Moon: waxing ? 1 : -1, Mars: -1, Mercury: afflicted ? -1 : 1, Jupiter: 1, Venus: 1, Saturn: -1 };
}

/** Six incoming degree aspects per planet. Negative totals are meaningful here. */
export function drikBala(chart: VargaChart) {
  const nature = drikNature(chart);
  if (!nature) return null;
  const longitude = (name: Lord) => chart.planets.find(p => p.name === name)!.longitude;
  const rows = CLASSICAL.map(name => {
    const contributions = CLASSICAL.filter(source => source !== name).map(source => {
      const arc = normalizeDegrees(longitude(name) - longitude(source));
      const strength = drikArcStrength(source, arc);
      return { source, arc, strength, signed: strength === 0 ? 0 : nature[source] * strength / 4 };
    });
    return { name, total: contributions.reduce((sum, c) => sum + c.signed, 0), contributions };
  });
  return { method: DRIK_BALA_METHOD, basisRef: "charts/D1", nature, rows };
}
