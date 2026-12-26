import test from "node:test";
import assert from "node:assert/strict";
import { DateTime } from "luxon";
import { containingAngularInterval } from "./astrology/angular-events";
import { AstrologyInputError } from "./astrology/contracts";
import { calculateLunarTrack } from "./astrology/lunar-track-core";
import { normalizeLunarTrackInput, validLunarTrack, type LunarTrack } from "./astrology/lunar-track-contract";
import { panchangaInstant, panchangaSunMoon, utcToJulianDays } from "./astrology/panchanga-core";
import { timingPlan } from "./astrology/timing-comparison";

const start = "2026-12-26T00:00:00.000Z", end = "2027-07-26T00:00:00.000Z";
const iso = (ms: number) => new Date(ms).toISOString();
const track = calculateLunarTrack({ start, end });

test("geocentric UTC track agrees with the independent Panchanga interval solver across both windows and the gap", () => {
  assert.ok(validLunarTrack(track));
  assert.equal(track.nakshatra.length, 210);
  assert.equal(track.paksha.length, 15);
  assert.equal(track.nakshatra[0].index, 7);
  assert.equal(track.paksha[0].index, 1);
  for (const part of ["nakshatra", "paksha"] as const) {
    const steps = track[part];
    for (const { start, index } of steps.slice(1)) {
      // Query just inside each new interval. Shukla starts with tithi 1,
      // Krishna with tithi 16. The Panchanga solver returns zero-based indices.
      const tt = utcToJulianDays(DateTime.fromISO(start, { zone: "UTC" }).plus({ seconds: 2 }))[0];
      const solved = containingAngularInterval(tt, part === "paksha" ? 30 : 27, jd => {
        const [sun, moon] = panchangaSunMoon(jd);
        return part === "paksha" ? moon - sun : moon;
      });
      assert.equal(solved.index, part === "paksha" ? index * 15 : index);
      assert.ok(Math.abs(Date.parse(panchangaInstant(solved.start, "TT").utc) - Date.parse(start)) < 60);
    }
  }
});

test("the Sydney and Delhi relocation plans agree at every shared instant regardless of civil boundaries", () => {
  for (const [zone, nodes, count] of [["Australia/Sydney", "mean", 210], ["Asia/Kolkata", "true", 209]] as const) {
    const { start: a, end: b } = timingPlan("2026-12-26", zone, nodes);
    const local = calculateLunarTrack({ start: a, end: b });
    assert.equal(local.nakshatra.length, count);
    assert.equal(local.paksha.length, 15);
    for (const key of ["nakshatra", "paksha"] as const) {
      const shared = (r: LunarTrack) => r[key].filter(s => s.start < b && s.end > start)
        .map(s => ({ start: s.start < start ? start : s.start, end: s.end > b ? b : s.end, index: s.index }));
      assert.deepEqual(shared(local), shared(track));
    }
  }
});

test("a query cut at a change belongs to the new index, even for a one-millisecond window", () => {
  for (const key of ["nakshatra", "paksha"] as const) {
    for (const index of [0, 1]) {
      const boundary = track[key].find(s => s.index === index && s.start > start)!.start;
      const ms = Date.parse(boundary);
      const left = calculateLunarTrack({ start: iso(ms - 1), end: boundary });
      const right = calculateLunarTrack({ start: boundary, end: iso(ms + 1) });
      assert.equal(left[key][0].index, index === 1 ? 0 : key === "nakshatra" ? 26 : 1);
      assert.equal(right[key][0].index, index);
      assert.deepEqual(calculateLunarTrack({ start: iso(ms - 1), end: iso(ms + 1) })[key], [...left[key], ...right[key]]);
    }
  }
});

test("only canonical, bounded lunar queries excluding personal data are accepted", () => {
  const max = Date.parse(start) + 216 * 86_400_000;
  assert.ok(validLunarTrack(calculateLunarTrack({ start, end: iso(max) })));
  assert.ok(validLunarTrack(calculateLunarTrack({ start: "1900-01-01T00:00:00.000Z", end: "1900-01-03T00:00:00.000Z" })));
  assert.ok(validLunarTrack(calculateLunarTrack({ start: "2100-12-30T00:00:00.000Z", end: "2101-01-01T00:00:00.000Z" })));
  for (const raw of [null, [], {}, { start, end, latitude: 0 }, { start: end, end: start }, { start, end: start },
    { start, end: iso(max + 1) }, { start: "2027-02-29T00:00:00.000Z", end }, { start: "2026-12-26", end },
    { start: "1899-12-31T12:00:00.000Z", end: "1900-01-01T00:00:00.000Z" },
    { start: "2100-12-31T00:00:00.000Z", end: "2101-01-01T00:00:00.001Z" }]) {
    assert.throws(() => normalizeLunarTrackInput(raw), AstrologyInputError);
  }
});

test("reject broken coverage, stale methods, skipped, repeated and implausible steps", () => {
  for (const edit of [
    (r: LunarTrack) => { r.nakshatra[0].end = start; },
    (r: LunarTrack) => { r.paksha.pop(); },
    (r: LunarTrack) => { r.paksha[3].index = 2; },
    (r: LunarTrack) => { r.nakshatra[2].index = r.nakshatra[1].index; },
    (r: LunarTrack) => { r.paksha[2].start = r.paksha[1].start; },
    (r: LunarTrack) => { r.nakshatra.splice(2, 1); },
    (r: LunarTrack) => { r.nakshatra = [{ ...r.input, index: 0 }]; },
    (r: LunarTrack) => { r.paksha[0].end = r.paksha[1].start = iso(Date.parse(r.paksha[1].end) - 10); },
    (r: LunarTrack) => { Object.assign(r, { method: "unknown" }); },
    (r: LunarTrack) => { Object.assign(r.nakshatra[0], { extra: 1 }); },
  ]) {
    const r = structuredClone(track); edit(r);
    assert.equal(validLunarTrack(r), false);
  }
});
