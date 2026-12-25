import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { Varga, VargaChart } from "./astrology/contracts";
import { CLASSICAL, type Lord } from "./astrology/d1-links";
import { naisargikaBala, sthanaBala, ucchaBala } from "./astrology/sthana-bala";
import { VARGA_METHODS } from "./astrology/varga-methods";

// Independent sign fixtures isolate aggregation from the divisional longitude engine.
function chart(varga: Varga, longitude: number, ascendant = 0): VargaChart {
  const names = [...CLASSICAL, "Rahu", "Ketu"] as const;
  return { method: VARGA_METHODS[varga], ascendant,
    planets: names.map(name => ({ name, longitude, sign: Math.floor(longitude / 30) })) };
}
const sapta = (degree: number) => ({
  D1: chart("D1", degree), D2: chart("D2", 120), D3: chart("D3", 120), D7: chart("D7", 120),
  D9: chart("D9", 120), D12: chart("D12", 120), D30: chart("D30", 120),
});

test("Uccha matches the BPHS worked solar example, exaltation, fall and wrap-around", () => {
  assert.equal(ucchaBala("Sun", 342.25), 50.75);
  assert.equal(ucchaBala("Saturn", 350), 10);
  const exalted = [10, 33, 298, 165, 95, 357, 200];
  CLASSICAL.forEach((name, i) => {
    assert.equal(ucchaBala(name, exalted[i]), 60);
    assert.equal(ucchaBala(name, (exalted[i] + 180) % 360), 0);
  });
  for (const bad of [-1, 360, NaN, Infinity]) assert.throws(() => ucchaBala("Sun", bad), RangeError);
  assert.throws(() => ucchaBala("Ketu" as Lord, 10), RangeError);
});

test("Naisargika uses exact sevenths and does not inflate the five-part positional total", () => {
  assert.deepEqual(CLASSICAL.map(naisargikaBala), [60, 360 / 7, 120 / 7, 180 / 7, 240 / 7, 300 / 7, 60 / 7]);
  assert.throws(() => naisargikaBala("Rahu" as Lord), RangeError);
  const result = sthanaBala(sapta(130))!;
  const sun = result.rows[0];
  assert.deepEqual(sun.vargas.map(d => d.points), [45, 30, 30, 30, 30, 30, 30]);
  assert.equal(sun.total, 20 + 225 + 30 + 30 + 0);
  assert.equal(sun.naisargika, 60);
  assert.equal(sthanaBala(sapta(140))!.rows[0].saptavargaja, 210);
  assert.equal(sthanaBala(sapta(140 - 1e-8))!.rows[0].saptavargaja, 225);
  assert.equal(sthanaBala(sapta(33))!.rows[1].vargas[0].points, 45);
});

test("Drekkana cuts are half-open, odd/even credits split across D1 and D9, houses wrap", () => {
  for (const [degree, decan] of [[0, 0], [9.999999, 0], [10, 1], [19.999999, 1], [20, 2], [29.999999, 2]]) {
    const r = sthanaBala({ D1: chart("D1", degree), D9: chart("D9", 30) })!;
    assert.deepEqual(r.rows.map(p => p.drekkana), [0, 1, 0, 2, 0, 1, 2].map(d => d === decan ? 15 : 0));
    assert.ok(r.rows.every(p => p.ojayugma === 15));
  }
  const even = sthanaBala({ D1: chart("D1", 31), D9: chart("D9", 210) })!;
  assert.deepEqual(even.rows.map(p => p.ojayugma), [0, 30, 0, 0, 0, 30, 0]);
  for (let i = 0; i < 12; i++) {
    const d1 = chart("D1", (330 + 30 * i) % 360, 359.99);
    assert.equal(sthanaBala({ D1: d1 })!.rows[0].kendra, [60, 30, 15][i % 3]);
  }
});

test("Missing or invalid input never creates a zero, partial total or fabricated navamsha", () => {
  const x = sapta(16);
  assert.equal(sthanaBala({}), null);
  assert.equal(sthanaBala({ D1: x.D9 }), null);
  const bad = { ...x.D9, planets: x.D9.planets.slice(1) };
  const invalid = sthanaBala({ ...x, D9: bad, D3: undefined })!;
  assert.deepEqual(invalid.missing, ["D3", "D9"]);
  assert.ok(invalid.rows.every(p => p.ojayugma === null && p.saptavargaja === null && p.total === null));
  const partial = sthanaBala({ ...x, D30: x.D3 })!;
  assert.deepEqual(partial.missing, ["D30"]);
  assert.ok(partial.rows.every(p => p.ojayugma !== null && p.total === null && p.vargas.length === 0));
});

test("Real v6 fixtures use D1 compound relationships for the seven Saptavargaja points without mutation", () => {
  const { cases } = JSON.parse(readFileSync("tests/global-baseline.json", "utf8")) as {
    cases: { result: { charts: Record<Varga, VargaChart> } }[];
  };
  const first = sthanaBala(cases[0].result.charts)!.rows[0];
  // Sagittarius, Cancer, Aries, Pisces, Leo, Gemini, Sagittarius. Jupiter is neutral to Sun here.
  assert.deepEqual(first.vargas.map(d => d.points), [10, 20, 20, 10, 30, 4, 10]);
  assert.equal(first.saptavargaja, 104);
  for (const { result } of cases) {
    const before = structuredClone(result.charts);
    const actual = sthanaBala(result.charts)!;
    assert.equal(actual.rows.length, 7);
    for (const row of actual.rows) {
      assert.equal(row.vargas.length, 7);
      assert.ok(row.total !== null && Number.isFinite(row.total));
    }
    assert.deepEqual(result.charts, before);
  }
});
