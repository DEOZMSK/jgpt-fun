import assert from "node:assert/strict";
import test from "node:test";
import { canonicalChatBirth, parseChatBirth, reviewChatTimeZone } from "./chat-birth";
import { formatHistoricalOffset, parseBirthCoordinates, parseHistoricalOffset } from "./birth-coordinates";
import { nearbyPlaceCatalog, parsePlaceCatalog } from "./astrology/place-search";
import { accountStorageKey } from "./lab-storage";

const city = {
  id: 5106834, name: "New York City", label: "New York City, United States", country: "United States",
  latitude: 40.7143, longitude: -74.006, timezone: "America/New_York",
};
const input = { date: "2000-06-12", time: "10:30", placeId: city.id, cityQuery: "New York", confirmed: true, offsetSource: "iana", utcOffsetMinutes: -240 };

test("normalizes a confirmed birth using city coordinates and the historical offset", () => {
  const birth = canonicalChatBirth(parseChatBirth(input), city);
  assert.equal(birth.utc, "2000-06-12T14:30:00.000Z");
  assert.equal(birth.time, "10:30:00");
  assert.equal(birth.utcOffsetMinutes, -240);
  assert.equal(birth.latitude, city.latitude);
});

test("rejects guessed details, account substitutions and unknown catalog cities", () => {
  assert.throws(() => parseChatBirth({ ...input, confirmed: false }), { code: "uncertain_birth" });
  assert.throws(() => parseChatBirth({ ...input, accountId: "another-user" }), { code: "invalid_input" });
  assert.throws(() => parseChatBirth({ ...input, timezone: "Etc/UTC" }), { code: "invalid_input" });
  assert.throws(() => parseChatBirth({ ...input, cityQuery: "" }), { code: "invalid_place" });
  assert.throws(() => canonicalChatBirth(parseChatBirth(input), null), { code: "invalid_place" });
  assert.throws(() => parseChatBirth(input, "1999-12-31"), { code: "invalid_date" });
});

test("requires a confirmed offset in a repeated hour and rejects nonexistent times", () => {
  const repeated = { ...input, date: "2025-11-02", time: "01:30" };
  const candidates = reviewChatTimeZone(parseChatBirth(repeated, undefined, true), city);
  assert.deepEqual(candidates.offsets.toSorted(), [-240, -300].toSorted());
  assert.throws(() => canonicalChatBirth(parseChatBirth({ ...repeated, utcOffsetMinutes: undefined }), city), { code: "uncertain_timezone" });
  assert.throws(() => canonicalChatBirth(parseChatBirth({ ...repeated, utcOffsetMinutes: -360 }), city), { code: "invalid_offset" });
  assert.equal(canonicalChatBirth(parseChatBirth({ ...repeated, utcOffsetMinutes: -300 }), city).utc, "2025-11-02T06:30:00.000Z");
  assert.throws(() => canonicalChatBirth(parseChatBirth({ ...input, date: "2025-03-09", time: "02:30" }), city), { code: "nonexistent_time" });
});

test("uses historical rather than current offsets, and requires independent confirmation before 1970", () => {
  const place = { ...city, name: "Bishkek", label: "Bishkek, Kyrgyzstan", timezone: "Asia/Bishkek", latitude: 42.87, longitude: 74.61 };
  const winter = reviewChatTimeZone(parseChatBirth({ ...input, date: "1995-01-15" }, undefined, true), place);
  const summer = reviewChatTimeZone(parseChatBirth({ ...input, date: "1995-07-15" }, undefined, true), place);
  assert.deepEqual(winter.offsets, [300]);
  assert.deepEqual(summer.offsets, [360]);
  const early = { ...input, date: "1965-01-15", utcOffsetMinutes: 360 };
  assert.equal(reviewChatTimeZone(parseChatBirth(early, undefined, true), place).requiresVerification, true);
  assert.throws(() => canonicalChatBirth(parseChatBirth(early), place), { code: "uncertain_timezone" });
  const corrected = canonicalChatBirth(parseChatBirth({ ...early, offsetSource: "manual", utcOffsetMinutes: 330 }), place);
  assert.equal(corrected.utc, "1965-01-15T05:00:00.000Z");
  assert.equal(corrected.offsetSource, "manual");
});

test("accepts decimal, DMS and combined map text and retains latitude and longitude", () => {
  const decimal = "42.86820, 74.617663";
  const dms = "42°52'05.5\"N 74°37'03.6\"E";
  const expected = { latitude: 42.8682, longitude: 74.617663 };
  assert.deepEqual(parseBirthCoordinates(decimal), expected);
  assert.deepEqual(parseBirthCoordinates(`${decimal} (${dms})`), expected);
  assert.ok(Math.abs(parseBirthCoordinates(dms)!.latitude - expected.latitude) < 0.00001);
  assert.deepEqual(parseBirthCoordinates("12°30′00″S 20°15′00″W"), { latitude: -12.5, longitude: -20.25 });
  assert.equal(parseBirthCoordinates("91, 0"), null);
  assert.equal(parseBirthCoordinates("42°60'00\"N 74°37'00\"E"), null);
  assert.equal(parseBirthCoordinates(`40, 74 (${dms})`), null);
  const saved = canonicalChatBirth(parseChatBirth({ ...input, placeId: null, cityQuery: undefined, coordinates: decimal,
    positionSource: "coordinates", exactCoordinates: true, offsetSource: "manual", utcOffsetMinutes: 360 }), null);
  assert.deepEqual({ latitude: saved.latitude, longitude: saved.longitude }, expected);
  assert.equal(saved.utc, "2000-06-12T04:30:00.000Z");
  assert.equal(saved.positionSource, "coordinates");
});

test("keeps the birth position independent of the nearby time-zone reference", () => {
  const mapInput = { ...input, cityQuery: undefined, coordinates: "40.70123, -74.012345", positionSource: "coordinates" };
  const suggestion = reviewChatTimeZone(parseChatBirth(mapInput, undefined, true), city);
  assert.deepEqual(suggestion.position, { source: "coordinates", latitude: 40.70123, longitude: -74.012345 });
  assert.equal(suggestion.timezone, city.timezone);
  assert.throws(() => parseChatBirth(mapInput), { code: "uncertain_coordinates" });
  assert.throws(() => parseChatBirth({ ...mapInput, exactCoordinates: "true" }), { code: "uncertain_coordinates" });
  const exact = canonicalChatBirth(parseChatBirth({ ...mapInput, exactCoordinates: true }), city);
  const approximate = canonicalChatBirth(parseChatBirth({ ...mapInput, positionSource: "city" }), city);
  assert.deepEqual([exact.latitude, exact.longitude, exact.positionSource], [40.70123, -74.012345, "coordinates"]);
  assert.deepEqual([approximate.latitude, approximate.longitude, approximate.positionSource], [city.latitude, city.longitude, "city"]);
  assert.equal(exact.utc, approximate.utc);
  assert.throws(() => parseChatBirth({ ...mapInput, positionSource: "city", placeId: null }), { code: "invalid_place" });
  assert.throws(() => canonicalChatBirth(parseChatBirth({ ...mapInput, exactCoordinates: true }), null), { code: "invalid_place" });
});

test("the chart engine uses the chosen point and the saved UTC instant", async () => {
  const { calculateChatReadingFacts } = await import("./chat-reading-calculation");
  const mapInput = { ...input, cityQuery: undefined, coordinates: "40.70123, -74.012345", positionSource: "coordinates", exactCoordinates: true };
  const exact = canonicalChatBirth(parseChatBirth(mapInput), city);
  const approximate = canonicalChatBirth(parseChatBirth({ ...mapInput, positionSource: "city" }), city);
  const exactFacts = calculateChatReadingFacts(exact);
  const cityFacts = calculateChatReadingFacts(approximate);
  assert.notEqual(exactFacts.natal.find((fact) => fact.name === "Lagna")?.longitude, cityFacts.natal.find((fact) => fact.name === "Lagna")?.longitude);
  assert.deepEqual(exactFacts.vimshottari, cityFacts.vimshottari);

  const manual = canonicalChatBirth(parseChatBirth({ ...mapInput, time: "09:30", offsetSource: "manual", utcOffsetMinutes: -300 }), city);
  assert.equal(manual.utc, exact.utc);
  assert.deepEqual(calculateChatReadingFacts(manual), exactFacts);
});

test("ranks nearby locations by distance and leaves distant points unresolved", () => {
  const row = (id: number, name: string, lat: number, lon: number) => [id,name,name,"",lat,lon,"P","PPL","KG","","01","","","",2500,"","","Asia/Bishkek","2025-01-01"].join("\t");
  const catalog = parsePlaceCatalog([row(1,"Far",42.5,74.6),row(2,"Near",42.87,74.61),row(3,"Outside",45,75)].join("\n"), "");
  assert.deepEqual(nearbyPlaceCatalog(catalog, 42.8682, 74.617663).map((place) => place.id), [2, 1]);
  assert.deepEqual(nearbyPlaceCatalog(catalog, 0, 0), []);
});

test("handles verified offsets including half hours and historical seconds", () => {
  assert.equal(parseHistoricalOffset("UTC+05:30"), 330);
  assert.equal(parseHistoricalOffset("−04:30"), -270);
  assert.equal(parseHistoricalOffset("+14:01"), null);
  assert.equal(formatHistoricalOffset(parseHistoricalOffset("+05:41:16")!), "UTC+05:41:16");
});

test("separates storage keys by account and authentication project", () => {
  assert.equal(accountStorageKey("project", "person"), accountStorageKey("project", "person"));
  assert.notEqual(accountStorageKey("project", "person"), accountStorageKey("project", "other-person"));
  assert.notEqual(accountStorageKey("project", "person"), accountStorageKey("different-project", "person"));
});
