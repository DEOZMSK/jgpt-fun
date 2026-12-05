import { NextResponse, type NextRequest } from "next/server";
import { findNearbyAccountPlaces, parsePlaceSearch, PlaceSearchError, searchPlaces } from "../../../../lib/astrology/place-search";
import { parseBirthCoordinates } from "../../../../lib/birth-coordinates";
import { BoundedRequestBodyError, readBoundedUtf8Stream } from "../../../../lib/bounded-request-body";
import { currentLabUser } from "../../../../lib/lab-auth";
import { acquireCalculation, allowedLabRequest } from "../../../../lib/lab-request";

export const runtime = "nodejs";

function json(value: unknown, status: number) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}

export async function GET(request: NextRequest) {
  if (!allowedLabRequest(request, true)) return json({ code: "forbidden" }, 403);
  if (!await currentLabUser()) return json({ code: "sign_in_required" }, 401);
  const params = request.nextUrl.searchParams;
  if (params.getAll("q").length !== 1 || params.getAll("language").length !== 1 || params.size !== 2 || params.get("language") !== "en") {
    return json({ code: "invalid_query" }, 400);
  }
  const release = acquireCalculation(request);
  if (!release) return json({ code: "rate_limited" }, 429);
  try {
    const { query } = parsePlaceSearch(params.get("q"), "en");
    return json({ places: await searchPlaces(query, "en", "account") }, 200);
  } catch (error) {
    if (error instanceof PlaceSearchError && error.code === "invalid_query") return json({ code: "invalid_query" }, 400);
    return json({ code: "places_unavailable" }, 503);
  } finally {
    release();
  }
}

export async function POST(request: NextRequest) {
  if (!allowedLabRequest(request)) return json({ code: "forbidden" }, 403);
  if (!await currentLabUser()) return json({ code: "sign_in_required" }, 401);
  if (request.headers.get("content-type")?.split(";", 1)[0].trim() !== "application/json") return json({ code: "invalid_query" }, 415);
  const release = acquireCalculation(request);
  if (!release) return json({ code: "rate_limited" }, 429);
  try {
    const point = parseBirthCoordinates(JSON.parse(await readBoundedUtf8Stream(request.body, 512)));
    if (!point) return json({ code: "invalid_coordinates", message: "Paste latitude and longitude from the map." }, 400);
    return json({ point, places: await findNearbyAccountPlaces(point.latitude, point.longitude) }, 200);
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof BoundedRequestBodyError) return json({ code: "invalid_query" }, 400);
    return json({ code: "places_unavailable" }, 503);
  } finally {
    release();
  }
}
