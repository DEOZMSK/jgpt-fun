import { after, NextResponse } from "next/server";
import { BoundedRequestBodyError, readBoundedUtf8Stream } from "../../../../lib/bounded-request-body";
import { readChatBirth } from "../../../../lib/chat-birth-storage";
import { acquireChatThread, readChatHistory, readChatTurn, saveReadingTurn } from "../../../../lib/chat-history-storage";
import { askForInterpretation, interpretationEvidence, ownerReadingEvidence, ReadingProviderError, readingProviderKey } from "../../../../lib/chat-interpretation";
import { planReading } from "../../../../lib/chat-reading-plan";
import { readingAudit } from "../../../../lib/chat-reading-audit";
import { archivedReading, validReadingSource } from "../../../../lib/chat-reading-source";
import { chatReadingFingerprint, hasChatReading, readChatReading, reserveReadingAttempt, saveChatReading } from "../../../../lib/chat-reading-storage";
import { parseReadingRequest, readingContext, readingRequestState, visibleReadingTurns, type StoredReadingTurn } from "../../../../lib/chat-thread";
import { authProjectId, currentLabUser } from "../../../../lib/lab-auth";
import { acquireCalculation, allowedLabRequest } from "../../../../lib/lab-request";
import { accountStorageKey, privateStorageConfigured } from "../../../../lib/lab-storage";
import { readingAccessForAccount } from "../../../../lib/reading-access";
import { readingStreamType, streamReading } from "../../../../lib/reading-progress";
import { measureResponse, type UsageEntry } from "../../../../lib/reading-usage";
import { saveUsage } from "../../../../lib/reading-usage-storage";

export const runtime = "nodejs";
export const maxDuration = 45;

function reply(code: string, status: number, turns?: readonly StoredReadingTurn[], olderThan?: string | null) {
  return NextResponse.json({ code, history: turns && visibleReadingTurns(turns), olderThan }, {
    status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}

export async function POST(request: Request) {
  if (!allowedLabRequest(request)) return reply("forbidden", 403);
  const user = await currentLabUser();
  if (!user) return reply("sign_in_required", 401);
  const key = accountStorageKey(authProjectId(), user.id);
  const access = readingAccessForAccount(user.owner, key);
  if (!access) return reply("preview_only", 403);
  const providerKey = readingProviderKey();
  if (!providerKey || !privateStorageConfigured()) return reply("reading_unavailable", 503);
  if (request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json" ||
      new URL(request.url).searchParams.size) return reply("invalid_input", 400);
  const release = acquireCalculation(request);
  if (!release) return reply("rate_limited", 429);
  let unlock: (() => Promise<void>) | null = null;
  let completion: Promise<void> | undefined;
  const cleanup = async () => {
    try { await unlock?.(); }
    catch { console.warn("reading_unlock_unavailable"); }
    finally { release(); }
  };
  let phase: "request" | "input_facts" | "history" | "reserve" | "interpretation" | "save" = "request";
  const unavailable = (error: unknown) => {
    // Never log provider responses, exception messages, or account and chart data.
    const provider = error instanceof ReadingProviderError ? { status: error.status, category: error.category } : undefined;
    console.warn("reading_unavailable", { phase, provider });
    return reply("reading_unavailable", 503);
  };
  try {
    let input: ReturnType<typeof parseReadingRequest>;
    try {
      input = parseReadingRequest(JSON.parse(await readBoundedUtf8Stream(request.body, 4096)));
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof BoundedRequestBodyError) return reply("invalid_input", 400);
      throw error;
    }
    if (!input) return reply("invalid_input", 400);
    phase = "input_facts";
    const birth = await readChatBirth(key);
    if (!birth) return reply("profile_required", 409);
    const chartKey = chatReadingFingerprint(birth);
    phase = "history";
    unlock = await acquireChatThread(key);
    if (!unlock) return reply("in_progress", 409);
    const { turns, olderThan } = await readChatHistory(key);
    // A retry can refer to an answer that has already moved off the latest page.
    if (olderThan && !turns.some(turn => turn.id === input.id)) {
      const earlier = await readChatTurn(key, input.id);
      if (earlier) return earlier.question === input.question
        ? reply("answered", 200, [earlier, ...turns], olderThan) : reply("invalid_input", 400);
    }
    const state = readingRequestState(turns, input);
    if (state === "replay") return reply("answered", 200, turns);
    if (state === "stale") return reply("history_changed", 409, turns, olderThan);
    if (state === "invalid") return reply("invalid_input", 400);

    phase = "input_facts";
    const asOf = new Date();
    const { calculateChatReadingFacts, calculateReadingSource, calculateOwnerSource } = await import("../../../../lib/chat-reading-calculation");
    let chart = await readChatReading(key, chartKey, 2);
    if (!chart && await hasChatReading(key, birth)) {
      await saveChatReading(key, birth, calculateChatReadingFacts(birth));
      chart = await readChatReading(key, chartKey, 2);
    }
    if (!chart) return reply("calculation_required", 409);
    const last = turns.filter(turn => turn.chartKey === chartKey).at(-1)?.source;
    const previous = validReadingSource(last) ? last : undefined;
    const source = user.owner
      ? calculateOwnerSource(chart, input.question, birth, asOf, previous)
      : calculateReadingSource(chart, planReading(input.question, asOf, birth.timezone, previous), birth, asOf);
    if (typeof source === "string") return reply(source, 422);
    const archive = validReadingSource(source) && archivedReading(chart.facts, source);
    if (!archive) throw new Error("Selected facts could not be verified");
    const evidence = user.owner
      ? ownerReadingEvidence(archive, { chartKey, id: input.id, question: input.question }, chart.digest)
      : interpretationEvidence(archive);
    phase = "reserve";
    if (!await reserveReadingAttempt(access)) {
      return reply(access.kind === "pilot" ? "preview_limit_reached" : "monthly_limit_reached", 429);
    }
    phase = "interpretation";
    const usage: UsageEntry = { ...measureResponse(null), owner: user.owner, at: new Date().toISOString(),
      saved: false, ownerTurn: null };
    // Only actual provider attempts reach this point. Keep reporting independent of chat delivery.
    after(async () => {
      await completion;
      try { await saveUsage(usage); }
      catch { console.warn("reading_usage_unavailable"); }
    });
    const { id, question } = input;
    const generate = async (saving?: () => void) => {
      const answer = await askForInterpretation(providerKey, question, evidence, readingContext(turns, chartKey),
        fetch, meter => Object.assign(usage, meter));
      const turn: StoredReadingTurn = {
        id, at: new Date().toISOString(), question, chartKey, source, ...answer,
      };
      phase = "save";
      if (user.owner && (!turn.trace || !readingAudit(turn, chart))) throw new Error("Unverified reading");
      saving?.();
      await saveReadingTurn(key, turn);
      usage.saved = true;
      usage.at = turn.at;
      if (user.owner) usage.ownerTurn = turn.id;
      return reply("answered", 200, [...turns, turn]);
    };
    if (request.headers.get("accept") !== readingStreamType) return await generate();
    const sources = [
      ...archive.charts.map(({ varga }) => varga === "D1" ? "Birth chart" : varga),
      ...archive.dashas.map(({ system }) => system === "yogini" ? "Yogini" : "Vimshottari"),
      ...(archive.transit ? [archive.transit.kind === "sade-sati" ? "Sade Sati" : "Transits"] : []),
    ];
    const stream = streamReading(sources, saving => generate(saving).catch(unavailable));
    completion = stream.done.finally(cleanup);
    return stream.response;
  } catch (error) {
    return unavailable(error);
  } finally {
    if (!completion) await cleanup();
  }
}
