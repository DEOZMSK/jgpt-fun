import { chartAspects, emptyAspectSelection, rashiAspectSigns } from "./aspects";
import { ashtakavarga } from "./ashtakavarga";
import { VARGAS, type AstrologyCalculation, type Varga, type VargaChart } from "./contracts";
import { CLASSICAL, d1Links, type Lord } from "./d1-links";
import { drikArcStrength, drikBala } from "./drik-bala";
import { divisionalLongitude, normalizeDegrees } from "./jyotish";
import { chartConditions } from "./planet-condition";
import { sthanaBala } from "./sthana-bala";
import { angleDistance, cheshtaBala, digBala, kalaBala, strengthClock } from "./strength-time";
import { VARGA_METHODS } from "./varga-methods";
import { vargaStrength, type VargaGroup } from "./varga-strength";

export const STRENGTH_METHOD = "workshop-six-strengths-v1";
export const BHAVA_METHOD = "bhava-whole-sign-lagna-degree-v1";
export const BALADI_METHOD = "baladi-six-degree-v1";
const stages = ["Bala", "Kumara", "Yuva", "Vriddha", "Mrita"] as const;

export function baladi(longitude: number) {
  if (!Number.isFinite(longitude) || longitude < 0 || longitude >= 360) throw new RangeError("Invalid natal longitude");
  const index = Math.floor((longitude % 30) / 6);
  return stages[Math.floor(longitude / 30) % 2 ? 4 - index : index];
}

export function phala(uccha: number, cheshta: number | null) {
  if (cheshta === null || ![uccha, cheshta].every(n => Number.isFinite(n) && n >= 0 && n <= 60)) return null;
  return { ishta: Math.sqrt(uccha * cheshta), kashta: Math.sqrt((60 - uccha) * (60 - cheshta)) };
}

// Raman's four groups. Sagittarius and Capricorn change class at 15°.
export function bhavaDig(house: number, longitude: number) {
  if (!Number.isInteger(house) || house < 1 || house > 12 || !Number.isFinite(longitude) || longitude < 0 || longitude >= 360) {
    throw new RangeError("Invalid house reference");
  }
  const sign = Math.floor(longitude / 30);
  const weak = sign === 7 ? 1 : [0, 1, 4].includes(sign) || (longitude >= 255 && longitude < 285) ? 4 :
    sign === 3 || sign === 11 || sign === 9 ? 10 : 7;
  const diff = Math.abs(house - weak);
  return Math.min(diff, 12 - diff) * 10;
}

// A valid-looking chart from a different birth must not contribute to this collection.
function matchingCharts(charts: AstrologyCalculation["charts"]) {
  const natal = charts.D1;
  const checked: Partial<Record<Varga, VargaChart>> = { D1: natal };
  for (const v of VARGAS) {
    const chart = charts[v];
    if (v === "D1" || !chart || chart.method !== VARGA_METHODS[v] || !Array.isArray(chart.planets)) continue;
    if (Math.abs(chart.ascendant - divisionalLongitude(natal.ascendant, v)) < 1e-8 &&
        natal.planets.every(p => {
          const saved = chart.planets.find(other => other?.name === p.name);
          return saved && Math.abs(saved.longitude - divisionalLongitude(p.longitude, v)) < 1e-8;
        })) checked[v] = chart;
  }
  return checked;
}

/** Read-only, owner-side derivation. No storage, network, scoring of advice or silent v6 migration. */
export function workshopStrength(result: AstrologyCalculation, group: VargaGroup = "shodasha") {
  const chart = result.charts.D1;
  const d1 = chart && d1Links(chart);
  if (!d1 || result.ascendant !== chart.ascendant || !Array.isArray(result.planets) ||
      result.planets.length !== chart.planets.length || !chart.planets.every(p => result.planets.some(q =>
        q?.name === p.name && q.sign === p.sign && q.longitude === p.longitude))) return null;
  const checked = matchingCharts(result.charts);
  const sthana = sthanaBala(checked), drik = drikBala(chart);
  if (!sthana || !drik) return null;
  const vargas = vargaStrength(checked, group);
  const clock = strengthClock(result);
  const av = ashtakavarga(chart, "D1");
  const graha = chartAspects(chart, emptyAspectSelection());
  const conditions = chartConditions(chart, result.planets);
  const at = (name: Lord) => chart.planets.find(p => p.name === name)!.longitude;
  const phase = angleDistance(at("Moon"), at("Sun")) / 3;
  const warriors = CLASSICAL.filter(n => n !== "Sun" && n !== "Moon");
  const planets = CLASSICAL.map(name => {
    const longitude = at(name);
    const warWith = warriors.filter(other => name !== "Sun" && name !== "Moon" &&
      other !== name && angleDistance(longitude, at(other)) <= 1);
    const position = sthana.rows.find(r => r.name === name)!;
    const aspects = drik.rows.find(r => r.name === name)!;
    const direction = clock && digBala(name, longitude, chart.ascendant, clock.mc);
    const kala = clock && kalaBala(name, longitude, phase, clock, warWith.length > 0);
    const motion = clock && kala ? cheshtaBala(name, longitude, clock.jdTT, kala) : null;
    const total = position.total === null || !direction || !kala || kala.total === null || motion === null
      ? null : position.total + direction.value + kala.total + motion + position.naisargika + aspects.total;
    const sign = Math.floor(longitude / 30);
    return { name, longitude, sign, ref: `charts/D1/planets/${name}`, condition: conditions.find(p => p.name === name)!,
      bav: av.bav.find(row => row.planet === name)!.points,
      incoming: graha.rows.filter(a => a.targetSign === sign).map(a => a.source),
      baladi: baladi(longitude), position, aspects, direction, kala, motion, warWith, total,
      phala: phala(position.uccha, motion), vargas: vargas.rows.find(row => row.name === name) ?? null };
  });
  const houses = d1.houses.map(h => {
    // Preserve the whole-sign lord and project the exact ascendant degree into its sign.
    const longitude = h.sign * 30 + (chart.ascendant % 30);
    const lord = planets.find(p => p.name === h.lord.name)!;
    const directional = bhavaDig(h.number, longitude);
    const contributions = CLASSICAL.map(source => {
      const arc = normalizeDegrees(longitude - at(source));
      const weight = source === "Mercury" || source === "Jupiter" ? 1 : drik.nature[source] / 4;
      return { source, arc, signed: drikArcStrength(source, arc) * weight };
    });
    const aspectual = contributions.reduce((n, c) => n + c.signed, 0);
    const total = lord.total === null ? null : lord.total + directional + aspectual;
    const bav = av.bav.map(row => ({ name: row.planet, points: row.points[h.sign], ref: row.ref }));
    const grahaSources = graha.rows.filter(a => a.targetHouse === h.number);
    const rashiSigns = d1.houses.filter(source => rashiAspectSigns(source.sign).includes(h.sign)).map(source => source.sign);
    return { number: h.number, sign: h.sign, longitude, lord: lord.name, lordStrength: lord.total,
      directional, aspectual, contributions, total, grahaSources, rashiSigns,
      // SAV is the sum of the seven BAV entries in this same sign. Neither enters Bhava Bala.
      ashtakavarga: { sav: av.sav.points[h.sign], ref: av.sav.ref, bav } };
  });
  return { method: STRENGTH_METHOD, bhavaMethod: BHAVA_METHOD, clock, planets, houses,
    group, size: vargas.size, missing: vargas.missing, missingSthana: sthana.missing };
}
export type StrengthReport = NonNullable<ReturnType<typeof workshopStrength>>;
