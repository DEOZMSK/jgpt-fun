import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { dashaChildren } from "./astrology/dasha";
import { calculateAstrology } from "./astrology/engine-core";
import { askForInterpretation, interpretationEvidence } from "./chat-interpretation";
import { parseReadingRequest, readingContext, readingRequestState, visibleReadingTurns, withinHistoryWindow, type StoredReadingTurn } from "./chat-thread";

const fixture = JSON.parse(readFileSync("tests/global-baseline.json", "utf8")).cases[0].input;
const result = calculateAstrology(fixture);
const stored = {
  version: result.version,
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

test("uses real D1 and D9 facts and follows an exact Vimshottari boundary", () => {
  const major = stored.vimshottari.periods[1];
  const children = dashaChildren(major);
  const evidence = interpretationEvidence(stored, new Date(children[1].start));
  assert.equal(evidence.D1.length, 10);
  assert.equal(evidence.D9.length, 10);
  assert.equal(evidence.D1.find((fact) => fact.planet === "Moon")?.nakshatra, result.planets.find((planet) => planet.name === "Moon")?.nakshatra);
  assert.equal(evidence.D9.find((fact) => fact.planet === "Jupiter")?.house, result.facts.vargas.D9.find((fact) => fact.name === "Jupiter")?.house);
  assert.deepEqual(evidence.currentVimshottari, [
    { id: "Mahadasha", lord: major.lord, startsOnUtc: major.start.slice(0, 10), endsOnUtc: major.end.slice(0, 10) },
    { id: "Antardasha", lord: children[1].lord, startsOnUtc: children[1].start.slice(0, 10), endsOnUtc: children[1].end.slice(0, 10) },
  ]);
  assert.deepEqual(interpretationEvidence(stored, new Date(stored.vimshottari.periods.at(-1)!.end)).currentVimshottari, []);
});

test("rejects untrusted periods, missing facts and client attempts to supply chat data", () => {
  const asOf = new Date("2026-12-05T00:00:00Z");
  assert.throws(() => interpretationEvidence({ ...stored, natal: stored.natal.slice(1) }, asOf));
  assert.throws(() => interpretationEvidence({
    ...stored, vimshottari: { periods: [{ ...stored.vimshottari.periods[0], lord: "Untrusted text" }] },
  }, asOf));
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
  const anniversary = Date.parse("2027-12-05T00:00:00.000Z");
  assert.equal(withinHistoryWindow(sampleTurn.at, anniversary - 1), true);
  assert.equal(withinHistoryWindow(sampleTurn.at, anniversary), false);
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
  const evidence = interpretationEvidence(stored, new Date("2026-12-05T00:00:00Z"));
  const question = "What does my Moon placement suggest?";
  const previousTurns = readingContext([sampleTurn], chartKey);
  const reading = await askForInterpretation("test-key", question, evidence, previousTurns, async (url, payload) => {
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(payload?.redirect, "error");
    const body = JSON.parse(String(payload?.body));
    assert.equal(body.store, false);
    assert.equal(body.max_output_tokens, 650);
    assert.equal(body.tools, undefined);
    assert.deepEqual(body.text.format.schema.properties.references.items.enum,
      [...evidence.D1, ...evidence.D9, ...evidence.currentVimshottari].map((fact) => fact.id));
    assert.deepEqual(JSON.parse(body.input), { question, previousTurns, chartFacts: evidence });
    for (const sensitive of [stored.birth.utc, stored.birth.place, stored.accountId, chartKey, firstId, '"birthBalance"', '"latitude"', '"longitude"']) {
      assert.ok(!body.input.includes(sensitive));
    }
    return mockResponse("A test interpretation.", ["D1-Moon", "D1-Moon"]);
  });
  const moon = evidence.D1.find((fact) => fact.id === "D1-Moon")!;
  assert.deepEqual(reading, { answer: "A test interpretation.", basis: [`D1 · Moon in ${moon.sign}, house ${moon.house}`] });
});

test("rejects unknown evidence references and incomplete provider output", async () => {
  const evidence = interpretationEvidence(stored, new Date("2026-12-05T00:00:00Z"));
  await assert.rejects(askForInterpretation("test-key", "Question", evidence, [], async () =>
    mockResponse("Unusable interpretation.", ["D10-Mars"])), /Unknown reading reference/);
  await assert.rejects(askForInterpretation("test-key", "Question", evidence, [], async () =>
    Response.json({ status: "incomplete" })), /No complete reading/);
  await assert.rejects(askForInterpretation("test-key", "Question", evidence, [], async () =>
    Response.json({ error: { code: "insufficient_quota", message: "private provider text" } }, { status: 429 })), {
    status: 429, category: "insufficient_quota", message: "Reading provider unavailable",
  });
});
