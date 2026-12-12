import { SIGNS, type ChartFact, type DashaPeriod } from "./astrology/contracts";
import { DASHA_RULES } from "./astrology/dasha";
import { isRecord, type StoredReadingTurn } from "./chat-thread";

const names = ["Lagna", ...DASHA_RULES.vimshottari.lords];
const text = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 160;
const instant = (value: unknown): value is string => typeof value === "string" &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function validChart(value: unknown, kind: ChartFact["coordinateKind"]): value is ChartFact[] {
  return Array.isArray(value) && value.length === names.length && names.every(name => value.some(fact =>
    isRecord(fact) && fact.name === name && fact.coordinateKind === kind &&
    typeof fact.sign === "number" && Number.isInteger(fact.sign) && Boolean(SIGNS[fact.sign]) &&
    typeof fact.house === "number" && Number.isInteger(fact.house) && fact.house >= 1 && fact.house <= 12 &&
    finite(fact.longitude) && fact.longitude >= 0 && fact.longitude < 360 &&
    (fact.speed === null || finite(fact.speed)) && (fact.retrograde === null || typeof fact.retrograde === "boolean") &&
    (fact.nakshatra === null || text(fact.nakshatra)) && (fact.pada === null || (typeof fact.pada === "number" &&
      Number.isInteger(fact.pada) && fact.pada >= 1 && fact.pada <= 4)) &&
    text(fact.ref) && text(fact.method) && (fact.basisRef === null || text(fact.basisRef))));
}

export function isStoredVimshottariPeriod(value: unknown): value is DashaPeriod {
  return isRecord(value) && value.level === 0 && value.system === "vimshottari" &&
    DASHA_RULES.vimshottari.lords.some(lord => lord === value.lord) &&
    instant(value.start) && instant(value.end) && value.start < value.end;
}

/** Read the archived input for the answer. Never regenerate facts for this view. */
export function readingAudit(turn: StoredReadingTurn, chart: { facts: unknown; digest: string }) {
  const { facts } = chart;
  const source = turn.source ?? null;
  if (source && (source.digest !== chart.digest || !instant(source.asOf) || source.asOf > turn.at ||
      !Array.isArray(source.periods) || source.periods.length > 2 || !source.periods.every((period, index) =>
        isRecord(period) && period.id === (index === 0 ? "Mahadasha" : "Antardasha") &&
        DASHA_RULES.vimshottari.lords.some(lord => lord === period.lord) &&
        instant(period.start) && instant(period.end) && period.start <= source.asOf && source.asOf < period.end))) return null;
  if (!isRecord(facts) || typeof facts.version !== "string" || typeof facts.engineVersion !== "string" ||
      !validChart(facts.natal, "natal-sidereal") || !validChart(facts.navamsha, "divisional-symbolic") ||
      !isRecord(facts.vimshottari) || !text(facts.vimshottari.method) || !Array.isArray(facts.vimshottari.periods) ||
      !facts.vimshottari.periods.length || facts.vimshottari.periods.length > 25 ||
      !facts.vimshottari.periods.every(isStoredVimshottariPeriod)) return null;

  return {
    version: facts.version, engineVersion: facts.engineVersion,
    natal: facts.natal, navamsha: facts.navamsha,
    mahadashas: facts.vimshottari.periods, vimshottariMethod: facts.vimshottari.method, source,
  };
}
