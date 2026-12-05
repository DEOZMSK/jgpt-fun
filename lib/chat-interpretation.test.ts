import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { dashaChildren } from "./astrology/dasha";
import { calculateAstrology } from "./astrology/engine-core";
import { askForInterpretation, interpretationEvidence, readingQuestion } from "./chat-interpretation";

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

test("uses real D1 and D9 facts and follows an exact Vimshottari boundary", () => {
  const major = stored.vimshottari.periods[1];
  const children = dashaChildren(major);
  const evidence = interpretationEvidence(stored, new Date(children[1].start));
  assert.equal(evidence.D1.length, 10);
  assert.equal(evidence.D9.length, 10);
  assert.equal(evidence.D1.find((fact) => fact.planet === "Moon")?.nakshatra, result.planets.find((planet) => planet.name === "Moon")?.nakshatra);
  assert.equal(evidence.D9.find((fact) => fact.planet === "Jupiter")?.house, result.facts.vargas.D9.find((fact) => fact.name === "Jupiter")?.house);
  assert.deepEqual(evidence.currentVimshottari, [
    { id: "Mahadasha", lord: major.lord, endsOnUtc: major.end.slice(0, 10) },
    { id: "Antardasha", lord: children[1].lord, endsOnUtc: children[1].end.slice(0, 10) },
  ]);
  assert.deepEqual(interpretationEvidence(stored, new Date(stored.vimshottari.periods.at(-1)!.end)).currentVimshottari, []);
});

test("rejects untrusted periods, missing facts and extra request fields", () => {
  const asOf = new Date("2026-12-05T00:00:00Z");
  assert.throws(() => interpretationEvidence({ ...stored, natal: stored.natal.slice(1) }, asOf));
  assert.throws(() => interpretationEvidence({
    ...stored, vimshottari: { periods: [{ ...stored.vimshottari.periods[0], lord: "Untrusted text" }] },
  }, asOf));
  assert.equal(readingQuestion({ question: "  What does my D9 suggest?  " }), "What does my D9 suggest?");
  assert.equal(readingQuestion({ question: "x".repeat(501) }), null);
  assert.equal(readingQuestion({ question: "What is my Moon sign?", accountId: "other" }), null);
});

function mockResponse(answer: string, references: string[]) {
  return Response.json({
    status: "completed",
    output: [{ type: "message", role: "assistant", content: [{
      type: "output_text", text: JSON.stringify({ answer, references }),
    }] }],
  });
}

test("sends only question and projected evidence, then resolves citations server-side", async () => {
  const evidence = interpretationEvidence(stored, new Date("2026-12-05T00:00:00Z"));
  const question = "What does my Moon placement suggest?";
  const reading = await askForInterpretation("test-key", question, evidence, async (url, payload) => {
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(payload?.redirect, "error");
    const body = JSON.parse(String(payload?.body));
    assert.equal(body.store, false);
    assert.equal(body.max_output_tokens, 650);
    assert.equal(body.tools, undefined);
    assert.deepEqual(JSON.parse(body.input), { question, chartFacts: evidence });
    for (const sensitive of [stored.birth.utc, stored.birth.place, stored.accountId, '"birthBalance"', '"latitude"', '"longitude"']) {
      assert.ok(!body.input.includes(sensitive));
    }
    return mockResponse("A test interpretation.", ["D1-Moon", "D1-Moon"]);
  });
  const moon = evidence.D1.find((fact) => fact.id === "D1-Moon")!;
  assert.deepEqual(reading, { answer: "A test interpretation.", basis: [`D1 · Moon in ${moon.sign}, house ${moon.house}`] });
});

test("rejects unknown evidence references and incomplete provider output", async () => {
  const evidence = interpretationEvidence(stored, new Date("2026-12-05T00:00:00Z"));
  await assert.rejects(askForInterpretation("test-key", "Question", evidence, async () =>
    mockResponse("Unusable interpretation.", ["D10-Mars"])), /Unknown reading reference/);
  await assert.rejects(askForInterpretation("test-key", "Question", evidence, async () =>
    Response.json({ status: "incomplete" })), /No complete reading/);
});
