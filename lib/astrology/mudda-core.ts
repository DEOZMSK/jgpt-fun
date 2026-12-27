import * as sweph from "sweph";
import { AstrologyInputError } from "./contracts";
import { normalizeDegrees } from "./jyotish";
import { MUDDA_METHOD, muddaArcs, normalizeMuddaInput, type MuddaResult } from "./mudda";
import { initializeEngine } from "./swiss-runtime";
import { isSolarCrossing, solarArcCrossing } from "./varshaphala-core";

/** At most two adjacent return years. Only the ephemeris determines crossing times. */
export function calculateMudda(raw: unknown): MuddaResult {
  const input = normalizeMuddaInput(raw);
  initializeEngine();
  const boundaries = input.returns.map(s => Date.parse(s));
  for (const ms of boundaries) {
    if (!isSolarCrossing(ms,input.sun)) {
      throw new AstrologyInputError("invalid_mudda","The supplied instant is not the solar return.");
    }
  }
  const ends = boundaries.slice(1).map((end,i) => {
    const start = boundaries[i];
    return muddaArcs(input,i).map(arc => {
      if (arc.end === 360) return end;
      const estimate = start + (end - start) * (arc.end / 360);
      const ms = solarArcCrossing(estimate,normalizeDegrees(input.sun + arc.end));
      if (ms < start || ms > end) throw new Error("Mudda boundary outside solar year");
      return ms;
    });
  });
  return { method:MUDDA_METHOD, engineVersion:sweph.version(), input, ends };
}
