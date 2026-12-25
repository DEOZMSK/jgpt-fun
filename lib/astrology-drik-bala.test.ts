import assert from "node:assert/strict";
import test from "node:test";
import type { VargaChart } from "./astrology/contracts";
import { CLASSICAL, type Lord } from "./astrology/d1-links";
import { drikArcStrength, drikBala, drikNature } from "./astrology/drik-bala";
import { VARGA_METHODS } from "./astrology/varga-methods";

function d1(longitudes: number[]): VargaChart {
  const names = [...CLASSICAL, "Rahu", "Ketu"] as const;
  return { method: VARGA_METHODS.D1, ascendant: 33,
    planets: names.map((name, i) => {
      const longitude = longitudes[i];
      return { name, longitude, sign: Math.floor(longitude / 30) };
    }) };
}

test("directed drishti uses degree bands, bounded special curves and no extra sign bonus", () => {
  const samples = [0, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270, 285, 300, 330];
  const row = (source: Lord) => samples.map(arc => drikArcStrength(source, arc));
  assert.deepEqual(row("Sun"),    [0, 0, 7.5, 15, 30, 45, 37.5, 30, 15, 0, 30, 60, 52.5, 45, 37.5, 30, 22.5, 15, 7.5, 0, 0]);
  assert.deepEqual(row("Mars"),   [0, 0, 7.5, 15, 37.5, 60, 45, 30, 15, 0, 30, 60, 60, 60, 45, 30, 22.5, 15, 7.5, 0, 0]);
  assert.deepEqual(row("Jupiter"),[0, 0, 7.5, 15, 30, 45, 52.5, 60, 45, 0, 30, 60, 52.5, 45, 52.5, 60, 45, 15, 7.5, 0, 0]);
  assert.deepEqual(row("Saturn"), [0, 0, 30, 60, 52.5, 45, 37.5, 30, 15, 0, 30, 60, 52.5, 45, 37.5, 30, 45, 60, 30, 0, 0]);
  assert.ok(Math.abs(drikArcStrength("Jupiter", 247.89) - 52.11) < 1e-10);
  for (const boundary of [150, 270]) assert.ok(drikArcStrength("Jupiter", boundary - 1e-8) > 30);
  for (const planet of CLASSICAL) {
    for (let angle = -360; angle < 360; angle += 0.25) {
      const value = drikArcStrength(planet, angle);
      assert.ok(value >= 0 && value <= 60);
      assert.equal(value, drikArcStrength(planet, angle + 360));
    }
  }
  assert.throws(() => drikArcStrength("Rahu" as Lord, 180), RangeError);
  assert.throws(() => drikArcStrength("Sun", NaN), RangeError);
});

test("planetary aspect strength sums one signed quarter per incoming graha in any chart order", () => {
  const chart = d1([0, 90, 180, 120, 60, 330, 270, 125, 305]);
  const before = structuredClone(chart);
  const report = drikBala(chart)!;
  assert.deepEqual(chart, before);
  assert.deepEqual(drikBala({ ...chart, planets: [...chart.planets].reverse() }), report);
  assert.equal(report.rows.length, 7);
  for (const r of report.rows) {
    assert.equal(r.contributions.length, 6);
    assert.ok(r.contributions.every(c => c.source !== r.name));
  }
  const mars = report.rows.find(r => r.name === "Mars")!;
  assert.deepEqual(mars.contributions.map(c => c.signed), [-15, 11.25, 3.75, 15, 11.25, -15]);
  assert.equal(mars.total, 11.25);
  const negative = drikBala(d1([0, 0, 0, 0, 180, 180, 0, 155, 335]))!;
  assert.equal(negative.rows.find(r => r.name === "Jupiter")!.total, -45);
});

test("Moon polarity follows the D1 phase, Mercury follows seven-body sign association", () => {
  const nature = (moon: number, mercury: number) => drikNature(d1([301, moon, 70, mercury, 150, 1, 272, 120, 300]))!;
  assert.equal(nature(301, 140).Moon, 1);
  assert.equal(nature(120.999999, 140).Mercury, 1);
  assert.equal(nature(121, 140).Moon, -1);
  assert.equal(nature(121, 140).Mercury, -1);
  assert.equal(nature(121, 299).Mercury, -1);
  assert.equal(nature(121, 300).Mercury, -1);
  assert.equal(nature(121, 59).Mercury, 1);
  assert.equal(nature(121, 60).Mercury, -1);
});

test("unavailable or symbolic positions are not a zero aspect score", () => {
  const chart = d1([0, 90, 180, 120, 60, 330, 270, 125, 305]);
  assert.equal(drikBala({ ...chart, method: VARGA_METHODS.D9 }), null);
  assert.equal(drikBala({ ...chart, planets: chart.planets.slice(1) }), null);
  assert.equal(drikBala(d1([0, 90, NaN, 120, 60, 330, 270, 125, 305])), null);
});
