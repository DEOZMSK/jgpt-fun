import assert from "node:assert/strict";
import test from "node:test";
import { LEGACY_ASTROLOGY_VERSION, type DashaPeriod, type LegacyAstrologyCalculation } from "./astrology/contracts";
import { dashaChildren, resolveCalculationRef } from "./astrology/dasha";
import { dashaInterval, type DashaSegment } from "./astrology/dasha-interval";
import { calculateAstrology } from "./astrology/engine-core";
import { vimshottariPeriods } from "./astrology/jyotish";

const sydney = calculateAstrology({ date: "1980-02-29", time: "03:14:15", timezone: "Australia/Sydney",
  latitude: -33.86, longitude: 151.21, nodes: "mean", accuracy: "exact", place: "Synthetic" });
const delhi = calculateAstrology({ date: "1996-09-18", time: "14:50:00", timezone: "Asia/Kolkata",
  latitude: 28.61, longitude: 77.21, nodes: "true", accuracy: "exact", place: "Synthetic" });
const first = "2026-12-26T00:00:00.000Z", later = "2027-06-26T00:00:00.000Z";
const plus = (utc: string, ms: number) => new Date(Date.parse(utc) + ms).toISOString();
const day = 86_400_000;

test("Two relocation windows cover every nested boundary in each system without changing the two v6 charts", () => {
  for (const [chart, start, vimshottari, yogini] of [
    [sydney, first, [0, 0, 0, 3], [0, 1, 3, 22]], [sydney, later, [0, 0, 1, 7], [0, 0, 1, 9]],
    [delhi, first, [0, 0, 1, 4], [0, 1, 3, 25]], [delhi, later, [0, 0, 0, 2], [0, 1, 2, 13]],
  ] as const) {
    const original = structuredClone(chart);
    const end = plus(start, 30 * day);
    for (const system of ["vimshottari", "yogini"] as const) {
      const rows = dashaInterval(chart, system, start, end);
      assert.ok(rows);
      assert.deepEqual(rows[0].changed, []);
      assert.equal(rows[0].start, start);
      assert.equal(rows.at(-1)?.end, end);
      for (const [i, row] of rows.entries()) {
        if (i) assert.equal(rows[i - 1].end, row.start);
        assert.ok(row.start < row.end);
        assert.equal(row.path.length, 4);
        for (const [level, p] of row.path.entries()) {
          assert.equal(p.level, level);
          assert.equal(p.system, system);
          assert.ok(p.start <= row.start && row.end <= p.end);
          assert.deepEqual(resolveCalculationRef(chart, p.ref!), p);
        }
      }
      // Independent coverage check: enumerate overlapping periods, not cursor jumps.
      let periods: readonly DashaPeriod[] = chart.dashas[system].periods;
      const counts = system === "vimshottari" ? vimshottari : yogini;
      for (let level = 0; level < 4; level++) {
        const active = periods.filter(p => p.start < end && p.end > start);
        const changes: DashaSegment[] = rows.filter(row => row.changed.includes(level));
        assert.equal(changes.length, counts[level]);
        assert.deepEqual(changes.map(r => r.start), active.slice(1).map(p => p.start));
        if (level < 3) periods = active.flatMap(p => dashaChildren(p, system));
      }
    }
    assert.deepEqual(chart, original);
  }
});

test("An exact Yogini transition is one change of three levels, included only on its right side", () => {
  const at = "2026-12-31T01:59:44.953Z";
  const before = plus(at, -1), after = plus(at, 1);
  const rows = dashaInterval(sydney, "yogini", before, after)!;
  assert.deepEqual(rows.map(r => r.changed), [[], [1, 2, 3]]);
  assert.deepEqual(rows[1].path.map(p => p.lord), ["Saturn", "Sun", "Sun", "Sun"]);
  assert.deepEqual(dashaInterval(sydney, "yogini", before, at), [rows[0]]);
  assert.deepEqual(dashaInterval(sydney, "yogini", at, after), [{ ...rows[1], changed: [] }]);
});

test("The Vimshottari major change switches all four references at the same millisecond", () => {
  const at = "2027-12-17T16:29:56.217Z";
  const rows = dashaInterval(delhi, "vimshottari", plus(at, -1), plus(at, 1))!;
  assert.deepEqual(rows.map(r => r.path[0].lord), ["Mercury", "Ketu"]);
  assert.deepEqual(rows.map(r => r.changed), [[], [0, 1, 2, 3]]);
  assert.equal(rows[1].start, at);
});

test("Reject ill-formed UTC instants, empty, reversed, excessive, pre-birth and partially uncovered windows", () => {
  const until = plus(first, day);
  for (const start of ["", "2026-02-30T00:00:00.000Z", first.slice(0, -1), "invalid", until, plus(until, day)]) {
    assert.equal(dashaInterval(sydney, "yogini", start, until), null);
  }
  assert.ok(dashaInterval(sydney, "yogini", first, plus(first, 370 * day)));
  assert.equal(dashaInterval(sydney, "yogini", first, plus(first, 370 * day + 1)), null);
  assert.equal(dashaInterval(sydney, "yogini", plus(sydney.birth.utc, -1), plus(sydney.birth.utc, 1)), null);
  const last = sydney.dashas.vimshottari.periods.at(-1)!.end;
  assert.ok(dashaInterval(sydney, "vimshottari", plus(last, -1), last));
  assert.equal(dashaInterval(sydney, "vimshottari", plus(last, -1), plus(last, 1)), null);
});

test("Missing or inconsistent timelines cannot silently fall back to the other system", () => {
  const end = plus(first, day);
  const { yogini } = sydney.dashas;
  for (const bad of [{ ...yogini, method: "unknown" }, { ...yogini, periods: [] },
    { ...yogini, periods: yogini.periods.filter((_, i) => i !== 1) }, sydney.dashas.vimshottari]) {
    assert.equal(dashaInterval({ ...sydney, dashas: { ...sydney.dashas, yogini: bad } }, "yogini", first, end), null);
  }
  const moon = sydney.planets.find(p => p.name === "Moon")!;
  const legacy: LegacyAstrologyCalculation = { version: LEGACY_ASTROLOGY_VERSION, birth: sydney.birth,
    engineVersion: sydney.engineVersion, settings: sydney.settings, julianDay: sydney.julianDay,
    ascendant: sydney.ascendant, planets: sydney.planets, charts: sydney.charts, panchanga: sydney.panchanga,
    periods: vimshottariPeriods(moon.longitude, sydney.birth.utc), warnings: [] };
  assert.equal(dashaInterval(legacy, "yogini", first, end), null);
  assert.ok(dashaInterval(legacy, "vimshottari", first, end)?.[0].path[0].ref);
});
