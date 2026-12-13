import assert from "node:assert/strict";
import test from "node:test";
import { measureResponse, parseUsageEntry, usageCost, usageSummary } from "./reading-usage";

const response = { model: "gpt-5.4-mini-2026-03-17", service_tier: "default",
  usage: { input_tokens: 2000, input_tokens_details: { cached_tokens: 1000 },
    output_tokens: 500, output_tokens_details: { reasoning_tokens: 100 } } };
const entry = { ...measureResponse(response), at: "2026-12-13T03:04:05.000Z",
  saved: true, owner: false, ownerTurn: null };

test("uses actual token counts, subtracting cached input and counting reasoning only once", () => {
  assert.deepEqual(usageCost(entry), { input: 750000, cached: 75000, writes: 0, output: 2250000, total: 3075000 });
  assert.equal(usageCost({ ...entry, tokens: { input: 1, cached: 1, output: 0 } })?.total, 75);
  assert.equal(usageCost({ ...entry, tokens: { input: 1, cached: 0, output: 0 } })?.total, 750);
});

test("Astra accounts for cache writes, reads and output without double charging", () => {
  const sample = { model: "gpt-6.3-astra", service_tier: "default", usage: { input_tokens: 12000,
    input_tokens_details: { cached_tokens: 4000, cache_write_tokens: 7000,
      cache_write_tokens_details: { ttl_30m_tokens: 5000, ttl_12h_tokens: 2000 } }, output_tokens: 100 } };
  const meter = measureResponse(sample);
  assert.deepEqual(usageCost(meter), { input: 8000000, cached: 1600000, writes: 90000000, output: 4000000, total: 103600000 });
  const saved = parseUsageEntry({ ...entry, ...meter, comparison: true, owner: true }, "2026-12");
  assert.equal(saved.comparison, true);
  assert.deepEqual(usageCost(saved), usageCost(meter));
  assert.equal(usageCost(measureResponse({ ...sample, service_tier: "priority" })), null);
  assert.equal(usageCost(measureResponse({ ...sample, usage: { ...sample.usage, input_tokens: 272001 } })), null);
  sample.usage.input_tokens_details.cache_write_tokens = 8000;
  assert.equal(usageCost(measureResponse(sample)), null);
});

test("missing and inconsistent usage and unfamiliar rates never turn into a zero charge", () => {
  for (const value of [null, {}, { ...response, model: "other" }, { ...response, service_tier: "flex" },
    { ...response, usage: { ...response.usage, input_tokens_details: {} } },
    { ...response, usage: { ...response.usage, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 10 } } },
    ...[-1, 1.5, "2", 999, Infinity].map(n => ({ ...response, usage: { ...response.usage, input_tokens: n } }))]) {
    assert.equal(usageCost(measureResponse(value)), null);
  }
  assert.equal(usageSummary([{ ...entry, rate: null }]).total, null);
});

test("includes failed attempts in spend but excludes them from successful answer average", () => {
  assert.deepEqual(usageSummary([entry, { ...entry, saved: false }, { ...entry, rate: null }]),
    { total: 6150000, saved: 2, unknown: 1, average: 3075000, savedPriced: 1 });
});

test("report allowlists fields and rejects customer links, cross-month data and invalid counts", () => {
  assert.deepEqual(parseUsageEntry({ ...entry, question: "private", chartKey: "ignored" }, "2026-12"), entry);
  assert.throws(() => parseUsageEntry({ ...entry, ownerTurn: "11111111-1111-4111-8111-111111111111" }, "2026-12"));
  assert.throws(() => parseUsageEntry(entry, "2026-11"));
  assert.throws(() => parseUsageEntry({ ...entry, tokens: { input: 1, cached: 2, output: 1 } }, "2026-12"));
});
