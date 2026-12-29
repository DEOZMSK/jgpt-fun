import { after, NextResponse } from "next/server";
import { readBoundedUtf8Stream } from "../../../../lib/bounded-request-body";
import { readChatBirth } from "../../../../lib/chat-birth-storage";
import { acquireChatThread, readChatTurn } from "../../../../lib/chat-history-storage";
import { interpretationEvidence, readingProviderKey } from "../../../../lib/chat-interpretation";
import { readingAudit } from "../../../../lib/chat-reading-audit";
import { archivedReading, validReadingSource } from "../../../../lib/chat-reading-source";
import { chatReadingFingerprint, readChatReading } from "../../../../lib/chat-reading-storage";
import { claimComparison, readComparisons } from "../../../../lib/comparison-storage";
import { authProjectId, currentLabUser } from "../../../../lib/lab-auth";
import { acquireCalculation, allowedLabRequest } from "../../../../lib/lab-request";
import { accountStorageKey, privateStorageConfigured } from "../../../../lib/lab-storage";
import { COMPARISONS_PER_MONTH, compareModels, matchesComparison, parseComparison,
  type Comparison, type ComparisonInput } from "../../../../lib/model-comparison";
import { saveUsage } from "../../../../lib/reading-usage-storage";
import { isRecord } from "../../../../lib/chat-thread";

export const runtime = "nodejs";
export const maxDuration = 75;

function reply(code: string, status: number, run?: Comparison) {
  return NextResponse.json({ code, run }, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function prepare(key: string, input: ComparisonInput, now: Date) {
  if ("turnId" in input) {
    const turn = await readChatTurn(key, input.turnId);
    if (!turn || !validReadingSource(turn.source)) return null;
    const chart = await readChatReading(key, turn.chartKey, 2);
    const audit = chart && readingAudit(turn, chart);
    return audit?.format === 2 ? { question: turn.question, archive: audit } : null;
  }
  const birth = await readChatBirth(key);
  if (!birth) return null;
  const chart = await readChatReading(key, chatReadingFingerprint(birth), 2);
  if (!chart) return null;
  const { calculateOwnerSource } = await import("../../../../lib/chat-reading-calculation");
  const source = calculateOwnerSource(chart, input.question, birth, now);
  if (typeof source === "string") return source;
  const archive = validReadingSource(source) && archivedReading(chart.facts, source);
  return archive ? { question: input.question, archive } : null;
}

export async function POST(request: Request) {
  if (!allowedLabRequest(request)) return reply("forbidden", 403);
  const user = await currentLabUser();
  if (!user?.owner) return reply("forbidden", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json" ||
      new URL(request.url).search) return reply("invalid", 400);
  const provider = readingProviderKey();
  if (!provider || !privateStorageConfigured()) return reply("unavailable", 503);
  let body: unknown;
  try { body = JSON.parse(await readBoundedUtf8Stream(request.body, 4096)); }
  catch { return reply("invalid", 400); }
  if (isRecord(body) && Object.keys(body).length === 1 &&
      (Object.hasOwn(body, "scenario") || Object.hasOwn(body, "quality"))) {
    const quality = Object.hasOwn(body, "quality");
    const action = quality ? body.quality : body.scenario;
    if (action !== "review" && !(typeof action === "number" && Number.isInteger(action) &&
        action >= 0 && action < (quality ? 14 : 12))) return reply("invalid", 400);
    const release = acquireCalculation(request);
    if (!release) return reply("busy", 429);
    try {
      const { ownerScenarios, ownerQuality } = await import("../../../../lib/owner-scenario-storage");
      const series = await (quality ? ownerQuality : ownerScenarios)(action, provider);
      return NextResponse.json({ series }, { headers: { "Cache-Control": "private, no-store" } });
    } catch { return reply("unavailable", 503); }
    finally { release(); }
  }
  if (isRecord(body) && Object.keys(body).length === 1 &&
      (body.trial === "review" || body.trial === "short" || body.trial === "deep")) {
    const release = acquireCalculation(request);
    if (!release) return reply("busy", 429);
    try {
      const { ownerTrial } = await import("../../../../lib/owner-trial-storage");
      const trial = await ownerTrial(body.trial, provider);
      return NextResponse.json({ trial }, { headers: { "Cache-Control": "private, no-store" } });
    } catch { return reply("unavailable", 503); }
    finally { release(); }
  }
  const input = parseComparison(body);
  if (!input) return reply("invalid", 400);
  const release = acquireCalculation(request);
  if (!release) return reply("busy", 429);
  let unlock: (() => Promise<void>) | null = null;
  try {
    const key = accountStorageKey(authProjectId(), user.id);
    unlock = await acquireChatThread(key);
    if (!unlock) return reply("busy", 409);
    const now = new Date();
    const runs = await readComparisons(key, now.toISOString().slice(0, 7));
    const existing = runs.find(run => matchesComparison(run, input));
    if (existing) return reply("saved", 200, existing);
    if (runs.length >= COMPARISONS_PER_MONTH) return reply("limit", 429);
    const prepared = await prepare(key, input, now);
    if (typeof prepared === "string") return reply(prepared, 422);
    if (!prepared) return reply("chart", 409);
    const { question, archive } = prepared;
    const facts = interpretationEvidence(archive);
    const run: Comparison = { at: now.toISOString(), asOf: archive.asOf, question,
      turnId: "turnId" in input ? input.turnId : null, results: [], notices: [...archive.notices],
      sections: [...archive.charts.map(c => c.varga), ...archive.dashas.map(d => d.system),
        ...(archive.transit ? ["Транзиты"] : [])] };
    const finish = await claimComparison(key, run, runs.length);
    run.results = await compareModels(provider, question, facts);
    after(async () => {
      const writes = await Promise.allSettled(run.results.map(row => saveUsage(row.usage)));
      if (writes.some(w => w.status === "rejected")) console.warn("comparison_usage_unavailable");
    });
    try { await finish(); }
    catch { return reply("unsaved", 200, run); }
    return reply("created", 200, run);
  } catch {
    return reply("unavailable", 503);
  } finally {
    await unlock?.();
    release();
  }
}
