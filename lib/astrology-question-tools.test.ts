import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { VargaChart } from "./astrology/contracts";
import { CLASSICAL, d1Links } from "./astrology/d1-links";
import { calculateAstrology } from "./astrology/engine-core";
import { questionTools } from "./astrology/question-tools";
import { VARGA_METHODS } from "./astrology/varga-methods";

function chart(degrees: number[], ascendant = 0): VargaChart {
  const names = [...CLASSICAL, "Rahu", "Ketu"] as const;
  return { method: VARGA_METHODS.D1, ascendant,
    planets: degrees.map((longitude, i) => ({ name: names[i], longitude, sign: Math.floor(longitude / 30) })) };
}

test("Paka uses the rising sign ruler, even at boundaries and in co-owned signs", () => {
  const degrees = [151, 1, 32, 93, 95, 64, 303, 11, 191];
  for (const [asc, name, sign] of [[29.9999999, "Mars", 1], [30, "Venus", 2], [120, "Sun", 5],
    [210, "Mars", 1], [240, "Jupiter", 3], [300, "Saturn", 10], [359.999999, "Jupiter", 3]] as const) {
    const report = d1Links(chart(degrees, asc))!;
    assert.deepEqual([report.paka.name, report.paka.sign], [name, sign]);
    assert.equal(report.houses.length, 12);
  }
});

test("All 42 directed links, asymmetric natural ties and inclusive wrap through Aries", () => {
  for (let step = 0; step < 12; step++) {
    const { links } = d1Links(chart([1, 331, 65, ((11 + step) % 12) * 30, 100, 151, 187, 42, 222]))!;
    assert.equal(new Set(links.map(l => l.from + l.to)).size, 42);
    assert.ok(links.every(l => l.from !== l.to));
    const forward = links.find(l => l.from === "Moon" && l.to === "Mercury")!;
    const reverse = links.find(l => l.from === "Mercury" && l.to === "Moon")!;
    const friendly = step >= 1 && step <= 3 || step >= 9;
    assert.equal(forward.offset, step + 1);
    assert.equal(forward.compound, friendly ? "great-friend" : "neutral");
    assert.equal(reverse.compound, friendly ? "neutral" : "great-enemy");
  }
});

test("Exchanges occur once per reciprocal pair, never for self, nodes or longer cycles", () => {
  const reciprocal = chart([91, 121, 31, 61, 241, 1, 271, 311, 131]);
  const result = d1Links(reciprocal)!;
  assert.deepEqual(result.exchanges.map(({ a, b }) => [a.name, b.name]), [["Sun", "Moon"], ["Mars", "Venus"]]);
  assert.deepEqual(d1Links({ ...reciprocal, planets: [...reciprocal.planets].reverse() }), result);
  assert.deepEqual(d1Links(chart([91, 1, 121, 61, 241, 31, 271, 311, 131]))!.exchanges, []);
});

test("Do not assume a D1 or fill in missing, duplicative or inconsistent placements", () => {
  const d1 = chart([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (const invalid of [{ ...d1, method: VARGA_METHODS.D9 }, { ...d1, ascendant: 360 },
    { ...d1, planets: d1.planets.slice(1) }, { ...d1, planets: d1.planets.map(() => d1.planets[0]) },
    { ...d1, planets: d1.planets.map(p => ({ ...p, sign: 2 })) }]) {
    assert.equal(questionTools(invalid, "work"), null);
  }
});

test("Selected houses, ties, mixed topics, explicit labels and out-of-scope questions", () => {
  const d1 = chart(Array(9).fill(15));
  const pick = (q: string) => questionTools(d1, q)!;
  assert.deepEqual(pick("Сейчас учёба или новая работа?").houses.map(h => h.number), [4, 5, 10]);
  assert.equal(pick("When?").needsTiming, true);
  assert.equal(pick("A8").arudhas[0].lordResolved, false);
  assert.deepEqual(pick("A2, А7, A10, UL, A2").arudhas.map(a => a.label), ["A2", "A7", "A10", "UL"]);
  assert.equal(pick("AK").karakas[0].status, "shared");
  assert.equal(pick("AmK").karakas[0].status, "vacant-after-tie");
  assert.equal(pick("Пака-лагна").paka?.name, "Mars");
  assert.equal(pick("Панчадха-майтри").links.length, 42);
  const unknown = pick("A13, Shadbala?");
  assert.deepEqual([unknown.houses, unknown.links, unknown.exchanges, unknown.karakas, unknown.paka], [[], [], [], [], null]);
});

test("The same relocation question selects the same checks and different evidence across two synthetic charts", () => {
  const q = "I can run a team abroad, but my husband would stay behind and we'd have two households to pay for. How should I weigh this offer right now?";
  const ru = "Меня зовут руководить командой за границей, супруг остаётся дома, придётся платить за два жилья. Стоит ли ехать сейчас?";
  for (const [date, time, timezone, latitude, longitude, nodes, expected] of [
    ["1980-02-29", "03:14:15", "Australia/Sydney", -33.86, 151.21, "mean", ["Venus", 4, "Mercury", "Saturn"]],
    ["1996-09-18", "14:50:00", "Asia/Kolkata", 28.61, 77.21, "true", ["Mercury", 2, "Rahu", "Mercury"]],
  ] as const) {
    const d1 = calculateAstrology({ date, time, timezone, latitude, longitude, nodes, accuracy: "exact", place: "Synthetic" }).charts.D1;
    const before = structuredClone(d1);
    const r = questionTools(d1, q)!;
    assert.deepEqual(questionTools(d1, ru), r);
    assert.deepEqual(r.topics, ["work", "home", "money", "partner"]);
    assert.deepEqual(r.houses.map(h => h.number), [2, 4, 7, 10, 12]);
    assert.deepEqual([r.houses[3].lord.name, r.arudhas[3].sign, ...r.karakas.map(k => k.planets[0].name)], expected);
    assert.equal(r.needsTiming, true);
    assert.deepEqual(d1, before);
  }
});

test("Payment language identifies costs without mistaking free work or clothing for a money question", () => {
  const d1 = chart([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const topics = (q: string) => questionTools(d1, q)!.topics;
  assert.deepEqual(topics("Придётся платить за жильё"), ["home", "money"]);
  assert.deepEqual(topics("Сколько заплатить за квартиру?"), ["home", "money"]);
  assert.deepEqual(topics("Paying for two households"), ["home", "money"]);
  assert.deepEqual(topics("Бесплатная учёба"), ["education"]);
  assert.deepEqual(topics("Платье для работы"), ["work"]);
});

test("Three archived synthetic fixtures retain their distinct D1 exchanges", () => {
  const { cases } = JSON.parse(readFileSync("tests/global-baseline.json", "utf8")) as { cases: { result: { charts: { D1: VargaChart } } }[] };
  assert.deepEqual(cases.map(c => questionTools(c.result.charts.D1, "Parivartana")!.exchanges
    .map(({ a, b }) => [a.name, b.name])), [[["Mars", "Saturn"]], [["Mercury", "Saturn"]], []]);
});
