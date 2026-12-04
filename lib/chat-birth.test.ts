import assert from "node:assert/strict";
import test from "node:test";
import { canonicalChatBirth, parseChatBirth } from "./chat-birth";
import { accountStorageKey } from "./lab-storage";

const city = {
  id: 5106834, name: "New York City", label: "New York City, United States", country: "United States",
  latitude: 40.7143, longitude: -74.006, timezone: "America/New_York",
};
const input = { date: "2000-06-12", time: "10:30", placeId: city.id, cityQuery: "New York", confirmed: true };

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
  assert.throws(() => canonicalChatBirth(parseChatBirth(repeated), city), { code: "ambiguous_time" });
  assert.equal(canonicalChatBirth(parseChatBirth({ ...repeated, utcOffsetMinutes: -300 }), city).utc, "2025-11-02T06:30:00.000Z");
  assert.throws(() => canonicalChatBirth(parseChatBirth({ ...input, date: "2025-03-09", time: "02:30" }), city), { code: "nonexistent_time" });
});

test("separates storage keys by account and authentication project", () => {
  assert.equal(accountStorageKey("project", "person"), accountStorageKey("project", "person"));
  assert.notEqual(accountStorageKey("project", "person"), accountStorageKey("project", "other-person"));
  assert.notEqual(accountStorageKey("project", "person"), accountStorageKey("different-project", "person"));
});
