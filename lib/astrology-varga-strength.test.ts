import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { VARGAS, type Varga, type VargaChart } from "./astrology/contracts";
import { CLASSICAL } from "./astrology/d1-links";
import { divisionalLongitude } from "./astrology/jyotish";
import { VARGA_METHODS } from "./astrology/varga-methods";
import { vargaStrength, VARGA_GROUPS, type VargaGroup } from "./astrology/varga-strength";

type Charts = Partial<Record<Varga, VargaChart>>;
const fixture = JSON.parse(readFileSync("tests/global-baseline.json", "utf8")).cases[0].result.charts as Charts;

function synthetic(mercury: number) {
  const degrees = [120, 46.9, 280, mercury, 124, 345, 287, 215, 35];
  const charts: Charts = {};
  for (const varga of VARGAS) {
    const planets = ([...CLASSICAL, "Rahu", "Ketu"] as const).map((name, i) => {
      const longitude = divisionalLongitude(degrees[i], varga);
      return { name, longitude, sign: Math.floor(longitude / 30) };
    });
    charts[varga] = { method: VARGA_METHODS[varga], planets, ascendant: divisionalLongitude(3, varga) };
  }
  return charts;
}

test("four Vimsopaka sets have distinct weights, a total of 20 and reproducible Sun scores", () => {
  const before = structuredClone(fixture);
  // First baseline Sun in Sagittarius. D1 relations to Jupiter, Moon, Mars, Mercury,
  // Venus and Saturn yield 10, 18, 18, 7, 10 and 5 points, respectively.
  const expected = [
    [6, (6 * 10 + 2 * 18 + 4 * 18 + 5 * 20 + 2 * 7 + 10) / 20, 2],
    [7, (5 * 10 + 2 * 18 + 3 * 18 + 10 + 2.5 * 20 + 4.5 * 7 + 2 * 10) / 20, 2],
    [10, (3 * 10 + 1.5 * (18 + 18 + 10 + 20 + 10 + 7 + 20 + 10) + 5 * 7) / 20, 3],
    [16, (3.5 * 10 + 18 + 18 + 3 * 20 + 2 * 20 + 10 + 4 * 7 + 0.5 * (7 + 10 + 10 + 7 + 18 + 7 + 7 + 5 + 10)) / 20, 3],
  ];
  VARGA_GROUPS.forEach((group, i) => {
    const result = vargaStrength(fixture, group);
    const sun = result.rows[0];
    assert.deepEqual([result.size, sun.vimsopaka, sun.vaiseshikamsa], expected[i]);
    assert.deepEqual(result.missing, []);
    assert.deepEqual(result.rows.map(r => r.name), CLASSICAL);
    for (const r of result.rows) {
      assert.equal(r.details.reduce((n, d) => n + d.weight, 0), 20);
      assert.equal(new Set(r.details.map(d => d.ref)).size, result.size);
      assert.ok(r.vimsopaka >= 5 && r.vimsopaka <= 20);
    }
  });
  assert.deepEqual(fixture, before);
});

test("Vimsopaka uses directed D1 relations even when the two planets move in D9", () => {
  const charts = synthetic(91);
  const { rows } = vargaStrength(charts, "sapta");
  const moon = rows.find(r => r.name === "Moon")!.details.find(d => d.varga === "D9")!;
  const mercury = rows.find(r => r.name === "Mercury")!.details.find(d => d.varga === "D9")!;
  assert.deepEqual([moon.sign, moon.lord, moon.relation, moon.points], [2, "Mercury", "great-friend", 18]);
  assert.deepEqual([mercury.sign, mercury.lord, mercury.relation, mercury.points], [3, "Moon", "neutral", 10]);
  // Moving Mercury to Virgo in D1 preserves its D9 sign but reverses temporary friendship.
  const second = vargaStrength(synthetic(171), "sapta").rows;
  const nextMoon = second.find(r => r.name === "Moon")!.details.find(d => d.varga === "D9")!;
  const nextMercury = second.find(r => r.name === "Mercury")!.details.find(d => d.varga === "D9")!;
  assert.deepEqual([nextMoon.sign, nextMoon.points, nextMercury.sign, nextMercury.points], [2, 10, 3, 5]);
});

test("Vaiseshikamsa counts a dual dignity once and exaltation has no separate Vimsopaka bonus", () => {
  const { rows } = vargaStrength(synthetic(156.7));
  const mercury = rows.find(r => r.name === "Mercury")!;
  const m = mercury.details[0];
  assert.deepEqual([m.varga, m.exalted, m.relation, m.points, m.qualified], ["D1", true, "own", 20, true]);
  assert.equal(mercury.vaiseshikamsa, mercury.details.filter(d => d.sign === 2 || d.sign === 5).length);
  const mars = rows.find(r => r.name === "Mars")!.details[0];
  assert.deepEqual([mars.exalted, mars.relation, mars.points, mars.qualified], [true, "enemy", 7, true]);
});

test("incomplete or malformed sets give no score and never borrow another chart method", () => {
  const absent = vargaStrength({ D9: fixture.D9 }, "shad");
  assert.deepEqual(absent.missing, ["D1", "D2", "D3", "D12", "D30"]);
  assert.deepEqual(absent.rows, []);
  const d60 = fixture.D60!;
  for (const invalid of [undefined, fixture.D10, { ...d60, ascendant: NaN },
    { ...d60, planets: d60.planets.slice(1) },
    { ...d60, planets: d60.planets.map(() => d60.planets[0]) },
    { ...d60, planets: d60.planets.map(p => ({ ...p, sign: (p.sign + 1) % 12 })) }]) {
    const input = { ...fixture, D60: invalid };
    assert.deepEqual(vargaStrength(input).missing, ["D60"]);
    assert.deepEqual(vargaStrength(input).rows, []);
    assert.deepEqual(vargaStrength(input, "sapta"), vargaStrength(fixture, "sapta"));
  }
  assert.throws(() => vargaStrength(fixture, "invalid" as VargaGroup), RangeError);
});
