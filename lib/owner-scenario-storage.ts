import { get, put } from "@vercel/blob";
import { readBoundedUtf8Stream } from "./bounded-request-body";
import { privateRead } from "./lab-storage";
import { comparisonOutput, readingPayload } from "./chat-interpretation";
import { isRecord } from "./chat-thread";
import { compareModels } from "./model-comparison";
import { checkedChoice, plannerPayload, scenarioEvidence, scenarios, type Choice } from "./owner-scenarios";
import { astraRate, measureResponse, parseUsageEntry, usageCost, type UsageEntry } from "./reading-usage";
import { saveUsage } from "./reading-usage-storage";

const budget = 1_880_000_000;
// The first selection already lives at the original path. Never rewrite that receipt.
const receipt = (i: number) => i === 0 ? "owner-trial/v2/scenarios.json" : "owner-trial/v2/step-" + i + ".json";
const options = { access: "private", contentType: "application/json", addRandomSuffix: false } as const;
type Entry = {
  id: number; question: string; reserved: number; state: "pending" | "failed" | "ready";
  usage?: UsageEntry; choice?: Choice; answer?: string; basis?: string[];
  calculation?: Omit<ReturnType<typeof scenarioEvidence>, "input"> & { facts: ReturnType<typeof scenarioEvidence>["input"]["evidence"] };
};

async function read(index: number) {
  const file = await get(receipt(index), privateRead);
  if (!file) return null;
  if (file.statusCode !== 200) throw new Error("Unavailable series");
  const steps = JSON.parse(await readBoundedUtf8Stream(file.stream, 128 * 1024));
  if (!Array.isArray(steps) || steps.length !== 1 || !isRecord(steps[0])) throw new Error("Invalid receipt");
  return steps[0] as Entry;
}

function priced(entry: Entry) {
  if (!entry.usage || entry.usage.rate !== astraRate.id) return null;
  const u = parseUsageEntry(entry.usage, entry.usage.at.slice(0, 7));
  const cost = usageCost(u)?.total;
  return u.owner && u.comparison && u.saved && cost && cost <= entry.reserved ? cost : null;
}

function nextStep(steps: Entry[]) {
  let spent = 0;
  for (const [i, step] of steps.entries()) {
    const item = scenarios[Math.floor(i / 2)];
    if (step.id !== item.id || step.question !== item.question || !Number.isSafeInteger(step.reserved) ||
        step.reserved <= 0 || step.reserved + spent > budget) throw new Error("Invalid ledger");
    const price = priced(step);
    if (step.state !== "ready" || !price) return { spent, next: null, blocked: true };
    spent += price;
  }
  const index = steps.length;
  const item = scenarios[Math.floor(index / 2)];
  if (!item) return { spent, next: null, blocked: false };
  const selection = index % 2 === 0;
  const input = selection ? null : scenarioEvidence(item.question, checkedChoice(steps[index - 1].choice, item.question)).input;
  const body = input ? readingPayload(item.question, input, [], astraRate.model) : plannerPayload(item.question);
  const upper = Buffer.byteLength(body) + 8192;
  if (upper > 48000) throw new Error("Oversized scenario");
  const reserved = upper * astraRate.write12 + (selection ? 768 : comparisonOutput.short) * astraRate.output;
  if (spent + reserved > budget) return { spent, next: null, blocked: true };
  return { spent, next: { ...item, index, reserved, selection }, blocked: false };
}

async function choose(provider: string, entry: Entry, send: typeof fetch) {
  const response = await send("https://api.openai.com/v1/responses", {
    method: "POST", headers: { Authorization: "Bearer " + provider, "Content-Type": "application/json" },
    body: plannerPayload(entry.question), redirect: "error", signal: AbortSignal.timeout(35_000),
  });
  if (!response.ok) throw new Error("Selection unavailable");
  const data: unknown = JSON.parse(await readBoundedUtf8Stream(response.body, 32000));
  entry.usage = { ...measureResponse(data), at: new Date().toISOString(), saved: false, owner: true, ownerTurn: null, comparison: true };
  if (!isRecord(data) || data.status !== "completed" || !Array.isArray(data.output)) throw new Error("Incomplete selection");
  const msg = data.output.find(m => isRecord(m) && m.type === "message" && m.role === "assistant");
  const text = Array.isArray(msg?.content) && msg.content.find((p: unknown) => isRecord(p) && p.type === "output_text")?.text;
  if (typeof text !== "string") throw new Error("Missing selection");
  entry.choice = checkedChoice(JSON.parse(text), entry.question);
  const { input, ...meta } = scenarioEvidence(entry.question, entry.choice);
  entry.calculation = { ...meta, facts: input.evidence };
  entry.usage.saved = true;
}

export async function ownerScenarios(action: number | "review", provider: string, io = { read, put, saveUsage, send: fetch }) {
  const steps: Entry[] = [];
  for (let i = 0; i < scenarios.length * 2; i++) {
    const step = await io.read(i);
    if (!step) break;
    steps.push(step);
  }
  const current = nextStep(steps);
  const { next } = current;
  const view = () => ({ budget, steps, ...nextStep(steps) });
  if (action === "review" || action < steps.length) return view();
  if (!provider || !next || next.index !== action) throw new Error("Scenario unavailable");
  const entry: Entry = { id: next.id, question: next.question, reserved: next.reserved, state: "pending" };
  steps.push(entry);
  // Each step has a unique create-only claim. Use only the write response's ETag to finalize it.
  const path = receipt(action);
  const claim = await io.put(path, JSON.stringify([entry]), { ...options, allowOverwrite: false });
  try {
    if (next.selection) await choose(provider, entry, io.send);
    else {
      const plan = steps[action - 1];
      const { input } = scenarioEvidence(entry.question, checkedChoice(plan.choice, entry.question));
      if (JSON.stringify(input.evidence) !== JSON.stringify(plan.calculation?.facts)) throw new Error("Changed evidence");
      const [row] = await compareModels(provider, entry.question, input, io.send, false, true);
      entry.usage = row.usage;
      if (!row.answer || row.error) throw new Error("Incomplete reading");
      entry.answer = row.answer;
      entry.basis = row.basis;
    }
    entry.state = priced(entry) ? "ready" : "failed";
  } catch { entry.state = "failed"; }
  const writes = await Promise.allSettled([
    io.put(path, JSON.stringify([entry]), { ...options, ifMatch: claim.etag }),
    ...(entry.usage ? [io.saveUsage(entry.usage)] : []),
  ]);
  return { ...view(), storageIssue: writes.some(s => s.status === "rejected") };
}

export type ScenarioView = Awaited<ReturnType<typeof ownerScenarios>> & { storageIssue?: boolean };
