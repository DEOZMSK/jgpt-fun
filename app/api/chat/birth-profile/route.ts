import { NextResponse } from "next/server";
import { AstrologyInputError } from "../../../../lib/astrology/contracts";
import { readBoundedUtf8Stream, BoundedRequestBodyError } from "../../../../lib/bounded-request-body";
import { canonicalChatBirth, parseChatBirth, resolveChatBirthPlace, reviewChatTimeZone } from "../../../../lib/chat-birth";
import { saveChatBirth } from "../../../../lib/chat-birth-storage";
import { authProjectId, currentLabUser } from "../../../../lib/lab-auth";
import { acquireCalculation, allowedLabRequest } from "../../../../lib/lab-request";
import { accountStorageKey, privateStorageConfigured } from "../../../../lib/lab-storage";

export const runtime = "nodejs";

function json(code: string, status: number, message?: string) {
  return NextResponse.json({ code, message }, { status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}

export async function POST(request: Request) {
  if (!allowedLabRequest(request)) return json("forbidden", 403);
  const user = await currentLabUser();
  if (!user) return json("sign_in_required", 401);
  if (!privateStorageConfigured()) return json("storage_unavailable", 503);
  if (request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") return json("invalid_format", 415);
  const params = new URL(request.url).searchParams;
  const review = params.size === 1 && params.get("review") === "1";
  if (params.size && !review) return json("invalid_input", 400);
  const release = acquireCalculation(request);
  if (!release) return json("rate_limited", 429);
  try {
    const draft = parseChatBirth(JSON.parse(await readBoundedUtf8Stream(request.body, 1024)), undefined, review);
    const place = await resolveChatBirthPlace(draft);
    if (review) return NextResponse.json(reviewChatTimeZone(draft, place), { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
    const birth = canonicalChatBirth(draft, place);
    const outcome = await saveChatBirth(accountStorageKey(authProjectId(), user.id), birth);
    return outcome === "saved" ? json("saved", 200) : json("already_exists", 409);
  } catch (error) {
    if (error instanceof AstrologyInputError) return json(error.code, 422, error.message);
    if (error instanceof SyntaxError || error instanceof BoundedRequestBodyError) return json("invalid_input", 400);
    return json("save_unavailable", 503);
  } finally {
    release();
  }
}
