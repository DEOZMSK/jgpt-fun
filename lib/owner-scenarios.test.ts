import assert from "node:assert/strict";
import test from "node:test";
import { ownerScenarios, ownerQuality } from "./owner-scenario-storage";
import { checkedChoice, plannerPayload, scenarioEvidence, scenarios, type Choice } from "./owner-scenarios";
import { astraRate } from "./reading-usage";

const broad: Choice = { divisions: ["D2", "D4", "D9", "D10"], periods: ["vimshottari", "yogini"], transit: "now", reason: "Synthetic test" };

test("unprompted selection sees only the question and can expand the D1 baseline", () => {
  const q = scenarios[0].question;
  assert.deepEqual(JSON.parse(JSON.parse(plannerPayload(q)).input), { question: q });
  const result = scenarioEvidence(q, broad);
  assert.deepEqual(result.baseline, ["D1"]);
  assert.deepEqual(result.input.evidence.charts.map(c => c.varga), ["D1", ...broad.divisions]);
  assert.equal(result.input.labels.get("D1-Moon"), "D1 · Moon in Libra, house 7");
  for (const bad of [{ endpoint: "x" }, { divisions: ["D10", "D10"] }, { divisions: ["D99"] },
    { periods: ["invalid"] }, { transit: "30days" }, { transit: "year" }]) {
    assert.throws(() => checkedChoice({ ...broad, ...bad }, q));
  }
});

test("window includes every ingress/station and both sides of the exact Yogini change", () => {
  const result = scenarioEvidence(scenarios[4].question, { ...broad, transit: "30days" });
  const { events, dashas } = result.input.evidence;
  assert.equal(events.length, 29);
  assert.ok(events.every(e => e.atUtc >= "2027-04-14" && e.atUtc < "2027-05-14"));
  const [first, second] = dashas.filter(d => d.system === "yogini");
  assert.equal(first.periods[1].endUtc, "2027-04-23T19:07:32.685Z");
  assert.equal(first.periods[1].endUtc, second.periods[1].startUtc);
  assert.notEqual(first.periods[1].id, second.periods[1].id);
  assert.notEqual(first.periods[1].lord, second.periods[1].lord);
});

function mock(quality = false) {
  let calls = 0;
  const files = new Map<string, string>();
  const pathAt = (index: number) => quality ? "owner-trial/v3/step-" + index + ".json" :
    "owner-trial/v2/" + (index ? "step-" + index : "scenarios") + ".json";
  const io: NonNullable<Parameters<typeof ownerScenarios>[2]> = {
    read: async (index, path) => {
      if (path) assert.equal(path, pathAt(index));
      return JSON.parse(files.get(pathAt(index)) ?? "[null]")[0];
    },
    put: async (path, body, options) => {
      assert.equal(options.access, "private");
      if (files.has(path)) {
        if (options.ifMatch !== "write-" + path || JSON.parse(files.get(path)!)[0].state !== "pending") throw new Error("Conflict");
      } else {
        assert.equal(path, pathAt(files.size));
        assert.equal(options.allowOverwrite, false);
      }
      files.set(path, String(body));
      return { etag: "write-" + path } as Awaited<ReturnType<typeof io.put>>;
    },
    saveUsage: async () => {},
    send: async (_, init) => {
      calls++;
      const body = JSON.parse(String(init?.body));
      assert.equal(body.model, astraRate.model);
      assert.equal(body.store, false);
      assert.doesNotMatch(body.input, /Greenwich|latitude|accountId/);
      const input = JSON.parse(body.input);
      assert.doesNotMatch(body.input, /Sydney|Delhi|Equator|profile|required|Synthetic/);
      const answer = input.facts ? { takeaway: "Mock", nextStep: "Check this", premise: "absent",
        insights: [{ group: "D1", ids: ["D1-Moon"], meaning: "Think things over." }] } :
        input.chartFacts ? { answer: "Mock", references: ["D1-Moon"] } :
        { ...broad, transit: input.question.includes("30 days") ? "30days" : "now" };
      return Response.json({ model: body.model, service_tier: "default", status: "completed",
        usage: { input_tokens: 4000, input_tokens_details: { cached_tokens: 0 }, output_tokens: 200 },
        output: [{ type: "message", role: "assistant", content: [{ type: "output_text", text: JSON.stringify(answer) }] }] });
    },
  };
  return { io, calls: () => calls, run: (action: number | "review") => (quality ? ownerQuality : ownerScenarios)(action, "mock", io) };
}

test("quality series has independent receipts, caps, audit holds and replay protection", async () => {
  const { run, calls } = mock(true);
  assert.equal((await run("review")).budget, 1_640_000_000);
  await assert.rejects(run(1));
  for (let i = 0; i < 14; i++) {
    await Promise.allSettled([run(i), run(i)]);
    const result = await run(i);
    assert.equal(result.steps[i].state, "ready");
    if (i % 2) assert.ok(result.steps[i].audit?.issues.length);
    assert.ok(result.spent + (result.next?.reserved ?? 0) <= result.budget);
    assert.equal(calls(), i + 1);
  }
  assert.equal((await run("review")).next, null);
  await assert.rejects(run(14));
  assert.equal(calls(), 14);
});

test("the answer cannot run if the stored profile calculation changed", async () => {
  const { run, io, calls } = mock(true);
  const item = (await run(0)).steps[0];
  item.catalog!.facts[0].text = "Wrong chart";
  io.read = async i => i === 0 ? item : null;
  await assert.rejects(run(1), /Changed quality evidence/);
  assert.equal(calls(), 1);
});

test("one claim for concurrent calls and no extra requests on stale actions or reload", async () => {
  const { run, calls } = mock();
  await run("review");
  await assert.rejects(run(1));
  assert.equal(calls(), 0);
  for (let i = 0; i < 12; i++) {
    await Promise.allSettled([run(i), run(i)]);
    const result = await run(i);
    assert.equal(result.steps[i].state, "ready");
    assert.ok(result.spent + (result.next?.reserved ?? 0) <= 1_880_000_000);
    assert.equal(calls(), i + 1);
  }
  const end = await run("review");
  assert.equal(end.spent, 480_000_000);
  assert.equal(end.next, null);
  await assert.rejects(run(12));
  assert.equal(calls(), 12);
});

test("unknown usage and oversized reservations prevent further charges", async () => {
  const { run, io } = mock();
  io.send = async () => Response.json({}, { status: 429 });
  assert.ok((await run(0)).blocked);
  await assert.rejects(run(1));
  const first = await io.read(0);
  io.read = async () => ({ ...first!, reserved: 1_880_000_001 });
  await assert.rejects(run("review"));
});
