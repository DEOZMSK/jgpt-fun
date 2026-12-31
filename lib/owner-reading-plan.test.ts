import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { DateTime } from "luxon";
import { VARGAS } from "./astrology/contracts";
import { calculateAstrology } from "./astrology/engine-core";
import { signDignity } from "./astrology/planet-condition";
import { questionTools } from "./astrology/question-tools";
import { ownerReadingEvidence, readingPayload } from "./chat-interpretation";
import { readingAudit } from "./chat-reading-audit";
import { calculateChatReadingFacts, calculateCustomerSource, calculateOwnerSource, calculateReadingSource } from "./chat-reading-calculation";
import { planReading } from "./chat-reading-plan";
import { archivedReading, validReadingSource, type ReadingArchiveSource } from "./chat-reading-source";
import { chatReadingFingerprint } from "./chat-reading-storage";
import { visibleReadingTurns } from "./chat-thread";
import { planOwnerReading } from "./owner-reading-plan";
import { selectionMessage } from "./owner-selection";
import { parseClaims } from "./reading-claims";
import { factorGroups, reviewCoverage, reviewFactors } from "./reading-factors";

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
        const groups = factorGroups(a);
        assert.deepEqual(new Set(groups.keys()), new Set(input.binding.aliases.values()));
        assert.equal(new Set(groups.values()).size, 18);
        assert.equal(groups.get("D1-Mars"), groups.get("D10-Mars"));
        assert.equal(groups.get("D1-Rahu"), groups.get("D9-Ketu"));
        assert.equal(groups.get("transit-Rahu"), groups.get("transit-Ketu"));
        assert.notEqual(groups.get("D1-Rahu"), groups.get("transit-Ketu"));
        assert.equal(groups.get("vimshottari-Antardasha"), groups.get("yogini-Mahadasha"));
        assert.notEqual(groups.get("D1-Moon"), groups.get("yogini-Mahadasha"));
        for (const row of [...input.evidence.charts.flatMap(c => c.placements), ...input.evidence.dashas.flatMap(d => d.periods)]) {
          assert.equal(row.group, groups.get(input.binding.aliases.get(row.id)!));
          assert.ok(!input.labels.has(row.group!));
        }
        assert.match(payload.instructions, /sharing a group/);
        assert.doesNotMatch(payload.input, /"houses"|"roles"|"projection"|"factorMethod"|"dignities"/);
        const review = reviewFactors(a, []);
        assert.deepEqual(review.roles, i
          ? [{ id: "D1-Mercury", name: "Mercury", houses: [7, 10], karakas: ["DK"] }]
          : [{ id: "D1-Saturn", name: "Saturn", houses: [2], karakas: ["DK"] }]);
        const mixed = review.dignities.filter(d => d.mixed);
        assert.deepEqual(mixed.map(d => d.name), [i ? "Moon" : "Mars"]);
        assert.deepEqual(mixed[0].rows.map(r => [r.id, r.own, r.debilitated]), i
          ? [["D1-Moon", false, true], ["D2-Moon", true, false], ["D4-Moon", false, true]]
          : [["D4-Mars", true, false], ["D9-Mars", false, true], ["D10-Mars", true, false]]);
        if (i) assert.deepEqual(review.dignities.find(d => d.name === "Mercury")!.rows
          .map(r => [r.id, r.exalted, r.own]), [["D1-Mercury", true, true], ["D4-Mercury", true, true]]);
        assert.deepEqual(review.periods.map(p => p.same), [false, false]);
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
  assert.deepEqual(calculateCustomerSource(chart, move, birth, now), old);
});

test("customer requests cannot substitute an available namesake or inherit an owner selection", () => {
  for (const { birth, chart } of cases) {
    const ask = (q: string, previous?: ReadingArchiveSource) => calculateCustomerSource(chart, q, birth, now, previous);
    for (const q of ["Check Navamsha Dasha", "Navamsa dasa", "Навамша-даша", "Ashtottari daśā", "Navamsha–Dasha", "Navamsha dashas",
      "Use Yogini and Chara Dasha", "Мунтха", "Shadbala", "Tara Bala", "D81", "D—81", "Д—81", "D−1080", "D–1080", "Hora Lagna",
      "Which Arudha supports relocation?", "Annual chart and Vimshottari", "Yamaya"]) {
      assert.equal(ask(q), "reading_method", q);
      assert.equal(calculateOwnerSource(chart, q, birth, now), "reading_method", q);
    }
    for (const q of ["Navamsha", "D9 and Vimshottari", "D10 D60 and Yogini", "Current transits",
      "How do I manage a new job?", "How could I budget $1200?"]) {
      const source = ask(q);
      assert.ok(validReadingSource(source) && !source.selection, q);
      if (!q.includes("$")) assert.deepEqual(source, calculateReadingSource(chart, planReading(q, now, birth.timezone), birth, now));
    }
    for (const q of ["D—60", "Д — 60", "D−60"]) {
      for (const source of [ask(q), calculateOwnerSource(chart, q, birth, now)]) {
        assert.ok(validReadingSource(source), q);
        assert.deepEqual(source.charts, ["D1", "D60"]);
      }
    }
    assert.equal(ask("Should I relocate now or in six months?"), "reading_window");
    assert.equal(ask("Current Yogini on 1900-01-01"), "reading_coverage");
    assert.equal(ask("2027-11-07 01:30 America/New_York"), "reading_time");
    assert.equal(ask("D2 D3 D4 D7 D9"), "reading_scope");
    const owner = calculateOwnerSource(chart, move, birth, now);
    assert.ok(validReadingSource(owner));
    assert.deepEqual(ask("And later?", owner), ask("And later?"));
    const prior = ask("Navamsha");
    assert.ok(validReadingSource(prior));
    assert.deepEqual(ask("And later?", prior), prior);
  }
});

function selected(i: number, question = move, day = "2026-12-26") {
  const { birth, chart } = cases[i];
  const at = DateTime.fromISO(day, { zone: birth.timezone }).toJSDate();
  const source = calculateOwnerSource(chart, question, birth, at);
  assert.ok(validReadingSource(source) && source.selection);
  const archive = archivedReading(chart.facts, source)!;
  const turn = { id: "22222222-1111-4444-8888-111111111111", question, chartKey: chatReadingFingerprint(birth), at: at.toISOString(), source };
  const input = ownerReadingEvidence(archive, turn, chart.digest);
  const key = (id: string) => [...input.binding.aliases].find(([, raw]) => raw === id)![0];
  return { chart, source, archive, turn, input, key };
}

test("the same D1 Moon premise has opposite results on the two relocation charts", () => {
  const readings = [selected(0), selected(1)];
  const flags = readings.map(({ archive, turn, chart, key, input }) => {
    const claim = { text: "Consider the impact on your home base.", ids: [key("D1-Moon")] };
    const turnData = parseClaims({ claims: [claim] }, input.binding, input.labels);
    const audit = readingAudit({ ...turn, ...turnData }, chart);
    assert.ok(audit?.format === 2 && audit.claims);
    const row = audit.charts[0].rows.find(r => r.name === "Moon")!;
    assert.deepEqual(row, archive.charts[0].rows.find(r => r.name === "Moon"));
    const { own, debilitated } = signDignity("Moon", row.sign);
    return [own, debilitated, row.house];
  });
  assert.deepEqual(flags, [[true, false, 7], [false, true, 12]]);
});

test("same move, different trade-offs across two dates and languages, including one-sided and split claims", () => {
  for (const day of ["2026-12-26", "2027-06-26"]) for (const question of [move, ru]) {
    const pair = [selected(0, question, day), selected(1, question, day)];
    for (const [i, { chart, turn, input, key }] of pair.entries()) {
      const [main, counter, related] = i ? ["D2-Moon", "D4-Moon", "D1-Moon"] : ["D10-Mars", "D9-Mars", "D4-Mars"];
      const proposal = i ? "A workable budget may still leave you without a settled home base."
        : "A promising leadership role could still strain your relationship at a distance.";
      const rows = (text: string, ...ids: string[]) => ({ text, ids: ids.map(key) });
      const review = (...claims: ReturnType<typeof rows>[]) => {
        const stored = { ...turn, ...parseClaims({ claims }, input.binding, input.labels) };
        const audit = readingAudit(JSON.parse(JSON.stringify(stored)), chart);
        assert.ok(audit?.format === 2 && audit.claims);
        const report = reviewCoverage(audit, audit.claims);
        assert.ok(report?.needsMoreThanFour);
        assert.deepEqual(report.contrasts.map(c => c.name), [i ? "Moon" : "Mars"]);
        return report;
      };
      const both = review(rows(proposal, main, counter),
        rows("Check the trial arrangements now.", "yogini-Antardasha", i ? "D10-Lagna" : "D2-Lagna"));
      assert.deepEqual(both.contrasts[0].points, [{ number: 1, together: true, elsewhere: [], missing: [] }]);
      assert.equal(both.missingTime, false);
      assert.deepEqual(both.uncited, [i ? "D9" : "D4"]);
      const partial = review(rows("Consider accepting the role.", main));
      assert.equal(partial.missingTime, true);
      assert.deepEqual(partial.contrasts[0].points[0].missing.map(r => r.id), i ? [related, counter] : [counter]);
      const reverse = review(rows("Consider declining the role.", counter, related));
      if (i) assert.deepEqual(reverse.contrasts[0].points[0].missing.map(r => r.id), [main]);
      else assert.equal(reverse.contrasts[0].points[0].together, true);
      const split = review(rows("Consider a trial.", main), rows("Discuss a fallback plan.", counter));
      assert.deepEqual(split.contrasts[0].points.map(p => [p.number, p.elsewhere, p.missing]), [[1, [2], []], [2, [1], []]]);
      assert.deepEqual(review(rows("Talk it through.", "D1-Lagna")).contrasts[0].points, []);
      const other = pair[1 - i];
      assert.throws(() => parseClaims({ claims: [rows(proposal, main, counter)] }, other.input.binding, other.input.labels),
        /Unknown claim source/);
      const alternative = selected(i, question, day === "2026-12-26" ? "2027-06-26" : "2026-12-26");
      assert.throws(() => parseClaims({ claims: [rows("Discuss timing.", "yogini-Antardasha")] },
        alternative.input.binding, alternative.input.labels), /Unknown claim source/);
    }
  }
});

test("clarifications, neutral signs and unselected topic charts cannot imply counterevidence", () => {
  for (const i of [0, 1]) {
    const { chart, archive, turn, input, key } = selected(i, "Career using D9");
    const empty = parseClaims({ claims: [] }, input.binding, input.labels);
    const audit = readingAudit({ ...turn, ...empty }, chart);
    assert.ok(audit?.format === 2 && audit.claims);
    assert.equal(reviewCoverage(audit, audit.claims), null);
    const single = reviewCoverage(archive, [{ text: "Consider a trial.", sources: [{ id: "D9-Lagna", label: "D9" }] }]);
    assert.deepEqual(single?.uncited, []);
    assert.equal(single?.missingTime, false);
    for (const text of ["Move now.", "Переезжайте сейчас.", "Move in six months.", "Переезжайте через полгода."])
      assert.throws(() => parseClaims({ claims: [{ text, ids: [key("D9-Lagna")] }] }, input.binding, input.labels),
        /Timing requires dated evidence/);
    const old = structuredClone(archive);
    delete old.selection!.factorMethod;
    assert.equal(reviewCoverage(old, [{ text: "Discuss.", sources: [{ id: "D9-Lagna", label: "D9" }] }]), null);
  }
});

test("combined period and transit evidence shares the engine instant, including between clock ticks", () => {
  const received = new Date("2026-12-26T00:00:00.574Z");
  for (const { birth, chart } of cases) {
    for (const select of [calculateOwnerSource, calculateCustomerSource]) {
      const source = select(chart, "Current transits, Vimshottari and Yogini", birth, received);
      assert.ok(validReadingSource(source) && source.transit?.kind === "moment");
      assert.equal(source.asOf, received.toISOString());
      assert.equal(source.transit.at, "2026-12-26T00:00:00.000Z");
      assert.deepEqual(source.dashas.map(d => d.at), [source.transit.at, source.transit.at]);
    }
  }
});

test("one basis survives repeated citations without losing the row or its claim number", () => {
  const { archive, chart, turn, input, key } = selected(1);
  const read = (text: string) => parseClaims({ claims: [
    { text, ids: [key("D1-Mercury"), key("D4-Mercury")] },
    { text: "Discuss who will handle the lease.", ids: [key("D4-Mercury")] },
    { text: "Set a review point.", ids: [key("yogini-Antardasha")] },
  ] }, input.binding, input.labels);
  for (const text of ["These are independent confirmations.", "Both indicators agree.", "Это независимые подтверждения.",
    "These are two independent factors.", "Это независимые факторы.", "Both indicators point in the same direction.",
    "Оба показателя указывают на одно и то же."])
    assert.throws(() => read(text), /evidence count/);
  for (const text of ["Both indicators point in opposite directions.", "Оба показателя указывают на разные обстоятельства."])
    assert.doesNotThrow(() => read(text));
  const saved = { ...turn, ...read("Decide independently how to divide the costs.") };
  const audit = readingAudit(JSON.parse(JSON.stringify(saved)), chart);
  assert.ok(audit?.format === 2 && audit.claims);
  const review = reviewFactors(audit, audit.claims);
  assert.deepEqual(review.repeated.map(group => group.map(r => [r.id, r.claims])),
    [[["D1-Mercury", [1]], ["D4-Mercury", [1, 2]]]]);
  assert.equal(audit.claims[2].sources[0].id, "yogini-Antardasha");
  for (const r of [...review.roles, ...review.repeated.flat(), ...review.dignities.flatMap(d => d.rows),
    ...review.periods.flatMap(p => [p.vim, p.yog])]) assert.ok(key(r.id));
  const missing = structuredClone(archive);
  missing.selection!.roles.forEach(r => { r.planet = null; });
  assert.deepEqual(reviewFactors(missing, []).roles[0].karakas, []);
  assert.doesNotMatch(JSON.stringify(visibleReadingTurns([saved])), /"group"|"factorMethod"|"selection"|"claims"/);
});

test("only matching levels and instants are comparable, including true subperiod matches", () => {
  for (const [index, day, lord] of [[0, "2028-08-01", "Mercury"], [1, "2026-03-01", "Saturn"]] as const) {
    const { archive } = selected(index, "Current Vimshottari and Yogini", day);
    const review = reviewFactors(archive, []);
    assert.deepEqual(review.periods.map(p => p.same), [false, true]);
    assert.equal(review.periods[1].vim.lord, lord);
    assert.equal(review.periods[1].yog.lord, lord);
    archive.dashas[1].at = new Date(Date.parse(archive.dashas[1].at) + 1).toISOString();
    assert.deepEqual(reviewFactors(archive, []).periods, []);
  }
  const work = reviewFactors(selected(0, "How should I approach my work?").archive, []);
  assert.deepEqual(work, { repeated: [], roles: [], periods: [], dignities: [] });
});

test("yearly node pairs share one event only at the same time and for the same event type", () => {
  const { archive } = selected(1, "Rahu and Ketu transits in 2027");
  const g = factorGroups(archive);
  assert.ok(g.has("transit-event-1"));
  assert.equal(g.get("transit-event-1"), g.get("transit-event-2"));
  assert.notEqual(g.get("transit-event-1"), g.get("transit-event-3"));
  assert.ok(archive.transit?.kind === "year");
  archive.transit.events[1].kind = "ingress";
  assert.notEqual(g.get("transit-event-1"), factorGroups(archive).get("transit-event-2"));
});

test("reject crossed division references, unknown grouping rules and retrofitted receipts", () => {
  const { chart, source, turn, input, key } = selected(1);
  const facts = structuredClone(chart.facts);
  Object.assign(facts.vargas.D4![1], { basisRef: "natal/Ketu" });
  assert.equal(archivedReading(facts, source), null);
  assert.equal(validReadingSource({ ...source, selection: { ...source.selection, factorMethod: "other" } }), false);
  const legacy = structuredClone(turn);
  delete legacy.source.selection!.factorMethod;
  const old = ownerReadingEvidence(archivedReading(chart.facts, legacy.source)!, legacy, chart.digest);
  assert.equal(old.evidence.charts[0].placements[0].group, undefined);
  const record = parseClaims({ claims: [{ text: "Allow for additional costs.", ids: [key("D2-Moon")] }] }, input.binding, input.labels);
  assert.equal(readingAudit({ ...legacy, ...record }, chart), null);
  const historic = parseClaims({ claims: [{ text: "Consider the practical details.", ids: [old.evidence.charts[0].placements[0].id] }] }, old.binding, old.labels);
  assert.ok(readingAudit({ ...legacy, ...historic }, chart));
  assert.equal(readingAudit({ ...turn, ...historic }, chart), null);
});
