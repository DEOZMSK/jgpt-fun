import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { normalizeBirthInput } from "./astrology/contracts";
import { askForInterpretation, interpretationEvidence, ownerReadingEvidence, readingPayload } from "./chat-interpretation";
import { readingAudit } from "./chat-reading-audit";
import { calculateChatReadingFacts, calculateReadingSource } from "./chat-reading-calculation";
import { planReading } from "./chat-reading-plan";
import { archivedReading, validReadingSource } from "./chat-reading-source";
import { chatReadingFingerprint } from "./chat-reading-storage";
import { isReadingTurn, readingContext, visibleReadingTurns, type StoredReadingTurn } from "./chat-thread";
import { parseClaims } from "./reading-claims";

const move = "I can run a team abroad, but my husband would stay behind and we'd have two households to pay for. How should I weigh this offer right now?";
const selection = "D2 D4 D9 D10 Vimshottari Yogini and transits";
const early = "2026-12-26T00:00:00.000Z", late = "2027-06-26T00:00:00.000Z";
const inputs = [
  { date: "1980-02-29", time: "03:14:15", timezone: "Australia/Sydney", latitude: -33.86, longitude: 151.21, nodes: "mean" },
  { date: "1996-09-18", time: "14:50:00", timezone: "Asia/Kolkata", latitude: 28.61, longitude: 77.21, nodes: "true" },
].map(profile => {
  const birth = { ...normalizeBirthInput({ ...profile, accuracy: "exact", place: "Synthetic" }), placeId: null };
  const facts = calculateChatReadingFacts(birth);
  const digest = createHash("sha256").update(JSON.stringify(facts)).digest("hex");
  return { birth, chart: { facts, digest }, chartKey: chatReadingFingerprint(birth) };
});

// Keep the calculation plan separate from the user's words. Tool selection is tested elsewhere.
function sample(index = 0, at = early, tools = selection, question = move) {
  const { birth, chart, chartKey } = inputs[index];
  const now = new Date(at);
  const source = calculateReadingSource(chart, planReading(tools, now, birth.timezone), birth, now);
  assert.ok(validReadingSource(source));
  const archive = archivedReading(chart.facts, source);
  assert.ok(archive);
  const turn = { id: "22222222-1111-4444-8888-111111111111", at, question, chartKey, source };
  const input = ownerReadingEvidence(archive, turn, chart.digest);
  function key(id: string) {
    const pair = [...input.binding.aliases].find(([, raw]) => id === raw);
    assert.ok(pair, id);
    return pair[0];
  }
  const parse = (value: unknown) => parseClaims(value, input.binding, input.labels);
  return { input, archive, chart, turn, key, parse };
}
type Sample = ReturnType<typeof sample>;
const draft = ({ key }: Sample) => ({ claims: [
  { text: "Consider the work opportunity alongside the cost of maintaining a home.", ids: [key("D10-Moon"), key("D4-Lagna")] },
  { text: "Agree on a review point before leaving.", ids: [key("vimshottari-Antardasha"), key("transit-Jupiter")] },
  { text: "Try a temporary assignment before making a lasting commitment.", ids: [key("D4-Lagna")] },
] });
const response = (raw: unknown) => Response.json({ status: "completed", output: [
  { type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(raw) }] },
] });

test("relocation: controller request, per-claim citations, private receipt and immutable replay on both charts and dates", async () => {
  const calculations = new Set<string>();
  for (const index of [0, 1]) for (const date of [early, late]) {
    const s = sample(index, date), raw = draft(s);
    const { input, turn, archive, chart } = s;
    const answer = await askForInterpretation("test", move, input, [], async (_, init) => {
      const body = JSON.parse(String(init?.body));
      const client = JSON.parse(readingPayload(move, interpretationEvidence(archive), []));
      assert.equal(client.model, body.model);
      assert.equal(client.max_output_tokens, body.max_output_tokens);
      assert.deepEqual(client.text.format.schema.required, ["answer", "references"]);
      assert.deepEqual(body.text.format.schema.required, ["claims"]);
      assert.deepEqual(body.text.format.schema.properties.claims.items.properties.ids.items.enum, [...input.labels.keys()]);
      for (const value of [turn.chartKey, turn.id, chart.digest, input.binding.calculation, "D1-Moon", "latitude", "Nakta", "Yamaya"])
        assert.equal(JSON.stringify(body).includes(value), false);
      return response(raw);
    });
    const stored: StoredReadingTurn = JSON.parse(JSON.stringify({ ...turn, ...answer }));
    assert.ok(isReadingTurn(stored) && stored.trace);
    calculations.add(stored.trace.calculation);
    assert.equal(stored.basis.length, 4);
    const audit = readingAudit(stored, chart);
    assert.ok(audit?.format === 2 && audit.claims);
    assert.equal(audit.claims.map(c => c.text).join("\n\n"), stored.answer);
    assert.deepEqual(audit.claims.map(c => c.sources.map(f => f.id)), [
      ["D10-Moon", "D4-Lagna"], ["vimshottari-Antardasha", "transit-Jupiter"], ["D4-Lagna"],
    ]);
    assert.equal(audit.claims[1].sources[0].label.includes(archive.dashas[0].periods[1].end), true);
    assert.ok(audit.claims[1].sources[1].label.includes(date));
    assert.deepEqual(Object.keys(visibleReadingTurns([stored])[0]).sort(), ["answer", "at", "basis", "id", "question"]);
    assert.deepEqual(readingContext([stored], turn.chartKey), [{ question: move, answer: stored.answer }]);
    assert.deepEqual(readingContext([stored], inputs[1 - index].chartKey), []);
    assert.ok(Buffer.byteLength(JSON.stringify(stored)) < 32768);
  }
  assert.equal(calculations.size, 4);
});

test("rejects swapped drafts and receipts even with the same question, turn ID and matching local row names", () => {
  const a = sample(), raw = draft(a), saved = a.parse(raw);
  for (const b of [sample(1), sample(0, late), sample(0, early, selection, "Another question")]) {
    assert.throws(() => b.parse(raw));
    assert.throws(() => a.parse(draft(b)));
    assert.equal(readingAudit({ ...b.turn, ...saved }, b.chart), null);
  }
  const other = ownerReadingEvidence(a.archive, { ...a.turn, id: "22222222-1111-4444-8888-222222222222" }, a.chart.digest);
  assert.equal(other.binding.calculation, a.input.binding.calculation);
  assert.throws(() => parseClaims(raw, other.binding, other.labels));
  assert.throws(() => readingPayload("Changed question", a.input, []));
});

test("detects changes in the words, question, fact assignment, version, method, selected instant and period", () => {
  const s = sample(), { turn, chart, archive } = s;
  const saved = { ...turn, ...s.parse(draft(s)) };
  for (const change of [
    { question: "New" }, { answer: saved.answer + " Changed." }, { basis: [...saved.basis].reverse() },
    { trace: { ...saved.trace, refs: [...saved.trace.refs].reverse() } }, { chartKey: inputs[1].chartKey },
    { source: { ...turn.source, asOf: "2026-12-25T23:59:59.999Z" } }, { source: undefined },
  ]) assert.equal(readingAudit({ ...saved, ...change }, chart), null);
  for (const facts of [{ ...chart.facts, engineVersion: "other" }, { ...chart.facts, version: "other" },
    { ...chart.facts, natal: chart.facts.natal.map(row => ({ ...row, method: "other" })) }])
    assert.equal(readingAudit(saved, { ...chart, facts }), null);
  const transit = turn.source.transit;
  assert.ok(transit?.kind === "moment");
  assert.equal(readingAudit({ ...saved, source: { ...turn.source, transit: { ...transit, at: late } } }, chart), null);
  const changed = structuredClone(archive);
  const p = changed.dashas[0].periods[1];
  Object.assign(p, { lord: p.lord === "Sun" ? "Moon" : "Sun" });
  assert.throws(() => ownerReadingEvidence(changed, turn, chart.digest), /branch/);
  const historic = readingAudit({ ...saved, trace: undefined }, chart);
  assert.ok(historic?.format === 2 && historic.claims === null);
});

test("a dasha boundary switches the receipt at the first millisecond of the new period", () => {
  for (const system of ["vimshottari", "yogini"]) {
    const end = sample(0, early, system).archive.dashas[0].periods[1].end;
    const before = sample(0, new Date(Date.parse(end) - 1).toISOString(), system), after = sample(0, end, system);
    const raw = { claims: [{ text: "Check how much flexibility the offer allows.", ids: [before.key(system + "-Antardasha")] }] };
    assert.ok(before.parse(raw));
    assert.throws(() => after.parse(raw));
    assert.equal(after.archive.dashas[0].periods[1].start, end);
  }
});

test("only supplied event rows and Sade Sati intervals are addressable, even when coverage is clipped", () => {
  for (const [query, id] of [["Moon ingress in 2027", "transit-event-32"], ["Sade Sati in 2027", "sade-sati-1"]]) {
    const s = sample(0, early, query, query);
    const answer = s.parse({ claims: [{ text: "Leave room to adjust the arrangement.", ids: [s.key(id)] }] });
    const audit = readingAudit({ ...s.turn, ...answer }, s.chart);
    assert.ok(audit?.format === 2 && audit.claims);
    assert.equal(audit.claims[0].sources[0].id, id);
    assert.throws(() => s.key("transit-event-33"));
  }
});

test("no detached answer, duplicate votes, hidden technical claims, unsupported workshop tools or silent fallback", async () => {
  const s = sample(), one = draft(s).claims[0];
  for (const v of [[], ["D1-Moon"], ["Nakta"], ["Yamaya"], [one.ids[0], one.ids[0]], [...one.ids, "other"]])
    assert.throws(() => s.parse({ claims: [{ ...one, ids: v }] }));
  for (const text of ["", "Moon in Libra", "Юпитер в ５-м доме", "In 2027", "One\nTwo", "Транзит в мае", "You are destined to leave.",
    "Try in july.", "Move right now.", "Попробуйте завтра.", "See " + one.ids[0]])
    assert.throws(() => s.parse({ claims: [{ ...one, text }] }));
  assert.throws(() => s.parse({ claims: [...draft(s).claims.slice(0, 2), { text: "One more.", ids: [s.key("D9-Venus")] }] }));
  assert.throws(() => s.parse({ claims: [one, one] }));
  assert.throws(() => s.parse({ claims: [one], conclusion: "Unsupported" }));
  assert.throws(() => s.parse({ claims: [one, ...draft(s).claims] }));
  const basic = sample(0, early, "D1");
  assert.throws(() => basic.parse(draft(s)));
  const clarification = basic.parse({ claims: [] });
  assert.equal(clarification.basis.length, 0);
  const audit = readingAudit({ ...basic.turn, ...clarification }, basic.chart);
  assert.ok(audit?.format === 2 && audit.claims?.length === 0);
  let calls = 0, meters = 0;
  await assert.rejects(() => askForInterpretation("test", move, s.input, [], async () => {
    calls++;
    return response({ answer: "Unsupported", references: [] });
  }, () => { meters++; }));
  assert.deepEqual([calls, meters], [1, 1]);
});
