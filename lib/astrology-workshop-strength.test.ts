import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as sweph from "sweph";
import { type CurrentAstrologyCalculation } from "./astrology/contracts";
import { calculateAstrology } from "./astrology/engine-core";
import { questionTools } from "./astrology/question-tools";
import { angleDistance, ayanaBala, calendarLords, cheshtaArc, digBala, solarLords, strengthClock } from "./astrology/strength-time";
import { baladi, bhavaDig, phala, workshopStrength } from "./astrology/workshop-strength";

const fixture: { cases: { result: CurrentAstrologyCalculation }[] } = JSON.parse(readFileSync("tests/global-baseline.json", "utf8"));
const [greenwich, sydney, equator] = fixture.cases.map(c => c.result);
const close = (a: number, b: number, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, [a, b].join(" vs "));

test("Baladi bands are half open, reversed in even signs and reset at the sign boundary", () => {
  const steps = [0, 6, 12, 18, 24], direct = ["Bala", "Kumara", "Yuva", "Vriddha", "Mrita"];
  assert.deepEqual(steps.map(baladi), direct);
  assert.deepEqual(steps.map(n => baladi(30 + n)), [...direct].reverse());
  assert.equal(baladi(5.99999999), "Bala");
  assert.equal(baladi(359.99999999), "Bala");
  assert.throws(() => baladi(360));
});

test("Directional extrema, ayana quadrants and phala checks use undoubled virupas", () => {
  assert.equal(digBala("Mars", 290, 15, 290).value, 60);
  assert.equal(digBala("Saturn", 15, 15, 290).value, 0);
  assert.equal(digBala("Jupiter", 15, 15, 290).value, 60);
  assert.equal(digBala("Venus", 290, 15, 290).value, 0);
  assert.deepEqual([0, 30, 60, 90, 180, 270].map(t => ayanaBala("Sun", t)), [30, 45, 56, 60, 30, 0]);
  assert.deepEqual([90, 270].map(t => ayanaBala("Saturn", t)), [0, 60]);
  assert.deepEqual([90, 270].map(t => ayanaBala("Mercury", t)), [60, 60]);
  assert.deepEqual(phala(15, 60), { ishta: 30, kashta: 0 });
  assert.deepEqual(phala(0, 0), { ishta: 0, kashta: 60 });
  assert.equal(phala(45, null), null);
  assert.equal(phala(45, 61), null);
});

test("Meridian independently matches Swiss MC on the three saved profiles to 0.005 degrees", () => {
  const c = sweph.constants;
  sweph.set_sid_mode(c.SE_SIDM_LAHIRI, 0, 0);
  close(sweph.get_ayanamsa(2451545), 23.8570923254552, 1e-6);
  for (const { result: r } of fixture.cases) {
    const mc = sweph.houses_ex(r.time.jdUT1, c.SEFLG_SIDEREAL, r.birth.latitude, r.birth.longitude, "W").data.points[1];
    assert.ok(angleDistance(mc, strengthClock(r)!.mc) < .005);
  }
});

test("Raman calendar example and exact solar boundaries including the pre-dawn segment", () => {
  assert.deepEqual(calendarLords("1918-10-16"), { year: "Saturn", month: "Mercury", weekday: "Mercury" });
  assert.equal(calendarLords("2000-02-30"), null);
  const at = (time: number) => solarLords(time, 10, 10.5, 11, "2000-01-01");
  assert.equal(at(10)!.hourLord, "Saturn");
  assert.equal(at(10 + 1 / 24)!.hourLord, "Jupiter");
  assert.equal(at(10 + 1 / 6)!.thirdLord, "Sun");
  assert.equal(at(10.5)!.thirdLord, "Moon");
  assert.equal(at(10.9999)!.thirdLord, "Mars");
  assert.equal(at(11), null);
  assert.equal(solarLords(10, 10, 9, 11, "2000-01-01"), null);
  assert.equal(strengthClock(sydney)!.lords!.weekday, "Jupiter");
});

test("Raman example 49–51 for motion arc, wraparound and longitude range", () => {
  close(cheshtaArc(266.34, 229.50, 181.23) / 3, 22.23);
  close(cheshtaArc(66.91, 84.01, 181.23) / 3, 35.26, .01);
  close(cheshtaArc(359, 1, 180), 180);
  close(cheshtaArc(1, 359, 0), 0);
  const late = calculateAstrology({
    date: "2052-01-02", time: "01:00:00", timezone: "Etc/UTC", accuracy: "exact", longitude: 0,
    latitude: 0, nodes: "mean", place: "Synthetic", utcOffsetMinutes: 0 });
  assert.deepEqual(workshopStrength(late)!.planets.filter(p => p.motion === null).map(p => p.name),
    ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"]);
});

test("Bhava direction changes group at both 15-degree boundaries", () => {
  assert.equal(bhavaDig(7, 254.9999), 0);
  assert.equal(bhavaDig(7, 255), 30);
  assert.equal(bhavaDig(4, 284.9999), 0);
  assert.equal(bhavaDig(4, 285), 60);
  assert.equal(bhavaDig(1, 220), 0);
  assert.equal(bhavaDig(10, 90), 0);
});

test("Shadbala and Bhava have no extra votes for BAV, SAV, dignity, varga points or duplicate aspects", () => {
  for (const result of [greenwich, sydney, equator]) {
    const before = structuredClone(result);
    const a = workshopStrength(result)!;
    const b = workshopStrength(result, "shad")!;
    assert.deepEqual(a.planets.map(p => p.total), b.planets.map(p => p.total));
    assert.deepEqual(a.houses, b.houses);
    assert.equal(a.houses.length, 12);
    assert.equal(a.planets.length, 7);
    assert.equal(a.houses.reduce((n, h) => n + h.ashtakavarga.sav, 0), 337);
    for (const h of a.houses) {
      assert.equal(new Set(h.rashiSigns).size, 3);
      assert.equal(h.ashtakavarga.sav, h.ashtakavarga.bav.reduce((n, p) => n + p.points, 0));
      assert.equal(h.total, h.lordStrength === null ? null : h.lordStrength + h.directional + h.aspectual);
    }
    for (const p of a.planets) {
      assert.ok(p.motion !== null && p.motion >= 0 && p.motion <= 60);
      if (p.kala?.total != null) {
        assert.ok(p.total !== null);
        close(p.total, p.position.total! + p.direction!.value + p.kala.total + p.motion + p.aspects.total + p.position.naisargika);
      }
    }
    assert.deepEqual(result, before);
  }
});

test("Close pairs, missing solar data and cross-chart mixtures cannot manufacture a complete total", () => {
  const rows = workshopStrength(sydney)!.planets;
  assert.deepEqual(rows.filter(p => p.total === null).map(p => p.name), ["Mars", "Jupiter"]);
  const polar = calculateAstrology({ date: "2001-06-21", time: "12:00:00", timezone: "Etc/UTC", accuracy: "exact",
    longitude: 15, latitude: 78, nodes: "true", place: "Synthetic" });
  assert.ok(workshopStrength(polar)!.planets.every(p => p.total === null && p.kala?.fixed === null));
  const noSunset = { ...greenwich, panchangaDetails: { ...greenwich.panchangaDetails, solarEvents: [] } };
  assert.ok(workshopStrength(noSunset)!.planets.every(p => p.total === null && p.position.total !== null));
  const mixed = { ...greenwich, charts: { ...greenwich.charts, D9: sydney.charts.D9 } };
  const report = workshopStrength(mixed)!;
  assert.deepEqual(report.missingSthana, ["D9"]);
  assert.ok(report.planets.every(p => p.total === null && p.vargas === null));
  assert.equal(workshopStrength({ ...greenwich, planets: equator.planets }), null);
});

test("Owner queries select the named diagnostic without duplicating all planets or houses", () => {
  const pick = (q: string) => questionTools(greenwich.charts.D1, q)!.focus;
  for (const term of ["Стхана-бала", "Dig Bala", "Кала-бала", "Cheshta Bala", "Дрик-бала", "Naisargika Bala",
    "Ishta Phala", "Кашта-пхала", "BAV", "Vimsopaka", "Vaiseshikamsa", "Вайшешикамша"]) {
    assert.equal(pick(term).planets.length, 7, term);
  }
  assert.deepEqual(pick("Дрик-бала Сатурна, Сатурн").planets, ["Saturn"]);
  assert.deepEqual(pick("Mercury BAV").planets, ["Mercury"]);
  assert.equal(pick("Rashi drishti").houses.length, 12);
  assert.deepEqual(pick("Граха-дришти на 10-й дом").houses, [10]);
});

test("A matching job question exposes Saturn's full aspect only on the second chart", () => {
  const delhi = calculateAstrology({ date: "1996-09-18", time: "14:50:00", timezone: "Asia/Kolkata", latitude: 28.61,
    longitude: 77.21, nodes: "true", accuracy: "exact", place: "Synthetic" });
  for (const [r, lord, aspects, sav] of [[sydney, "Venus", [], 25], [delhi, "Mercury", ["Saturn"], 32]] as const) {
    const pick = (q: string) => questionTools(r.charts.D1, q)!.focus;
    const career = pick("Should I take the new job?");
    assert.deepEqual(career.houses, [10]);
    assert.deepEqual(career, pick("Что показывает моя карьера?"));
    assert.ok(career.planets.includes(lord));
    assert.deepEqual(pick("10-й дом и Сатурн").houses, [10]);
    assert.deepEqual(pick("10th house").houses, [10]);
    assert.deepEqual(pick("How strong is Saturn?").planets, ["Saturn"]);
    assert.equal(pick("Шадбала").planets.length, 7);
    assert.equal(pick("SAV").houses.length, 12);
    assert.deepEqual(pick("unknown").houses, []);
    const h = workshopStrength(r)!.houses[9];
    assert.deepEqual(h.grahaSources.map(a => a.source), aspects);
    assert.equal(h.ashtakavarga.sav, sav);
  }
});
