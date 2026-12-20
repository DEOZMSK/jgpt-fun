import assert from "node:assert/strict";
import test from "node:test";
import { trialFacts, trialLimits, trialBudget, canRunDeep, type TrialRun } from "./owner-trial";
import { ownerTrial } from "./owner-trial-storage";
import { comparisonModels, readingPayload } from "./chat-interpretation";
import { type UsageEntry } from "./reading-usage";

test("the two trial snapshots have the same natal data and distinct dated evidence", () => {
  const sample = trialFacts();
  assert.equal(sample.version, "global-jyotish-geometric-dasha-v6");
  assert.equal(sample.fingerprint, trialFacts().fingerprint);
  const { charts, snapshots } = sample.input.evidence;
  assert.deepEqual(charts.map(c => c.varga), ["D1", "D9", "D10"]);
  for (const [index, snapshot] of snapshots.entries()) {
    const at = ["2027-01-01", "2027-07-01"][index];
    assert.equal(snapshot.transits.atUtc, at + "T12:00:00.000Z");
    assert.equal(snapshot.transits.positions.length, 9);
    assert.deepEqual(snapshot.dashas.map(d => d.system), ["vimshottari", "yogini"]);
    for (const d of snapshot.dashas) for (const p of d.periods) {
      assert.ok(p.startUtc <= d.atUtc && d.atUtc < p.endUtc);
      assert.ok(sample.input.labels.get(p.id)?.includes(at));
    }
  }
  const limits = trialLimits(sample);
  assert.ok(limits.short + limits.deep < trialBudget);
  assert.throws(() => trialLimits({ ...sample, question: "x".repeat(35000) }));
  assert.throws(() => readingPayload(sample.question, sample.input, [], comparisonModels[0], true));
});

function mockLab() {
  const files = new Map<string, string>();
  const requests: Record<string, unknown>[] = [];
  const usage: UsageEntry[] = [];
  const io: NonNullable<Parameters<typeof ownerTrial>[2]> = {
    read: async step => JSON.parse(files.get("owner-trial/v1/" + step + ".json") ?? "null"),
    put: async (name, body, options) => {
      assert.equal(options.access, "private");
      if (options.ifMatch) assert.equal(options.ifMatch, "claim");
      else if (files.has(name) || options.allowOverwrite !== false) throw new Error("Conflict");
      files.set(name, String(body));
      return { etag: "claim" } as Awaited<ReturnType<typeof io.put>>;
    },
    saveUsage: async row => { usage.push(row); },
    send: async (_, init) => {
      const body = JSON.parse(String(init?.body));
      requests.push(body);
      return Response.json({ model: body.model, service_tier: "default", status: "completed",
        usage: { input_tokens: 4200, input_tokens_details: { cached_tokens: 0 }, output_tokens: 190 },
        output: [{ type: "message", role: "assistant", content: [{ type: "output_text",
          text: JSON.stringify({ answer: "Mock", references: ["D10-Moon"] }) }] }] });
    },
  };
  return { io, requests, usage };
}

test("review, concurrency and replays cannot charge a second pair or a second report", async () => {
  const { io, requests, usage } = mockLab();
  const invoke = (step: Parameters<typeof ownerTrial>[0]) => ownerTrial(step, "mock", io);
  await invoke("review");
  await assert.rejects(invoke("deep"));
  assert.equal(requests.length, 0);
  await Promise.allSettled([invoke("short"), invoke("short")]);
  const pair = await invoke("short");
  assert.equal(requests.length, 2);
  assert.deepEqual(requests.map(r => r.model), comparisonModels);
  assert.deepEqual({ ...requests[0], model: null }, { ...requests[1], model: null });
  assert.doesNotMatch(String(requests[0].input), /Greenwich|2000-01-01T12:00:00|accountId|latitude/);
  assert.ok(pair.ready);
  const short: TrialRun = pair.runs.short!;
  assert.equal(canRunDeep(short, "wrong", pair.limits.deep), false);
  assert.equal(canRunDeep(short, short.fingerprint, trialBudget), false);
  short.rows[0].usage.tokens = null;
  assert.equal(canRunDeep(short, short.fingerprint, pair.limits.deep), false);
  await invoke("deep");
  await invoke("deep");
  assert.equal(requests.length, 3);
  assert.equal(requests[2].model, comparisonModels[1]);
  assert.equal(requests[2].input, requests[0].input);
  assert.equal(requests[2].max_output_tokens, 6144);
  assert.equal(usage.length, 3);
});

test("an unpriced failure remains reserved and blocks the deep step", async () => {
  const { io, usage } = mockLab();
  io.send = async () => Response.json({}, { status: 403 });
  await ownerTrial("short", "mock", io);
  assert.equal((await ownerTrial("short", "mock", io)).ready, false);
  await assert.rejects(ownerTrial("deep", "mock", io));
  assert.equal(usage.length, 2);
});
