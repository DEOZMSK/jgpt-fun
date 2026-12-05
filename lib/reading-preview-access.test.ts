import assert from "node:assert/strict";
import test from "node:test";
import { accountStorageKey } from "./lab-storage";
import { readingPreviewAccess } from "./reading-preview-access";

const owner = accountStorageKey("lab", "owner");
const tester = accountStorageKey("lab", "tester");
const preview = { VERCEL: "1", VERCEL_ENV: "preview", JGPT_FUN_PILOT_ACCOUNT_KEY: tester };

test("admits only the authenticated owner and the invited account to different slots", () => {
  assert.deepEqual(readingPreviewAccess(true, owner, preview), { firstSlot: 1, lastSlot: 6 });
  assert.deepEqual(readingPreviewAccess(false, tester, preview), { firstSlot: 7, lastSlot: 8 });
  assert.equal(readingPreviewAccess(false, owner, preview), null);
  assert.equal(readingPreviewAccess(false, accountStorageKey("other-tenant", "tester"), preview), null);
});

test("fails closed without a valid tester and disables inference in production", () => {
  assert.equal(readingPreviewAccess(false, tester, { ...preview, JGPT_FUN_PILOT_ACCOUNT_KEY: "tester@example.test" }), null);
  assert.deepEqual(readingPreviewAccess(true, owner, {}), { firstSlot: 1, lastSlot: 8 });
  const production = { ...preview, VERCEL_ENV: "production" };
  assert.equal(readingPreviewAccess(true, owner, production), null);
  assert.equal(readingPreviewAccess(false, tester, production), null);
});

test("explicit production enablement retains the same owner and tester checks", () => {
  const production = { ...preview, VERCEL_ENV: "production", JGPT_FUN_ENABLE_PRODUCTION_READINGS: "true" };
  assert.deepEqual(readingPreviewAccess(true, owner, production), { firstSlot: 1, lastSlot: 6 });
  assert.deepEqual(readingPreviewAccess(false, tester, production), { firstSlot: 7, lastSlot: 8 });
  assert.equal(readingPreviewAccess(false, owner, production), null);
});
