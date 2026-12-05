import { NextResponse } from "next/server";
import { BoundedRequestBodyError, readBoundedUtf8Stream } from "../../../../lib/bounded-request-body";
import { readChatBirth } from "../../../../lib/chat-birth-storage";
import { askForInterpretation, interpretationEvidence, readingPreviewKey, readingQuestion } from "../../../../lib/chat-interpretation";
import { readChatReading, reserveReadingAttempt } from "../../../../lib/chat-reading-storage";
import { authProjectId, currentLabUser } from "../../../../lib/lab-auth";
import { acquireCalculation, allowedLabRequest } from "../../../../lib/lab-request";
import { accountStorageKey, privateStorageConfigured } from "../../../../lib/lab-storage";

export const runtime = "nodejs";
export const maxDuration = 45;

function reply(code: string, status: number, reading?: Awaited<ReturnType<typeof askForInterpretation>>) {
  return NextResponse.json({ code, ...reading }, {
    status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}

export async function POST(request: Request) {
  if (!allowedLabRequest(request)) return reply("forbidden", 403);
  const user = await currentLabUser();
  if (!user) return reply("sign_in_required", 401);
  if (!user.owner) return reply("preview_only", 403);
  const providerKey = readingPreviewKey();
  if (!providerKey || !privateStorageConfigured()) return reply("reading_unavailable", 503);
  if (request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json" ||
      new URL(request.url).searchParams.size) return reply("invalid_input", 400);
  const release = acquireCalculation(request);
  if (!release) return reply("rate_limited", 429);
  try {
    let question: string | null;
    try {
      question = readingQuestion(JSON.parse(await readBoundedUtf8Stream(request.body, 4096)));
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof BoundedRequestBodyError) return reply("invalid_input", 400);
      throw error;
    }
    if (!question) return reply("invalid_input", 400);
    const key = accountStorageKey(authProjectId(), user.id);
    const birth = await readChatBirth(key);
    if (!birth) return reply("profile_required", 409);
    const facts = await readChatReading(key, birth);
    if (!facts) return reply("calculation_required", 409);
    const evidence = interpretationEvidence(facts, new Date());
    if (!await reserveReadingAttempt()) return reply("preview_limit_reached", 429);
    return reply("answered", 200, await askForInterpretation(providerKey, question, evidence));
  } catch {
    return reply("reading_unavailable", 503);
  } finally {
    release();
  }
}
