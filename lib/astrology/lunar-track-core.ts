import { DateTime } from "luxon";
import * as sweph from "sweph";
import { nakshatraAt, normalizeDegrees } from "./jyotish";
import { LUNAR_TRACK_METHOD, normalizeLunarTrackInput, validLunarTrack, type LunarTrack } from "./lunar-track-contract";
import { panchangaSunMoon, utcToJulianDays } from "./panchanga-core";
import { initializeEngine } from "./swiss-runtime";

function lunarState(ms: number) {
  const [jdTT] = utcToJulianDays(DateTime.fromMillis(ms, { zone: "UTC" }));
  const [sun, moon] = panchangaSunMoon(jdTT);
  const elongation = normalizeDegrees(moon - sun);
  return { moon, elongation, nakshatra: nakshatraAt(moon).index, paksha: elongation < 180 ? 0 : 1 };
}

/** Geocentric, independent of natal data. Search for each change on the UTC
 * millisecond grid, evaluating the ephemeris in TT at every probe. This makes
 * a query split at an emitted boundary agree with the unsplit range. */
export function calculateLunarTrack(raw: unknown): LunarTrack {
  const input = normalizeLunarTrackInput(raw);
  initializeEngine();
  const start = Date.parse(input.start), last = Date.parse(input.end) - 1;
  let left = start, before = lunarState(left);
  const result: LunarTrack = {
    method: LUNAR_TRACK_METHOD, input, engineVersion: sweph.version(),
    nakshatra: [{ ...input, index: before.nakshatra }],
    paksha: [{ ...input, index: before.paksha }],
  };
  while (left < last) {
    // Both angles increase by less than one sector in a six-hour bracket.
    const right = Math.min(left + 6 * 3_600_000, last), after = lunarState(right);
    if (normalizeDegrees(after.moon - before.moon) >= 360 / 27 ||
        normalizeDegrees(after.elongation - before.elongation) >= 180) {
      throw new Error("Unresolved lunar motion");
    }
    for (const part of ["nakshatra", "paksha"] as const) {
      if (before[part] === after[part]) continue;
      let lo = left, hi = right;
      while (hi - lo > 1) {
        const mid = lo + Math.floor((hi - lo) / 2);
        if (lunarState(mid)[part] === before[part]) lo = mid;
        else hi = mid;
      }
      const boundary = new Date(hi).toISOString();
      result[part].at(-1)!.end = boundary;
      result[part].push({ start: boundary, end: input.end, index: after[part] });
    }
    left = right;
    before = after;
  }
  if (!validLunarTrack(result)) throw new Error("Incomplete lunar track");
  return result;
}
