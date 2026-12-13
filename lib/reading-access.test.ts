import assert from "node:assert/strict";
import test from "node:test";
import { accountStorageKey } from "./lab-storage";
import { reservationPrefix } from "./chat-reading-storage";
import { readingAccessForAccount as access } from "./reading-access";

const owner = accountStorageKey("lab", "owner");
const tester = accountStorageKey("lab", "tester");
const preview = { VERCEL: "1", VERCEL_ENV: "preview", JGPT_FUN_PILOT_ACCOUNT_KEY: tester };

test("monthly invitation is account-bound, separate from the owner and disabled outside production", () => {
  const invited = accountStorageKey("lab", "invited");
  const env = { ...preview, VERCEL_ENV: "production", JGPT_FUN_ENABLE_PRODUCTION_READINGS: "true",
    JGPT_FUN_OWNER_MONTHLY_READING_LIMIT: "30", JGPT_FUN_MONTHLY_INVITEE_KEY: invited };
  const date = new Date("2026-12-31T23:59:59.999Z");
  const pass = access(false, invited, env, date);
  assert.deepEqual(pass, { kind: "invited-monthly", firstSlot: 1, lastSlot: 5,
    accountKey: invited, month: "2026-12", renewsOn: "2027-01-01" });
  assert.equal(reservationPrefix(pass!), `reading-invited/v1/${invited}/2026-12/`);
  assert.equal(reservationPrefix(access(false, invited, env, new Date(+date + 1))!), `reading-invited/v1/${invited}/2027-01/`);
  assert.equal(reservationPrefix(access(true, owner, env, date)!), `reading-owner/v1/${owner}/2026-12/`);
  assert.equal(reservationPrefix(access(false, tester, env)!), "reading-preview/v1/attempts/");
  assert.equal(access(false, accountStorageKey("other", "invited"), env), null);
  assert.equal(access(false, invited, { ...env, VERCEL_ENV: "preview" }), null);
  assert.equal(access(false, invited, { ...env, JGPT_FUN_ENABLE_PRODUCTION_READINGS: "false" }), null);
  for (const value of [undefined, "", "*", "test@example.test", invited + "," + tester]) {
    assert.equal(access(false, invited, { ...env, JGPT_FUN_MONTHLY_INVITEE_KEY: value }), null);
  }
});

test("admits only the authenticated owner and the invited account to different slots", () => {
  assert.deepEqual(access(true, owner, preview), { kind: "pilot", firstSlot: 1, lastSlot: 6 });
  assert.deepEqual(access(false, tester, preview), { kind: "pilot", firstSlot: 7, lastSlot: 8 });
  assert.equal(access(false, owner, preview), null);
  assert.equal(access(false, accountStorageKey("other-tenant", "tester"), preview), null);
});

test("fails closed without a valid tester and disables inference in production", () => {
  assert.equal(access(false, tester, { ...preview, JGPT_FUN_PILOT_ACCOUNT_KEY: "tester@example.test" }), null);
  assert.deepEqual(access(true, owner, {}), { kind: "pilot", firstSlot: 1, lastSlot: 8 });
  const production = { ...preview, VERCEL_ENV: "production" };
  assert.equal(access(true, owner, production), null);
  assert.equal(access(false, tester, production), null);
});

test("explicit production enablement retains the same owner and tester checks", () => {
  const production = { ...preview, VERCEL_ENV: "production", JGPT_FUN_ENABLE_PRODUCTION_READINGS: "true" };
  assert.deepEqual(access(true, owner, production), { kind: "pilot", firstSlot: 1, lastSlot: 6 });
  assert.deepEqual(access(false, tester, production), { kind: "pilot", firstSlot: 7, lastSlot: 8 });
  assert.equal(access(false, owner, production), null);
});

test("monthly allowance is isolated to the owner and renews at the UTC calendar boundary", () => {
  const production = { ...preview, VERCEL_ENV: "production", JGPT_FUN_ENABLE_PRODUCTION_READINGS: "true",
    JGPT_FUN_OWNER_MONTHLY_READING_LIMIT: "30" };
  assert.deepEqual(access(true, owner, production, new Date("2026-12-31T23:59:59.999Z")),
    { kind: "owner-monthly", firstSlot: 1, lastSlot: 30, accountKey: owner, month: "2026-12", renewsOn: "2027-01-01" });
  assert.deepEqual(access(true, owner, production, new Date("2027-01-01T00:00:00Z")),
    { kind: "owner-monthly", firstSlot: 1, lastSlot: 30, accountKey: owner, month: "2027-01", renewsOn: "2027-02-01" });
  assert.equal(access(false, owner, production), null);
  assert.equal(access(false, tester, production)?.kind, "pilot");
  assert.equal(access(true, owner, { ...production, VERCEL_ENV: "preview" })?.kind, "pilot");
  assert.equal(access(true, owner, { ...production, JGPT_FUN_ENABLE_PRODUCTION_READINGS: "" }), null);
  for (const limit of ["0", "61", "Infinity", "1e1", "3.5"]) {
    assert.equal(access(true, owner, { ...production, JGPT_FUN_OWNER_MONTHLY_READING_LIMIT: limit })?.kind, "pilot");
  }
});
