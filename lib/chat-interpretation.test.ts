import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { VARGAS } from "./astrology/contracts";
import { dashaChildren } from "./astrology/dasha";
import { calculateAstrology } from "./astrology/engine-core";
import { sadeSatiIntervals } from "./astrology/sade-sati";
import { calculateSaturnTransits } from "./astrology/saturn-transit-core";
import { calculateTransit } from "./astrology/transit-core";
import { calculateYearTransits } from "./astrology/year-transit-core";
import { askForInterpretation, interpretationEvidence } from "./chat-interpretation";
import { readingAudit } from "./chat-reading-audit";
import { compareModels, matchesComparison, parseComparison, type Comparison } from "./model-comparison";
import { calculateChatReadingFacts, calculateReadingSource } from "./chat-reading-calculation";
import { planReading } from "./chat-reading-plan";
import { validReadingSource } from "./chat-reading-source";
import { parseReadingRequest, readingContext, readingRequestState, visibleReadingTurns, withinHistoryWindow, type StoredReadingTurn } from "./chat-thread";

const fixture = JSON.parse(readFileSync("tests/global-baseline.json", "utf8")).cases[0].input;
const result = calculateAstrology(fixture);
const stored = {
  version: result.version,
  engineVersion: result.engineVersion,
  natal: result.facts.natal,
  navamsha: result.facts.vargas.D9,
  vimshottari: result.dashas.vimshottari,
  birth: result.birth,
  accountId: "private-test-identity",
};
const firstId = "22222222-1111-4444-8888-111111111111";
const secondId = "22222222-1111-4444-8888-222222222222";
const chartKey = "a".repeat(64);
const sampleTurn: StoredReadingTurn = {
  id: firstId, at: "2026-12-05T00:00:00.000Z", question: "What does D9 suggest?",
  answer: "Consider your strengths first.", basis: [], chartKey,
};
const birth = { ...result.birth, placeId: null };
const chart = { facts: calculateChatReadingFacts(birth), digest: "b".repeat(64) };
const now = new Date("2026-12-05T00:00:00Z");

function select(question: string, at = now, calculation: { facts: unknown; digest: string } = chart) {
  const plan = planReading(question, at, birth.timezone);
  const source = calculateReadingSource(calculation, plan, birth, at);
  assert.ok(validReadingSource(source));
  const turn = { ...sampleTurn, question, at: at.toISOString(), source };
  const audit = readingAudit(turn, calculation);
  assert.ok(audit?.format === 2);
  return { source, turn, audit, input: interpretationEvidence(audit) };
}

test("selects each supported varga and passes only the selected workshop calculations", () => {
  for (const varga of VARGAS) {
    const { audit, input } = select(`What house is Jupiter in on my ${varga}?`);
    assert.deepEqual(input.evidence.charts.map(c => c.varga), varga === "D1" ? ["D1"] : ["D1", varga]);
    assert.deepEqual(audit.charts.at(-1)?.rows, varga === "D1" ? result.facts.natal : result.facts.vargas[varga]);
    assert.equal(input.evidence.dashas.length, 0);
    assert.equal(input.evidence.transits, undefined);
  }
  assert.deepEqual(planReading("Что по карьере?", now, birth.timezone).charts, ["D1", "D10"]);
  assert.deepEqual(planReading("Compare D9 and D60", now, birth.timezone).charts, ["D1", "D9", "D60"]);
  const excess = planReading("Show D2, D3, D4, D5, D6 and D81", now, birth.timezone);
  assert.equal(excess.charts.length, 5);
  assert.match(excess.notices.join(" "), /D81.*four divisional/u);
  const manyUnknown = select(Array.from({ length: 40 }, (_, i) => `D${70 + i}`).join(" "));
  assert.equal(manyUnknown.audit.charts.length, 1);
  assert.equal(manyUnknown.audit.notices.length, 1);
});

test("selects the exact Vimshottari and Yogini branches at a deep boundary", () => {
  for (const system of ["vimshottari", "yogini"] as const) {
    const major = result.dashas[system].periods[1];
    const minor = dashaChildren(major)[1];
    const child = dashaChildren(minor)[1];
    const leaf = dashaChildren(child)[1];
    const { audit, input } = select(`Show my ${system} Sukshmadasha`, new Date(leaf.start));
    assert.deepEqual(audit.dashas[0].periods, [major, minor, child, leaf]);
    assert.equal(input.evidence.dashas[0].periods[3].startUtc, leaf.start);
    assert.equal(input.evidence.dashas[0].periods[3].endUtc, leaf.end);
    const beforeTimeline = new Date(Date.parse(result.dashas[system].periods[0].start) - 1);
    assert.deepEqual(select(`Show my ${system} dasha`, beforeTimeline).audit.dashas[0].periods, []);
  }
  assert.equal(select("Compare Vimshottari and Yogini").audit.dashas.length, 2);
});

test("selects a dated geocentric transit and preserves both natal house references", () => {
  const { audit, input, source } = select("On 2027-03-20 12:15 UTC, give Jupiter’s signs in my D10 and D60, the active Yogini Sukshmadasha lord, and transiting Jupiter’s sidereal sign.");
  assert.ok(audit.transit?.kind === "moment");
  assert.deepEqual(audit.charts.map(chart => chart.varga), ["D1", "D10", "D60"]);
  assert.equal(audit.dashas[0]?.system, "yogini");
  assert.equal(audit.dashas[0]?.periods.length, 4);
  const expected = calculateTransit({ date: "2027-03-20", time: "12:15:00",
    timezone: "Etc/UTC", utcOffsetMinutes: 0, latitude: birth.latitude, longitude: birth.longitude, place: birth.place, nodes: birth.nodes });
  assert.equal(audit.transit.at, expected.instant.utc);
  assert.deepEqual(audit.transit.positions.map(p => [p.planet, p.degree]), expected.planets.map(p => [p.name, p.degree]));
  assert.equal(input.evidence.transits?.kind, "moment");
  const followUp = planReading("А на 20 марта 2027?", now, birth.timezone, source);
  assert.deepEqual(followUp.charts, ["D1", "D10", "D60"]);
  assert.equal(followUp.mode, "moment");
  assert.equal(followUp.date?.at.toFormat("yyyy-MM-dd HH:mm"), "2027-03-20 12:00");
  assert.equal(planReading("Где сейчас Сатурн?", now, birth.timezone).mode, "moment");
  assert.equal(planReading("Transit on 2027-11-07 01:30", now, "America/New_York").date, null);
  assert.equal(planReading("Transit on 2027-02-30", now, birth.timezone).date, null);
});

test("checks the evidence for undated, ambiguous, combined and unsupported requests", () => {
  const current = select("Show transiting Jupiter");
  assert.ok(current.audit.transit?.kind === "moment");
  assert.equal(Date.parse(current.audit.transit.at), +now);
  const ambiguous = select("Show Jupiter transit and Yogini on 2027-11-07 01:30 America/New_York");
  assert.equal(ambiguous.input.evidence.transits, undefined);
  assert.deepEqual(ambiguous.input.evidence.dashas, []);
  assert.match(ambiguous.input.evidence.notices.join(" "), /UTC offset/);
  const both = select("Compare my Vimshottari and Yogini on 2027-03-20 12:00 UTC");
  assert.deepEqual(both.input.evidence.dashas.map(d => d.system), ["vimshottari", "yogini"]);
  for (const d of both.input.evidence.dashas) {
    assert.equal(d.atUtc, "2027-03-20T12:00:00.000Z");
    assert.ok(d.periods.length > 0);
  }
  const missing = select("Show Chara dasha and D81");
  assert.deepEqual(missing.input.evidence.dashas, []);
  assert.deepEqual(missing.audit.charts.map(c => c.varga), ["D1"]);
  assert.match(missing.input.evidence.notices.join(" "), /D81.*unavailable/);
});

test("archives the workshop's filtered annual events and Sade Sati intervals", () => {
  const year = calculateYearTransits({ year: 2027, timezone: birth.timezone, nodes: birth.nodes });
  const annual = select("When does Jupiter enter a sign in 2027?").audit.transit;
  assert.ok(annual?.kind === "year");
  assert.deepEqual(annual.events.map(e => e.at), year.events.filter(e => e.planet === "Jupiter" && e.kind === "ingress").map(e => e.at.utc));
  const moon = select("Moon ingress in 2027").audit.transit;
  assert.ok(moon?.kind === "year");
  assert.equal(moon.events.length, 32);
  assert.ok(moon.matched > moon.events.length);
  const sade = select("Когда Саде-Сати в 2027?").audit.transit;
  assert.ok(sade?.kind === "sade-sati");
  const saturn = calculateSaturnTransits({ fromYear: 2019, toYear: 2035, timezone: birth.timezone });
  const expected = sadeSatiIntervals(saturn, result.facts.natal.find(p => p.name === "Moon")!.longitude);
  assert.deepEqual(sade.intervals.map(i => [i.start, i.end]), expected.map(i => [i.start.utc, i.end.utc]));
});

test("rejects untrusted periods, missing facts and client attempts to supply chat data", () => {
  assert.throws(() => select("D9", now, { ...chart, facts: { ...chart.facts, natal: stored.natal.slice(1) } }));
  assert.throws(() => select("Vimshottari", now, { ...chart, facts: {
    ...chart.facts, dashas: { ...chart.facts.dashas, vimshottari: { ...stored.vimshottari,
      periods: [{ ...stored.vimshottari.periods[0], lord: "Untrusted text" }] } },
  } }));
  const draft = { id: firstId, previousTurnId: null, question: "  What does my D9 suggest?  " };
  assert.equal(parseReadingRequest(draft)?.question, "What does my D9 suggest?");
  assert.equal(parseReadingRequest({ ...draft, question: "x".repeat(501) }), null);
  assert.equal(parseReadingRequest({ ...draft, accountId: "other" }), null);
  assert.equal(parseReadingRequest({ ...draft, previousTurnId: "../../another-account" }), null);
  assert.equal(parseReadingRequest({ ...draft, previousTurns: [{ answer: "Invented." }] }), null);
});

test("guards concurrent tabs and accepts a retry of a previously saved turn", () => {
  const followUp = parseReadingRequest({ id: secondId, previousTurnId: firstId, question: "Which strength?" })!;
  const retry = parseReadingRequest({ id: firstId, previousTurnId: null, question: sampleTurn.question })!;
  assert.equal(readingRequestState([sampleTurn], followUp), "new");
  assert.equal(readingRequestState([sampleTurn], { ...followUp, previousTurnId: null }), "stale");
  assert.equal(readingRequestState([sampleTurn], retry), "replay");
  assert.equal(readingRequestState([sampleTurn], { ...retry, question: "Different question" }), "invalid");
});

test("uses only three bounded turns for the same chart and hides storage identifiers", () => {
  const turns = ["First", "Second", "Third", "Fourth"].map((question) =>
    ({ ...sampleTurn, question, answer: "x".repeat(1800) }));
  const context = readingContext([...turns, { ...sampleTurn, chartKey: "b".repeat(64) }], chartKey);
  assert.deepEqual(context.map((turn) => turn.question), ["Second", "Third", "Fourth"]);
  assert.ok(context.every((turn) => turn.answer.length === 1600 && Object.keys(turn).length === 2));
  assert.equal("chartKey" in visibleReadingTurns([sampleTurn])[0], false);
  assert.equal("source" in visibleReadingTurns([{ ...sampleTurn, source: {
    asOf: sampleTurn.at, digest: "b".repeat(64), periods: [],
  } }])[0], false);
  const anniversary = Date.parse("2027-12-05T00:00:00.000Z");
  assert.equal(withinHistoryWindow(sampleTurn.at, anniversary - 1), true);
  assert.equal(withinHistoryWindow(sampleTurn.at, anniversary), false);
});

test("audits the immutable chart and exact period selected before an answer crosses a boundary", () => {
  const period = dashaChildren(stored.vimshottari.periods[1])[0];
  const asOf = new Date(Date.parse(period.end) - 1);
  const old = select("D9 and Vimshottari", asOf);
  const turn = { ...old.turn, at: period.end };
  const audit = readingAudit(turn, chart);
  assert.ok(audit?.format === 2);
  assert.deepEqual(audit.charts[0].rows, result.facts.natal);
  assert.deepEqual(audit.charts[1].rows, result.facts.vargas.D9);
  assert.equal(audit.dashas[0].periods[1].end, period.end);
  assert.equal(old.input.evidence.dashas[0].periods[1].endUtc, period.end);
  assert.equal(readingAudit(turn, { ...chart, digest: "c".repeat(64) }), null);
  const bad = { ...turn.source.dashas[0], at: period.end };
  assert.equal(readingAudit({ ...turn, source: { ...turn.source, dashas: [bad] } }, chart), null);
});

test("can inspect a legacy answer without assigning it an invented period selection", () => {
  const chart = { facts: stored, digest: "b".repeat(64) };
  const audit = readingAudit(sampleTurn, chart);
  assert.ok(audit?.format === 1);
  assert.deepEqual(audit.mahadashas, stored.vimshottari.periods);
  assert.equal(audit.source, null);
  assert.equal(readingAudit(sampleTurn, { ...chart, facts: { ...stored, natal: [] } }), null);
});

function mockResponse(answer: string, references: string[]) {
  return Response.json({
    status: "completed",
    output: [{ type: "message", role: "assistant", content: [{
      type: "output_text", text: JSON.stringify({ answer, references }),
    }] }],
  });
}

test("sends only question, limited context and evidence, then resolves citations server-side", async () => {
  const { input } = select("D10 and transits on 2027-03-20");
  const { evidence, labels } = input;
  const question = "What does my Moon placement suggest?";
  const previousTurns = readingContext([sampleTurn], chartKey);
  const reading = await askForInterpretation("test-key", question, input, previousTurns, async (url, payload) => {
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(payload?.redirect, "error");
    const body = JSON.parse(String(payload?.body));
    assert.equal(body.store, false);
    assert.equal(body.max_output_tokens, 650);
    assert.equal(body.tools, undefined);
    assert.deepEqual(body.text.format.schema.properties.references.items.enum, [...labels.keys()]);
    assert.deepEqual(JSON.parse(body.input), JSON.parse(JSON.stringify({ question, previousTurns, chartFacts: evidence })));
    for (const sensitive of [stored.birth.utc, stored.birth.place, stored.accountId, chartKey, firstId,
      '"birthBalance"', '"latitude"', '"longitude"', '"timezone"', '"digest"', '"timeline"']) {
      assert.ok(!body.input.includes(sensitive));
    }
    return mockResponse("A test interpretation.", ["D10-Moon", "transit-Mars", "D10-Moon"]);
  });
  assert.deepEqual(reading, { answer: "A test interpretation.", basis: [labels.get("D10-Moon"), labels.get("transit-Mars")] });
});

test("compares the same archived evidence and prompt, varying only the model", async () => {
  const { input } = select("Show D10, Vimshottari and Yogini");
  const question = "Compare the two periods";
  const calls: Record<string, unknown>[] = [];
  const pair = await compareModels("test-key", question, input, async (_url, options) => {
    const body = JSON.parse(String(options?.body));
    calls.push(body);
    return Response.json({ ...await mockResponse("Answer", ["D10-Moon"]).json(),
      model: body.model, service_tier: "default", usage: { input_tokens: 1200,
        input_tokens_details: { cached_tokens: 0 }, output_tokens: 320 } });
  });
  assert.deepEqual(calls.map(c => c.model), ["gpt-5.4-mini-2026-03-17", "gpt-6.3-astra"]);
  assert.deepEqual({ ...calls[0], model: null }, { ...calls[1], model: null });
  assert.deepEqual(JSON.parse(String(calls[0].input)), JSON.parse(JSON.stringify({
    question, previousTurns: [], chartFacts: input.evidence,
  })));
  assert.equal(calls[0].store, false);
  assert.equal(calls[0].max_output_tokens, 2048);
  assert.deepEqual(calls[1].reasoning, { effort: "low" });
  assert.ok(pair.every(row => row.usage.saved && row.usage.rate && row.basis[0] === input.labels.get("D10-Moon")));
});

test("a denied model never triggers fallback or destroys the other answer", async () => {
  const { input } = select("D10");
  let calls = 0;
  const rows = await compareModels("test-key", "D10", input, async (_url, options) => {
    calls++;
    return JSON.parse(String(options?.body)).model === "gpt-6.3-astra"
      ? Response.json({ error: { code: "model_not_found", message: "sensitive" } }, { status: 404 })
      : mockResponse("Answer", ["D10-Moon"]);
  });
  assert.equal(calls, 2);
  assert.equal(rows[0].answer, "Answer");
  assert.equal(rows[1].answer, null);
  assert.equal(rows[1].usage.rate, null);
  assert.match(rows[1].error!, /недоступна/);
  assert.ok(!JSON.stringify(rows).includes("sensitive"));
});

test("comparison input excludes model, identity, arbitrary facts and ambiguous replays", () => {
  for (const bad of [{ question: "q", model: "other" }, { turnId: firstId, question: "q" },
    { account: "mine" }, { facts: [] }, { question: " " }, { question: "q".repeat(501) }, { turnId: "../" }]) {
    assert.equal(parseComparison(bad), null);
  }
  const run: Comparison = { question: "q", turnId: firstId, at: now.toISOString(),
    asOf: now.toISOString(), sections: [], notices: [], results: [] };
  assert.ok(matchesComparison(run, parseComparison({ turnId: firstId })!));
  assert.ok(!matchesComparison(run, { question: "q" }));
  assert.ok(matchesComparison({ ...run, turnId: null }, parseComparison({ question: " q " })!));
});

test("meters successful and incomplete provider responses without leaking usage to chat", async () => {
  const { input } = select("D10");
  const response = { ...await mockResponse("Answer", []).json(), model: "gpt-5.4-mini-2026-03-17",
    service_tier: "default", usage: { input_tokens: 2134, input_tokens_details: { cached_tokens: 1024 }, output_tokens: 210 } };
  const samples: unknown[] = [];
  const run = (status: string) => askForInterpretation("test-key", "D10", input, [],
    async () => Response.json({ ...response, status }), sample => samples.push(sample.tokens));
  assert.deepEqual(await run("completed"), { answer: "Answer", basis: [] });
  await assert.rejects(run("incomplete"));
  assert.deepEqual(samples, Array(2).fill({ input: 2134, cached: 1024, output: 210 }));
});

test("rejects unknown evidence references and incomplete provider output", async () => {
  const { input } = select("Question");
  await assert.rejects(askForInterpretation("test-key", "Question", input, [], async () =>
    mockResponse("Unusable interpretation.", ["D10-Mars"])), /Unknown reading reference/);
  await assert.rejects(askForInterpretation("test-key", "Question", input, [], async () =>
    Response.json({ status: "incomplete" })), /No complete reading/);
  await assert.rejects(askForInterpretation("test-key", "Question", input, [], async () =>
    Response.json({ error: { code: "insufficient_quota", message: "private provider text" } }, { status: 429 })), {
    status: 429, category: "insufficient_quota", message: "Reading provider unavailable",
  });
});
