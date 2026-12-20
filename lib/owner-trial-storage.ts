import { randomInt } from "node:crypto";
import { get, put } from "@vercel/blob";
import { readBoundedUtf8Stream } from "./bounded-request-body";
import { privateRead } from "./lab-storage";
import { compareModels } from "./model-comparison";
import { canRunDeep, trialFacts, trialLimits, type TrialRun, type TrialStep } from "./owner-trial";
import { saveUsage } from "./reading-usage-storage";
import { isRecord } from "./chat-thread";
import { parseUsageEntry } from "./reading-usage";

const options = { access: "private", contentType: "application/json", addRandomSuffix: false } as const;
// Exactly one claim per step for this project, independent of login, tab and month.
const path = (step: TrialStep) => `owner-trial/v1/${step}.json`;

async function read(step: TrialStep): Promise<TrialRun | null> {
  const blob = await get(path(step), privateRead);
  if (!blob) return null;
  if (blob.statusCode !== 200) throw new Error("Unreadable trial");
  const r = JSON.parse(await readBoundedUtf8Stream(blob.stream, 128 * 1024));
  if (!isRecord(r) || typeof r.at !== "string" || typeof r.fingerprint !== "string" ||
      !Number.isSafeInteger(r.reserved) || !Array.isArray(r.rows) ||
      (r.rows.length && r.rows.length !== (step === "short" ? 2 : 1))) throw new Error("Invalid trial");
  for (const row of r.rows) {
    if (!isRecord(row) || !Array.isArray(row.basis) || !row.basis.every(s => typeof s === "string") ||
        !(row.answer === null || typeof row.answer === "string") ||
        !(row.error === null || typeof row.error === "string") || typeof row.elapsedMs !== "number" ||
        !isRecord(row.usage) || typeof row.usage.at !== "string") throw new Error("Invalid result");
    row.usage = parseUsageEntry(row.usage, row.usage.at.slice(0, 7));
  }
  return r as TrialRun;
}

export async function ownerTrial(action: "review" | TrialStep, provider: string,
  io = { read, put, saveUsage, send: fetch }) {
  const test = trialFacts();
  const limits = trialLimits(test);
  const [short, deep] = await Promise.all([io.read("short"), io.read("deep")]);
  const runs = { short, deep };
  const data = () => ({ question: test.question, version: test.version, engine: test.engine,
    facts: test.input.evidence, limits, runs, ready: canRunDeep(runs.short, test.fingerprint, limits.deep) });
  if ([short, deep].some(r => r && r.fingerprint !== test.fingerprint)) throw new Error("Evidence changed");
  if (action === "review" || runs[action]) return data();
  if (!provider || (action === "deep" && !data().ready)) throw new Error("Trial unavailable");
  const record: TrialRun = { at: new Date().toISOString(), reserved: limits[action], fingerprint: test.fingerprint, rows: [] };
  // Never retry a billable call if the result is missing or a storage write fails.
  const claim = await io.put(path(action), JSON.stringify(record), { ...options, allowOverwrite: false });
  record.rows = await compareModels(provider, test.question, test.input, io.send, action === "deep");
  if (action === "short" && randomInt(2)) record.rows.reverse();
  const [saved, ...usage] = await Promise.allSettled([
    io.put(path(action), JSON.stringify(record), { ...options, ifMatch: claim.etag }),
    ...record.rows.map(row => io.saveUsage(row.usage)),
  ]);
  runs[action] = record;
  return { ...data(), storageIssue: saved.status === "rejected" || usage.some(s => s.status === "rejected") };
}

export type TrialView = Awaited<ReturnType<typeof ownerTrial>> & { storageIssue?: boolean };
