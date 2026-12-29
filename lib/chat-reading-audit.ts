import type { DashaPeriod } from "./astrology/contracts";
import { DASHA_RULES } from "./astrology/dasha";
import { interpretationEvidence } from "./chat-interpretation";
import { verifyClaims } from "./reading-claims";
import { archivedReading, instant, validChart, validPeriod, validReadingSource } from "./chat-reading-source";
import { isRecord, type StoredReadingTurn } from "./chat-thread";

const text = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 160;

function isStoredVimshottariPeriod(value: unknown): value is DashaPeriod {
  return validPeriod(value, "vimshottari", 0);
}

/** Read the archived input for the answer. Never regenerate facts for this view. */
export function readingAudit(turn: StoredReadingTurn, chart: { facts: unknown; digest: string }) {
  const { facts } = chart;
  const source = turn.source ?? null;
  if (source && "format" in source) {
    if (!validReadingSource(source) || source.digest !== chart.digest || source.asOf > turn.at) return null;
    if (source.selection && !turn.trace) return null;
    const audit = archivedReading(facts, source);
    if (!audit) return null;
    const claims = turn.trace === undefined ? null :
      verifyClaims(turn, audit, chart.digest, interpretationEvidence(audit).labels);
    if (turn.trace !== undefined && !claims) return null;
    return { format: 2 as const, ...audit, claims };
  }
  if (turn.trace !== undefined) return null;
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
    format: 1 as const, version: facts.version, engineVersion: facts.engineVersion,
    natal: facts.natal, navamsha: facts.navamsha,
    mahadashas: facts.vimshottari.periods, vimshottariMethod: facts.vimshottari.method, source,
  };
}
