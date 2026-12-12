import { NextResponse } from "next/server";
import { readBoundedByteStream } from "../../../../lib/bounded-request-body";
import { readChatBirth } from "../../../../lib/chat-birth-storage";
import { hasChatReading, saveChatReading } from "../../../../lib/chat-reading-storage";
import { authProjectId, currentLabUser } from "../../../../lib/lab-auth";
import { acquireCalculation, allowedLabRequest } from "../../../../lib/lab-request";
import { accountStorageKey, privateStorageConfigured } from "../../../../lib/lab-storage";

export const runtime = "nodejs";
export const maxDuration = 30;

function reply(code: string, status: number) {
  return NextResponse.json({ code }, { status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}

export async function POST(request: Request) {
  if (!allowedLabRequest(request)) return reply("forbidden", 403);
  const user = await currentLabUser();
  if (!user) return reply("sign_in_required", 401);
  if (new URL(request.url).searchParams.size) return reply("invalid_input", 400);
  if (!privateStorageConfigured()) return reply("storage_unavailable", 503);
  const release = acquireCalculation(request);
  if (!release) return reply("rate_limited", 429);
  try {
    // The deployed runtime can represent a bodyless POST as an empty stream.
    const emptyBody = await readBoundedByteStream(request.body, 1)
      .then((bytes) => bytes.byteLength === 0)
      .catch(() => false);
    if (!emptyBody) return reply("invalid_input", 400);
    const key = accountStorageKey(authProjectId(), user.id);
    const birth = await readChatBirth(key);
    if (!birth) return reply("profile_required", 409);
    if (!await hasChatReading(key, birth, 2)) {
      const { calculateChatReadingFacts } = await import("../../../../lib/chat-reading-calculation");
      await saveChatReading(key, birth, calculateChatReadingFacts(birth));
    }
    return reply("ready", 200);
  } catch {
    return reply("calculation_unavailable", 503);
  } finally {
    release();
  }
}
