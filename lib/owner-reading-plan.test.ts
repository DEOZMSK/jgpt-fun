import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { DateTime } from "luxon";
import { VARGAS } from "./astrology/contracts";
import { calculateAstrology } from "./astrology/engine-core";
import { questionTools } from "./astrology/question-tools";
import { ownerReadingEvidence, readingPayload } from "./chat-interpretation";
import { readingAudit } from "./chat-reading-audit";
import { calculateChatReadingFacts, calculateOwnerSource, calculateReadingSource } from "./chat-reading-calculation";
import { planReading } from "./chat-reading-plan";
import { archivedReading, validReadingSource, type ReadingArchiveSource } from "./chat-reading-source";
import { chatReadingFingerprint } from "./chat-reading-storage";
import { visibleReadingTurns } from "./chat-thread";
import { planOwnerReading } from "./owner-reading-plan";
import { selectionMessage } from "./owner-selection";
import { parseClaims } from "./reading-claims";

const move = "I can run a team abroad, but my husband would stay behind and we'd have two households to pay for. How should I weigh this offer right now?";
const ru = "Меня зовут руководить командой за границей, супруг остаётся дома, придётся платить за два жилья. Стоит ли ехать сейчас?";
const cases = [
  { date: "1980-02-29", time: "03:14:15", timezone: "Australia/Sydney", latitude: -33.86, longitude: 151.21, nodes: "mean" },
  { date: "1996-09-18", time: "14:50:00", timezone: "Asia/Kolkata", latitude: 28.61, longitude: 77.21, nodes: "true" },
].map(profile => {
  const workshop = calculateAstrology({ ...profile, place: "Synthetic", accuracy: "exact" });
  const birth = { ...workshop.birth, placeId: null };
  const facts = calculateChatReadingFacts(birth);
  const chart = { facts, digest: createHash("sha256").update(JSON.stringify(facts)).digest("hex") };
  return { birth, chart, workshop };
});
const now = new Date("2026-12-26T00:00:00.000Z");

function pick(q: string, previous?: ReadingArchiveSource) {
  const result = planOwnerReading(q, now, "Asia/Kolkata", previous);
  if ("issue" in result) assert.fail(q + " → " + result.issue);
  return result;
}

test("relocation without named tools matches the two workshops and both local dates in English and Russian", () => {
  const checks = new Set<string>();
  for (const [i, { birth, chart, workshop }] of cases.entries()) {
    for (const [j, day] of ["2026-12-26", "2027-06-26"].entries()) {
      const at = DateTime.fromISO(day, { zone: birth.timezone }).toJSDate();
      for (const question of [move, ru]) {
        const source = calculateOwnerSource(chart, question, birth, at);
        assert.ok(validReadingSource(source) && source.selection);
        assert.deepEqual(source.charts, ["D1", "D2", "D4", "D9", "D10"]);
        assert.deepEqual(source.dashas.map(d => d.system), ["vimshottari", "yogini"]);
        assert.deepEqual(source.dashas.map(d => d.periods.map(p => p.lord).join("/")),
          [i ? "Mercury/Saturn" : "Moon/Saturn", (i ? ["Sun/Jupiter", "Sun/Mercury"] : ["Saturn/Moon", "Saturn/Jupiter"])[j]]);
        assert.ok(source.transit?.kind === "moment");
        assert.equal(source.transit.at, at.toISOString());
        assert.equal(source.transit.positions.find(p => p.planet === "Jupiter")?.sign, j ? 3 : 4);
        const view = questionTools(workshop.charts.D1, question)!;
        const { houses, roles, topics } = source.selection;
        assert.deepEqual(topics, ["work", "home", "money", "partner"]);
        assert.deepEqual(topics, view.topics);
        assert.deepEqual(houses.map(h => h.house), [2, 4, 7, 10, 12]);
        assert.deepEqual(houses.map(h => h.lord), view.houses.map(h => h.lord.name));
        assert.deepEqual(houses.map(h => h.projection), view.arudhas.map(a => a.sign));
        assert.deepEqual(roles.map(r => r.planet), view.karakas.map(k => k.planets[0].name));
        assert.deepEqual(roles.map(r => r.planet), i ? ["Rahu", "Mercury"] : ["Mercury", "Saturn"]);

        const a = archivedReading(chart.facts, source)!;
        const turn = { id: "22222222-1111-4444-8888-111111111111", question, chartKey: chatReadingFingerprint(birth), at: at.toISOString(), source };
        const input = ownerReadingEvidence(a, turn, chart.digest);
        checks.add(input.binding.calculation);
        const payload = JSON.parse(readingPayload(question, input, []));
        const sent = JSON.parse(payload.input);
        assert.equal(sent.question, question);
        assert.deepEqual(sent.chartFacts.notices, []);
        assert.deepEqual(Object.keys(sent.chartFacts).sort(), ["charts", "dashas", "notices", "transits"]);
        assert.equal(input.labels.size, 63);
        for (const term of ["AmK", "A10", "arudhas", "projection", "selection", "topics", "owner-d1-topics", "Nakta", "Yamaya"])
          assert.ok(!Object.hasOwn(sent.chartFacts, term));
        const raw = { claims: [{ text: "Discuss how to share expenses.", ids: [input.evidence.charts[1].placements[1].id] }] };
        const record = { ...turn, ...parseClaims(raw, input.binding, input.labels) };
        const audit = readingAudit(JSON.parse(JSON.stringify(record)), chart);
        assert.ok(audit?.format === 2 && audit.claims);
        assert.equal(audit.claims[0].sources[0].id, "D2-Sun");
        assert.deepEqual(audit.selection, source.selection);
        assert.equal(JSON.stringify(visibleReadingTurns([record])).includes("selection"), false);
        const altered = structuredClone(record);
        altered.source.selection!.houses[0].projection = 0;
        assert.equal(readingAudit(altered, chart), null);
        assert.equal(readingAudit({ ...record, trace: undefined }, chart), null);
        assert.equal(validReadingSource({ ...source, selection: { ...source.selection, topics: ["secret"] } }), false);
      }
    }
  }
  assert.equal(checks.size, 4);
});

test("paraphrases select only relevant topics without technical names", () => {
  for (const q of [
    "My company wants me to take charge of a branch in another country. Would the extra pay make up for renting a second flat and seeing my wife only on weekends?",
    "Смогу ли я содержать две квартиры, если перееду в другую страну ради повышения, а муж останется здесь?",
    "How would a promotion overseas affect my marriage and the cost of a second apartment?",
  ]) {
    const { plan } = pick(q);
    assert.deepEqual(plan.charts, ["D1", "D2", "D4", "D9", "D10"], q);
    assert.equal(plan.mode, undefined);
    assert.deepEqual(plan.systems, []);
  }
  for (const q of ["Should I switch careers?", "Меня интересует работа, не отношения.",
    "Tell me about my job, not my marriage", "What if my business partner quits?", "What is my next career move?"]) {
    const { plan } = pick(q);
    assert.deepEqual(plan.charts, ["D1", "D10"], q);
    assert.equal(plan.mode, undefined);
    assert.deepEqual(plan.systems, []);
  }
  assert.deepEqual(pick("How can I work on my relationship?").plan.charts, ["D1", "D9"]);
  assert.deepEqual(pick("Как работать над отношениями?").plan.charts, ["D1", "D9"]);
  assert.deepEqual(pick("Am I ready to get married?").plan.charts, ["D1", "D9"]);
  assert.deepEqual(pick("Переезжать ли сейчас?").plan.charts, ["D1", "D4"]);
  assert.deepEqual(pick("Would buying a house be a good idea?").plan.charts, ["D1", "D4"]);
  assert.deepEqual(pick("Университет или повышение?").plan.charts, ["D1", "D10", "D24"]);
  assert.deepEqual(pick("My new offer pays $2000. Should I move now?").plan.charts, ["D1", "D2", "D4", "D10"]);
  assert.deepEqual(pick("Should I move tomorrow?").plan.systems, ["vimshottari", "yogini"]);
  assert.deepEqual(pick("What is best for my kids?").plan.charts, ["D1", "D7"]);
  assert.deepEqual(pick("My job on 2027-06-26").plan.charts, ["D1", "D10"]);
  assert.match(pick("My job on 2027-06-26").plan.notices.join(), /noon/);
});

test("explicit choices, dated follow-ups and topic resets do not silently mix tools", () => {
  const { birth, chart } = cases[0];
  const previous = calculateOwnerSource(chart, move, birth, now);
  assert.ok(validReadingSource(previous));
  const later = calculateOwnerSource(chart, "А на 26 июня 2027?", birth, now, previous);
  assert.ok(validReadingSource(later) && later.transit?.kind === "moment");
  assert.deepEqual(later.charts, previous.charts);
  assert.deepEqual(later.selection?.houses, previous.selection?.houses);
  assert.equal(later.transit.at, "2027-06-26T02:00:00.000Z");
  const career = pick("And what about my career?", previous).plan;
  assert.deepEqual(career.charts, ["D1", "D10"]);
  assert.deepEqual(career.systems, []);
  assert.equal(career.mode, undefined);
  for (const v of VARGAS) assert.deepEqual(pick("My career using " + v).plan.charts, v === "D1" ? ["D1"] : ["D1", v]);
  assert.deepEqual(pick("Current Yogini for my career").plan.systems, ["yogini"]);
  assert.equal(pick("Current Yogini for my career").plan.mode, undefined);
  assert.equal(pick("Moon ingress in 2027").plan.mode, "year");
  assert.equal(pick("Saturn Sade Sati in 2027").plan.mode, "sade-sati");
  assert.deepEqual(pick("When does Jupiter enter a sign in 2027?").plan.systems, []);
  assert.deepEqual(pick("Career on 2027-11-07 01:30-04:00").plan.date?.at.toUTC().toISO(), "2027-11-07T05:30:00.000Z");
});

test("invalid, unsupported or overly broad requests stop before provider input or placeholder evidence", () => {
  const { chart, birth } = cases[1];
  const groups = {
    reading_method: ["Chara dasha", "My career in D81", "My Navamsha Dasha", "Аштоттари-даша", "Арудха-лагна",
      "Show Muntha", "Сахамы", "Tara Bala", "Shatabdika dasha", "Hora Lagna", "Nakta", "Yamaya", "Shadbala", "Vimshottari and Narayana Dasha"],
    reading_window: ["Should I relocate now or in six months?", "Переезд сейчас или через полгода?", "My career in 2027", "When should I move?"],
    reading_time: ["2027-02-30", "Переезд 2027-11-07 01:30 America/New_York", "Career tomorrow 09:30 CST"],
    reading_scope: ["My job, money, education, relationship and housing", "D2 D3 D4 D7 D9"],
  };
  for (const [issue, questions] of Object.entries(groups)) for (const q of questions) {
    assert.equal(calculateOwnerSource(chart, q, birth, now), issue, q);
    assert.ok(selectionMessage(issue, false) && selectionMessage(issue, true));
  }
  assert.equal(calculateOwnerSource(chart, "Career on 1900-01-01", birth, now), "reading_coverage");
  assert.equal(selectionMessage("__proto__", false), undefined);
});

test("customer and previous unbound archives keep their existing evidence format", () => {
  const { chart, birth } = cases[0];
  const old = calculateReadingSource(chart, planReading(move, now, birth.timezone), birth, now);
  assert.deepEqual(old.charts, ["D1"]);
  assert.ok(!Object.hasOwn(old, "selection"));
});
