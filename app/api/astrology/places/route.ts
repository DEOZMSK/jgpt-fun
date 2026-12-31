import { NextResponse, type NextRequest } from "next/server";
import descope from "@descope/node-sdk";
import { allowedLabRequest } from "../../../../lib/lab-request";
import { parsePlaceSearch, searchPlaces, PlaceSearchError } from "../../../../lib/astrology/place-search";
import { validateLabSession } from "../../../../lib/lab-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (value: unknown, status: number) => NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" } });

export async function GET(request: NextRequest) {
  if (!allowedLabRequest(request, true)) return json({ code: "forbidden" }, 403);
  if (!(await validateLabSession(request.cookies.get(descope.SessionTokenCookieName)?.value, "places"))?.owner) return json({ code: "not_found" }, 404);
  try {
    const params = request.nextUrl.searchParams;
    if (Array.from(params.keys()).some(key => key !== "q" && key !== "language") || params.getAll("q").length !== 1 || params.getAll("language").length !== 1) throw new PlaceSearchError("invalid_query");
    const { query, language } = parsePlaceSearch(params.get("q"), params.get("language"));
    return json({ places: await searchPlaces(query, language, "account") }, 200);
  } catch (error) {
    if (error instanceof PlaceSearchError && error.code === "invalid_query") return json({ code: "invalid_query" }, 400);
    return json({ code: "places_unavailable" }, 503);
  }
}
