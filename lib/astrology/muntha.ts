import type { AstrologyCalculation } from "./contracts";
import { signLord } from "./d1-links";
import { transitHouse } from "./transit-contract";
import { SIDEREAL_YEAR_DAYS, annualHouses, validVarshaphala, varshaInput, type VarshaInput } from "./varshaphala";

export const MUNTHA_METHOD = "muntha-natal-lagna-solar-returns-v1";

// Number the already solved crossing, never the observation date. A one-day
// sanity window rejects displaced years without estimating any boundary.
function returnNumber(birth: string, crossing: string) {
  const days = (Date.parse(crossing) - Date.parse(birth)) / 86_400_000;
  if (days === 0) return 0;
  const count = Math.round(days / SIDEREAL_YEAR_DAYS);
  return count > 0 && Math.abs(days - count * SIDEREAL_YEAR_DAYS) < 1 ? count : null;
}

// Keep sign and in-sign degree separate so a value just below 30° cannot
// round into a different sign when adding whole revolutions.
export function munthaPosition(ascendant: number, completed: number) {
  if (!(ascendant >= 0 && ascendant < 360) || !Number.isSafeInteger(completed) || completed < 0) {
    throw new RangeError("Invalid Muntha basis");
  }
  const natalSign = Math.floor(ascendant / 30);
  const sign = (natalSign + completed % 12) % 12;
  return { natalSign, completed, sign, degree: ascendant % 30, ruler: signLord(sign) };
}

/** Enrich a verified response in memory only. The API never needs the natal ascendant or birth date. */
export function readMunthaYears(result: AstrologyCalculation, input: VarshaInput, response: unknown) {
  let expected;
  try { expected = varshaInput(result,input,input); }
  catch { return null; }
  if (!validVarshaphala(response,expected,result.engineVersion)) return null;

  const rows = [];
  for (const year of response.years) {
    const completed = returnNumber(result.birth.utc,year.start);
    if (completed === null || returnNumber(result.birth.utc,year.end) !== completed + 1) return null;
    const point = munthaPosition(result.charts.D1.ascendant,completed);
    const houses = annualHouses(year);
    const house = transitHouse(point.sign,Math.floor(year.ascendant / 30));
    const planet = year.planets.find(p => p.name === point.ruler)!;
    const muntha = {
      ...point, method: MUNTHA_METHOD, house, occupants: houses[house - 1].occupants,
      lord: { planet, house: houses[house - 1].lordHouse, rules: houses.filter(h => h.lord === point.ruler).map(h => h.number) },
    };
    rows.push({ year, houses, muntha });
  }
  const moon = result.charts.D1.planets.find(p => p.name === "Moon");
  if (!moon || moon.longitude !== result.planets.find(p => p.name === "Moon")?.longitude) return null;
  return { annual: response, rows, natalMoon: moon.longitude };
}

export type MunthaYears = NonNullable<ReturnType<typeof readMunthaYears>>;
export type MunthaRow = MunthaYears["rows"][number];
