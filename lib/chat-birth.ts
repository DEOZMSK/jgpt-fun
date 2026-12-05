import { DateTime } from "luxon";
import { AstrologyInputError, normalizeBirthInput, type NormalizedBirth } from "./astrology/contracts";
import { findNearbyAccountPlaces, parsePlaceSearch, searchPlaces, type PlaceSearchResult } from "./astrology/place-search";
import { parseBirthCoordinates } from "./birth-coordinates";

const birthFields = new Set(["date", "time", "placeId", "cityQuery", "coordinates", "positionSource", "exactCoordinates", "confirmed", "offsetSource", "utcOffsetMinutes"]);

export function parseChatBirth(value: unknown, today = new Date().toISOString().slice(0, 10), review = false) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some((key) => !birthFields.has(key))) {
    throw new AstrologyInputError("invalid_input", "Check the birth details.");
  }
  const { date, time, placeId, cityQuery, coordinates, positionSource, exactCoordinates, confirmed, offsetSource, utcOffsetMinutes } = value as Record<string, unknown>;
  if (!review && confirmed !== true) throw new AstrologyInputError("uncertain_birth", "Confirm your exact birth time, birthplace and historical UTC offset.");
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "1900-01-01" || date > today || !DateTime.fromISO(date, { zone: "UTC" }).isValid) {
    throw new AstrologyInputError("invalid_date", "Enter a birth date from 1900 to today.");
  }
  if (typeof time !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)) {
    throw new AstrologyInputError("invalid_time", "Enter your exact local birth time.");
  }
  const id = typeof placeId === "number" && Number.isSafeInteger(placeId) && placeId > 0 ? placeId : null;
  const draft = { date, time: time.length === 5 ? `${time}:00` : time, placeId: id, offsetSource, utcOffsetMinutes };
  if (coordinates !== undefined) {
    const point = parseBirthCoordinates(coordinates);
    if (!point || (placeId !== null && id === null) || cityQuery !== undefined) throw new AstrologyInputError("invalid_coordinates", "Check the pasted coordinates and location selection.");
    if (positionSource !== "coordinates" && positionSource !== "city") throw new AstrologyInputError("invalid_coordinates", "Choose the exact coordinates or a nearby city for the birth location.");
    if (positionSource === "city" && id === null) throw new AstrologyInputError("invalid_place", "Choose which nearby city to use.");
    if (!review && positionSource === "coordinates" && exactCoordinates !== true) throw new AstrologyInputError("uncertain_coordinates", "Confirm that the pasted coordinates identify your exact birthplace.");
    return { ...draft, coordinates: point, cityQuery: null, positionSource } as const;
  }
  if (id === null || positionSource !== undefined || exactCoordinates !== undefined) throw new AstrologyInputError("invalid_place", "Choose your birthplace from the suggestions.");
  try {
    const { query } = parsePlaceSearch(cityQuery, "en");
    return { ...draft, coordinates: null, cityQuery: query, positionSource: "city" as const };
  } catch {
    throw new AstrologyInputError("invalid_place", "Choose your birthplace from the suggestions.");
  }
}

type BirthDraft = ReturnType<typeof parseChatBirth>;
export type ChatBirth = NormalizedBirth & { placeId: number | null; offsetSource?: "iana" | "manual"; positionSource?: "city" | "coordinates" };

export async function resolveChatBirthPlace(draft: BirthDraft) {
  if (draft.coordinates) {
    if (draft.placeId === null) return null;
    const places = await findNearbyAccountPlaces(draft.coordinates.latitude, draft.coordinates.longitude);
    return places.find((city) => city.id === draft.placeId) ?? null;
  }
  const places = draft.cityQuery ? await searchPlaces(draft.cityQuery, "en", "account") : [];
  return places.find((city) => city.id === draft.placeId) ?? null;
}

export function reviewChatTimeZone(draft: BirthDraft, place: PlaceSearchResult | null) {
  if (draft.placeId !== null && place?.id !== draft.placeId) {
    throw new AstrologyInputError("invalid_place", "Choose your birthplace from the suggestions.");
  }
  const localTime = `${draft.date}T${draft.time}`;
  const timezone = place?.timezone ?? null;
  const local = timezone ? DateTime.fromISO(localTime, { zone: timezone }) : null;
  const offsets = local?.isValid && local.toFormat("yyyy-MM-dd'T'HH:mm:ss") === localTime
    ? local.getPossibleOffsets().map((time) => time.offset) : [];
  const point = draft.positionSource === "coordinates" ? draft.coordinates : place;
  if (!point) throw new AstrologyInputError("invalid_place", "Choose your birthplace from the suggestions.");
  const position = { latitude: point.latitude, longitude: point.longitude, source: draft.positionSource };
  return { timezone, offsets, position, requiresVerification: draft.date < "1970-01-01" };
}

export type BirthTimeZoneReview = ReturnType<typeof reviewChatTimeZone>;

export function canonicalChatBirth(draft: BirthDraft, place: PlaceSearchResult | null): ChatBirth {
  const review = reviewChatTimeZone(draft, place);
  const manual = draft.offsetSource === "manual";
  const offset = draft.utcOffsetMinutes;
  if ((draft.offsetSource !== "iana" && !manual) || typeof offset !== "number" || !Number.isFinite(offset) || Math.abs(offset) > 840 || Math.abs(offset * 60 - Math.round(offset * 60)) > 1e-6) {
    throw new AstrologyInputError("uncertain_timezone", "Review and confirm the UTC offset that applied at birth.");
  }
  if (!manual && (!review.timezone || review.requiresVerification)) {
    throw new AstrologyInputError("uncertain_timezone", "Enter the historical UTC offset from a reliable source before saving.");
  }
  const point = review.position;
  const label = place?.label ?? `${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}`;
  const birth = normalizeBirthInput({
    date: draft.date,
    time: draft.time,
    place: label.length <= 120 ? label : label.slice(0, 120),
    timezone: manual ? "Etc/UTC" : review.timezone,
    latitude: point.latitude,
    longitude: point.longitude,
    accuracy: "exact",
    nodes: "true",
    utcOffsetMinutes: manual ? undefined : offset,
  });
  const adjusted = manual ? {
    ...birth,
    timezone: review.timezone ?? birth.timezone,
    utc: DateTime.fromISO(birth.utc).minus({ milliseconds: Math.round(offset * 60_000) }).toUTC().toISO()!,
    utcOffsetMinutes: offset,
  } : birth;
  return { ...adjusted, placeId: draft.placeId, offsetSource: manual ? "manual" : "iana", positionSource: point.source };
}

export function birthSummary(birth: ChatBirth) {
  const { date, time, place, timezone, utcOffsetMinutes, offsetSource } = birth;
  const coordinates = birth.positionSource === "coordinates" ? { latitude: birth.latitude, longitude: birth.longitude } : null;
  return { date, time, place, timezone, utcOffsetMinutes, offsetSource, coordinates };
}

export type BirthSummary = ReturnType<typeof birthSummary>;
