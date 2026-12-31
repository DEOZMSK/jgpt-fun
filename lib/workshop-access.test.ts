import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { NextRequest } from "next/server";
import { normalizeBirthInput } from "./astrology/contracts";
import { accountStorageKey } from "./lab-storage";
import { readingAudit } from "./chat-reading-audit";
import { ownerReadingEvidence } from "./chat-interpretation";
import { calculateChatReadingFacts, calculateOwnerSource } from "./chat-reading-calculation";
import { archivedReading, validReadingSource } from "./chat-reading-source";
import { parseClaims } from "./reading-claims";
import { reviewCoverage } from "./reading-factors";

// Only the network boundaries are doubles. Load the real routes in this
// isolated Node test worker after replacing the external SDK factory.
const load = createRequire(import.meta.url);
const origin = "https://jgpt-fun.vercel.app";
const headers = { origin, "sec-fetch-site": "same-origin" };
const project = "synthetic-project";
const owner = "synthetic-owner";
const customer = "synthetic-customer";

test("same-origin workshop routes hide the owner boundary and never disclose validation details", async t => {
  process.env.NEXT_PUBLIC_DESCOPE_PROJECT_ID = project;
  process.env.JGPT_FUN_OWNER_USER_ID = owner;
  t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected network access"); });
  const warn = t.mock.method(console, "warn", () => {});
  const sdk = load("@descope/node-sdk");
  const entry = load.cache[load.resolve("@descope/node-sdk")]!;
  const validate = t.mock.fn(async (value: string, options: { audience: string }) => {
    assert.equal(options.audience, project);
    if (value === "rejected") throw new Error("private provider detail");
    return { token: { sub: value } };
  });
  t.mock.method(entry, "exports", ({ projectId }: { projectId: string }) => {
    assert.equal(projectId, project);
    return { validateSession: validate };
  });
  const { GET } = load("../app/api/astrology/places/route.ts") as typeof import("../app/api/astrology/places/route");
  const { POST } = load("../app/api/astrology/calculate/route.ts") as typeof import("../app/api/astrology/calculate/route");
  function call(value: string, site = origin) {
    const init = { headers: { ...headers, origin: site, cookie: value ? sdk.SessionTokenCookieName + "=" + value : "" } };
    return Promise.all([
      GET(new NextRequest(origin + "/api/astrology/places", init)),
      POST(new NextRequest(origin + "/api/astrology/calculate", { ...init, method: "POST" })),
    ]);
  }
  assert.deepEqual((await call(owner, "https://outside.invalid")).map(r => r.status), [403, 403]);
  assert.equal(validate.mock.callCount(), 0);
  for (const value of ["", customer, "rejected"]) {
    for (const r of await call(value)) {
      assert.equal(r.status, 404);
      assert.equal(r.headers.get("cache-control"), "private, no-store");
      assert.deepEqual(await r.json(), { code: "not_found" });
    }
  }
  // Only an owner gets far enough for query/media-type validation.
  assert.deepEqual((await call(owner)).map(r => r.status), [400, 415]);
  assert.equal(validate.mock.callCount(), 6);
  const log = warn.mock.calls.map(c => c.arguments);
  assert.deepEqual(log, ["missing", "role", "unverified"].flatMap(reason =>
    ["places", "calculation"].map(surface => ["workshop_access_denied", { surface, reason }])));
});

test("private history and chart snapshots stay account-scoped through save, reload and claim review", async t => {
  t.mock.method(globalThis, "fetch", () => { throw new Error("Unexpected network access"); });
  const files = new Map<string, string>();
  const blob = load("@vercel/blob");
  t.mock.method(blob, "put", async (path: string, data: string, options: { access: string; allowOverwrite: boolean }) => {
    assert.equal(options.access, "private");
    assert.equal(options.allowOverwrite, false);
    assert.ok(!files.has(path));
    files.set(path, data);
  });
  t.mock.method(blob, "get", async (path: string, options: unknown) => {
    assert.deepEqual(options, { access: "private", useCache: false });
    const data = files.get(path);
    return data ? { statusCode: 200, stream: new Response(data).body } : null;
  });
  const { saveReadingTurn, readChatTurn } = load("./chat-history-storage.ts") as typeof import("./chat-history-storage");
  const { saveChatReading, readChatReading, chatReadingFingerprint } =
    load("./chat-reading-storage.ts") as typeof import("./chat-reading-storage");
  const key = accountStorageKey(project, owner);
  const other = accountStorageKey(project, customer);
  const birth = { ...normalizeBirthInput({ date: "1996-09-18", time: "14:50:00", timezone: "Asia/Kolkata",
    latitude: 28.61, longitude: 77.21, nodes: "true", accuracy: "exact", place: "Synthetic" }), placeId: null };
  const chartKey = chatReadingFingerprint(birth);
  const now = new Date("2026-12-26T00:00:00.574Z");
  const question = "How should I approach a new job abroad right now?";
  await saveChatReading(key, birth, calculateChatReadingFacts(birth));
  const chart = await readChatReading(key, chartKey, 2);
  assert.ok(chart);
  const source = calculateOwnerSource(chart, question, birth, now);
  assert.ok(validReadingSource(source) && source.selection?.factorMethod);
  const turn = { id: "22222222-1111-4444-8888-111111111111", question, chartKey, source, at: now.toISOString() };
  const archive = archivedReading(chart.facts, source);
  assert.ok(archive);
  const { binding, labels } = ownerReadingEvidence(archive, turn, chart.digest);
  const ref = [...binding.aliases].find(([, id]) => id === "D10-Moon")![0];
  const answer = parseClaims({ claims: [{ text: "Ask about the working conditions.", ids: [ref] }] }, binding, labels);
  await saveReadingTurn(key, { ...turn, ...answer });
  assert.equal(await readChatTurn(other, turn.id, +now), null);
  assert.equal(await readChatReading(other, chartKey, 2), null);
  const saved = await readChatTurn(key, turn.id, +now);
  assert.ok(saved);
  const snapshot = await readChatReading(key, saved.chartKey, 2);
  assert.ok(snapshot);
  const audit = readingAudit(saved, snapshot);
  assert.ok(audit?.format === 2 && audit.claims);
  assert.equal(audit.claims[0].sources[0].id, "D10-Moon");
  assert.equal(reviewCoverage(audit, audit.claims)?.missingTime, true);
  assert.equal(files.size, 2);
});
