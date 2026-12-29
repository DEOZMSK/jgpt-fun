import { get, put } from "@vercel/blob";
import { readBoundedUtf8Stream } from "./bounded-request-body";
import { privateRead } from "./lab-storage";
import { comparisonOutput, readingPayload } from "./chat-interpretation";
import { isRecord } from "./chat-thread";
import { compareModels } from "./model-comparison";
import { checkedChoice, plannerPayload, scenarioEvidence, scenarios, type Choice } from "./owner-scenarios";
import { astraRate, measureResponse, parseUsageEntry, usageCost, type UsageEntry } from "./reading-usage";
import { saveUsage } from "./reading-usage-storage";
import { auditQuality, qualityCases, qualityCatalog, qualityOutput, qualityPayload, reviewQuality, type Catalog } from "./reading-quality";

const budget = 1_880_000_000;
const qualityBudget = 1_640_000_000;
const qualityReceipt = (i: number) => "owner-trial/v3/step-" + i + ".json";
// The first selection already lives at the original path. Never rewrite that receipt.
const receipt = (i: number) => i === 0 ? "owner-trial/v2/scenarios.json" : "owner-trial/v2/step-" + i + ".json";
const options = { access: "private", contentType: "application/json", addRandomSuffix: false } as const;
type Entry = {
  id: number; question: string; reserved: number; state: "pending" | "failed" | "ready";
  usage?: UsageEntry; choice?: Choice; answer?: string; basis?: string[];
  profile?: string; catalog?: Catalog; audit?: ReturnType<typeof auditQuality>;
  calculation?: Omit<ReturnType<typeof scenarioEvidence>, "input"> & { facts: ReturnType<typeof scenarioEvidence>["input"]["evidence"] };
};

async function read(index: number, path = receipt(index)) {
  const file = await get(path, privateRead);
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

function nextStep(steps: Entry[], quality: boolean) {
  const cases = quality ? qualityCases : scenarios;
  const limit = quality ? qualityBudget : budget;
  let spent = 0;
  for (const [i, step] of steps.entries()) {
    const item = cases[Math.floor(i / 2)];
    if (step.id !== item.id || step.question !== item.question || !Number.isSafeInteger(step.reserved) ||
        step.reserved <= 0 || step.reserved + spent > limit ||
        (quality && step.profile !== qualityCases[Math.floor(i / 2)].profile)) throw new Error("Invalid ledger");
    const price = priced(step);
    if (step.state !== "ready" || !price) return { spent, next: null, blocked: true };
    spent += price;
  }
  const index = steps.length;
  const item = cases[Math.floor(index / 2)];
  if (!item) return { spent, next: null, blocked: false };
  const selection = index % 2 === 0;
  let body = plannerPayload(item.question);
  if (!selection) {
    const plan = steps[index - 1];
    const choice = checkedChoice(plan.choice, item.question);
    if (quality) {
      const sample = qualityCases[Math.floor(index / 2)];
      const catalog = qualityCatalog(sample, choice);
      if (JSON.stringify(catalog) !== JSON.stringify(plan.catalog)) throw new Error("Changed quality evidence");
      body = qualityPayload(sample, catalog);
    } else body = readingPayload(item.question, scenarioEvidence(item.question, choice).input, [], astraRate.model);
  }
  const upper = Buffer.byteLength(body) + 8192;
  if (upper > 48000) throw new Error("Oversized scenario");
  const reserved = upper * astraRate.write12 + (selection ? 768 : quality ? qualityOutput : comparisonOutput.short) * astraRate.output;
  if (spent + reserved > limit) return { spent, next: null, blocked: true };
  return { spent, next: { ...item, index, reserved, selection }, blocked: false };
}

async function structured(provider: string, entry: Entry, send: typeof fetch, body: string) {
  const response = await send("https://api.openai.com/v1/responses", {
    method: "POST", headers: { Authorization: "Bearer " + provider, "Content-Type": "application/json" },
    body, redirect: "error", signal: AbortSignal.timeout(55_000),
  });
  if (!response.ok) throw new Error("Selection unavailable");
  const data: unknown = JSON.parse(await readBoundedUtf8Stream(response.body, 32000));
  entry.usage = { ...measureResponse(data), at: new Date().toISOString(), saved: false, owner: true, ownerTurn: null, comparison: true };
  if (!isRecord(data) || data.status !== "completed" || !Array.isArray(data.output)) throw new Error("Incomplete selection");
  const msg = data.output.find(m => isRecord(m) && m.type === "message" && m.role === "assistant");
  const text = Array.isArray(msg?.content) && msg.content.find((p: unknown) => isRecord(p) && p.type === "output_text")?.text;
  if (typeof text !== "string") throw new Error("Missing selection");
  return JSON.parse(text) as unknown;
}

const services = { read, put, saveUsage, send: fetch };
export function ownerScenarios(action: number | "review", provider: string, io = services) {
  return runSeries(action, provider, io, false);
}
export function ownerQuality(action: number | "review", provider: string, io = services) {
  return runSeries(action, provider, io, true);
}
async function runSeries(action: number | "review", provider: string, io: typeof services, quality: boolean) {
  const pathAt = quality ? qualityReceipt : receipt;
  const cases = quality ? qualityCases : scenarios;
  const steps: Entry[] = [];
  for (let i = 0; i < cases.length * 2; i++) {
    const step = await io.read(i, pathAt(i));
    if (!step) break;
    if (action === "review" && quality && i % 2 && step.audit) {
      const sample = qualityCases[Math.floor(i / 2)];
      const previous = steps[i - 1];
      const choice = checkedChoice(previous.choice, sample.question);
      steps.push({ ...step, audit: reviewQuality(sample, choice, previous.catalog!, step.audit) });
      continue;
    }
    steps.push(step);
  }
  const current = nextStep(steps, quality);
  const { next } = current;
  const view = (state: typeof current) => ({ budget: quality ? qualityBudget : budget, steps, ...state });
  if (action === "review" || action < steps.length) return view(current);
  if (!provider || !next || next.index !== action) throw new Error("Scenario unavailable");
  const entry: Entry = { id: next.id, question: next.question, reserved: next.reserved, state: "pending" };
  const sample = qualityCases[Math.floor(action / 2)];
  if (quality) entry.profile = sample.profile;
  steps.push(entry);
  // Each step has a unique create-only claim. Use only the write response's ETag to finalize it.
  const path = pathAt(action);
  const claim = await io.put(path, JSON.stringify([entry]), { ...options, allowOverwrite: false });
  try {
    if (next.selection) {
      entry.choice = checkedChoice(await structured(provider, entry, io.send, plannerPayload(entry.question)), entry.question);
      if (quality) entry.catalog = qualityCatalog(sample, entry.choice);
      else {
        const { input, ...meta } = scenarioEvidence(entry.question, entry.choice);
        entry.calculation = { ...meta, facts: input.evidence };
      }
      entry.usage!.saved = true;
    } else if (quality) {
      const catalog = steps[action - 1].catalog!;
      const raw = await structured(provider, entry, io.send, qualityPayload(sample, catalog));
      entry.audit = auditQuality(sample, catalog, raw);
      entry.usage!.saved = true;
    } else {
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
  return { ...view(nextStep(steps, quality)), storageIssue: writes.some(s => s.status === "rejected") };
}

export type ScenarioView = Awaited<ReturnType<typeof ownerScenarios>> & { storageIssue?: boolean };
