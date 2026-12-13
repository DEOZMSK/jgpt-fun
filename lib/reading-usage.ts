import { isReadingTurnId, isRecord } from "./chat-thread";

// Immutable rate version. Add a new version when list prices change.
// https://developers.openai.com/api/docs/models/gpt-5.4-mini
export const standardRate = {
  id: "mini-standard-2026-12-13", model: "gpt-5.4-mini-2026-03-17",
  // Billionths of a USD per token. Never round individual charges to cents.
  input: 750, cached: 75, output: 4500,
} as const;

// https://developers.openai.com/api/docs/models/gpt-6.3-astra
export const astraRate = {
  id: "astra-standard-2026-12-13", model: "gpt-6.3-astra",
  input: 8000, cached: 400, write30: 10000, write12: 20000, output: 40000,
} as const;

type Counts = { input: number; cached: number; output: number; write30?: number; write12?: number };
type Meter = {
  model: string;
  tier: string;
  tokens: Counts | null;
  rate: string | null;
};
export type UsageEntry = Meter & {
  at: string;
  owner: boolean;
  saved: boolean;
  ownerTurn: string | null;
  comparison?: true;
};

function count(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= 1_000_000;
}

function counts(input: unknown, cached: unknown, output: unknown, write30: unknown = 0, write12: unknown = 0): Counts | null {
  if (!count(input) || !count(cached) || !count(output) || !count(write30) || !count(write12) ||
      cached + write30 + write12 > input) return null;
  return { input, cached, output, ...(write30 || write12 ? { write30, write12 } : {}) };
}

function label(s: unknown): s is string {
  return typeof s === "string" && /^[a-z0-9][a-z0-9_.-]{0,79}$/.test(s);
}

export function measureResponse(payload: unknown): Meter {
  const result = isRecord(payload) ? payload : {};
  const usage = isRecord(result.usage) ? result.usage : {};
  const details = isRecord(usage.input_tokens_details) ? usage.input_tokens_details : {};
  const model = label(result.model) ? result.model : "unknown";
  const tier = label(result.service_tier) ? result.service_tier : "unknown";
  const writes = details.cache_write_tokens === undefined ? 0 : details.cache_write_tokens;
  const split = details.cache_write_tokens_details;
  // No extended retention requested. Older payloads only report the 30-minute count.
  const short = isRecord(split) ? split.ttl_30m_tokens : writes;
  const long = isRecord(split) ? split.ttl_12h_tokens : 0;
  const tokens = count(short) && count(long) && short + long === writes
    ? counts(usage.input_tokens, details.cached_tokens, usage.output_tokens, short, long) : null;
  const rate = tier !== "default" || !tokens ? null :
    model === standardRate.model && writes === 0 ? standardRate.id :
    isAstra(model) && tokens.input <= 272000 ? astraRate.id : null;
  return { model, tier, tokens, rate };
}

function isAstra(model: string) {
  return /^gpt-6\.3-astra(?:-\d{4}-\d{2}-\d{2})?$/.test(model);
}

export function usageCost(entry: Meter) {
  const { tokens, model, tier, rate } = entry;
  if (!tokens || tier !== "default") return null;
  const { write30 = 0, write12 = 0 } = tokens;
  const prices = rate === standardRate.id && model === standardRate.model && !write30 && !write12 ? standardRate :
    rate === astraRate.id && isAstra(model) && tokens.input <= 272000 ? astraRate : null;
  if (!prices) return null;
  const input = (tokens.input - tokens.cached - write30 - write12) * prices.input;
  const cached = tokens.cached * prices.cached;
  const writes = write30 * astraRate.write30 + write12 * astraRate.write12;
  const output = tokens.output * prices.output;
  return { input, cached, writes, output, total: input + cached + writes + output };
}

export function usageSummary(entries: UsageEntry[]) {
  let total = 0, priced = 0, saved = 0, savedCost = 0, savedPriced = 0;
  for (const entry of entries) {
    if (entry.saved) saved++;
    const cost = usageCost(entry);
    if (!cost) continue;
    total += cost.total;
    priced++;
    if (entry.saved) {
      savedCost += cost.total;
      savedPriced++;
    }
  }
  return { total: priced ? total : null, saved, unknown: entries.length - priced,
    average: savedPriced ? savedCost / savedPriced : null, savedPriced };
}

export function parseUsageEntry(value: unknown, month: string): UsageEntry {
  if (!isRecord(value) || typeof value.at !== "string" || !value.at.startsWith(month + "-") ||
      !Number.isFinite(Date.parse(value.at)) || new Date(value.at).toISOString() !== value.at ||
      typeof value.owner !== "boolean" || typeof value.saved !== "boolean" ||
      !(value.ownerTurn === null || (value.owner && value.saved && isReadingTurnId(value.ownerTurn))) ||
      !label(value.model) || !label(value.tier) || !(value.rate === null || label(value.rate))) {
    throw new Error("Invalid usage record");
  }
  const t = value.tokens;
  const tokens = isRecord(t) ? counts(t.input, t.cached, t.output, t.write30, t.write12) : null;
  if (t !== null && !tokens) throw new Error("Invalid token counts");
  return { at: value.at, owner: value.owner, saved: value.saved, ownerTurn: value.ownerTurn,
    tokens, rate: value.rate, model: value.model, tier: value.tier,
    ...(value.comparison === true && value.owner && !value.ownerTurn ? { comparison: true } : {}) };
}
