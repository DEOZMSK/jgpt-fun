import { AstrologyInputError, normalizeBirthInput, type NormalizedBirth } from "./astrology/contracts";
import { parsePlaceSearch, type PlaceSearchResult } from "./astrology/place-search";

const birthFields = new Set(["date", "time", "placeId", "cityQuery", "confirmed", "utcOffsetMinutes"]);

export function parseChatBirth(value: unknown, today = new Date().toISOString().slice(0, 10)) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some((key) => !birthFields.has(key))) {
    throw new AstrologyInputError("invalid_input", "Check the birth details.");
  }
  const { date, time, placeId, cityQuery, confirmed, utcOffsetMinutes } = value as Record<string, unknown>;
  if (confirmed !== true) throw new AstrologyInputError("uncertain_birth", "Confirm your exact birth time, birthplace and time zone.");
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "1900-01-01" || date > today) {
    throw new AstrologyInputError("invalid_date", "Enter a birth date from 1900 to today.");
  }
  if (typeof time !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)) {
    throw new AstrologyInputError("invalid_time", "Enter your exact local birth time.");
  }
  if (typeof placeId !== "number" || !Number.isSafeInteger(placeId) || placeId < 1) {
    throw new AstrologyInputError("invalid_place", "Choose your birthplace from the suggestions.");
  }
  try {
    const { query } = parsePlaceSearch(cityQuery, "en");
    return { date, time, placeId, cityQuery: query, utcOffsetMinutes };
  } catch {
    throw new AstrologyInputError("invalid_place", "Choose your birthplace from the suggestions.");
  }
}

export type ChatBirth = NormalizedBirth & { placeId: number };

export function canonicalChatBirth(draft: ReturnType<typeof parseChatBirth>, place: PlaceSearchResult | null): ChatBirth {
  if (!place || place.id !== draft.placeId) {
    throw new AstrologyInputError("invalid_place", "Choose your birthplace from the suggestions.");
  }
  const birth = normalizeBirthInput({
    date: draft.date,
    time: draft.time.length === 5 ? `${draft.time}:00` : draft.time,
    place: place.label.length <= 120 ? place.label : place.name.slice(0, 120),
    timezone: place.timezone,
    latitude: place.latitude,
    longitude: place.longitude,
    accuracy: "exact",
    nodes: "true",
    utcOffsetMinutes: draft.utcOffsetMinutes,
  });
  return { ...birth, placeId: place.id };
}

export function birthSummary(birth: ChatBirth) {
  const { date, time, place, timezone, utcOffsetMinutes } = birth;
  return { date, time, place, timezone, utcOffsetMinutes };
}

export type BirthSummary = ReturnType<typeof birthSummary>;
