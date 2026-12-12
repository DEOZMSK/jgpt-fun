import { NextResponse } from "next/server";
import { readChatHistory } from "../../../../lib/chat-history-storage";
import { isHistoryCursor, visibleReadingTurns } from "../../../../lib/chat-thread";
import { authProjectId, currentLabUser } from "../../../../lib/lab-auth";
import { acquireCalculation, allowedLabRequest } from "../../../../lib/lab-request";
import { accountStorageKey, privateStorageConfigured } from "../../../../lib/lab-storage";

export const runtime = "nodejs";

function reply(value: unknown, status: number) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}

export async function GET(request: Request) {
  if (!allowedLabRequest(request, true)) return reply({ code: "forbidden" }, 403);
  const user = await currentLabUser();
  if (!user) return reply({ code: "sign_in_required" }, 401);
  const params = new URL(request.url).searchParams;
  const before = params.get("before");
  if (params.size !== 1 || !isHistoryCursor(before)) return reply({ code: "invalid_input" }, 400);
  if (!privateStorageConfigured()) return reply({ code: "history_unavailable" }, 503);
  const release = acquireCalculation(request);
  if (!release) return reply({ code: "rate_limited" }, 429);
  try {
    const account = accountStorageKey(authProjectId(), user.id);
    const { turns, olderThan } = await readChatHistory(account, before);
    return reply({ history: visibleReadingTurns(turns), olderThan }, 200);
  } catch {
    return reply({ code: "history_unavailable" }, 503);
  } finally {
    release();
  }
}
