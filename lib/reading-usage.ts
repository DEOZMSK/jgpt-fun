import { isReadingTurnId, isRecord } from "./chat-thread";

// Immutable rate version. Add a new version when list prices change.
// https://developers.openai.com/api/docs/models/gpt-5.4-mini
export const standardRate = {
  id: "mini-standard-2026-12-13", model: "gpt-5.4-mini-2026-03-17",
  // Billionths of a USD per token. Never round individual charges to cents.
  input: 750, cached: 75, output: 4500,
} as const;

type Counts = { input: number; cached: number; output: number };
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
};

function count(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= 1_000_000;
}

function counts(input: unknown, cached: unknown, output: unknown): Counts | null {
  if (!count(input) || !count(cached) || !count(output) || cached > input) return null;
  return { input, cached, output };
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
  const tokens = counts(usage.input_tokens, details.cached_tokens, usage.output_tokens);
  const supported = model === standardRate.model && tier === "default" &&
    (details.cache_write_tokens === undefined || details.cache_write_tokens === 0);
  return { model, tier, tokens, rate: supported ? standardRate.id : null };
}

export function usageCost(entry: Meter) {
  const { tokens, model, tier, rate } = entry;
  if (!tokens || rate !== standardRate.id || model !== standardRate.model || tier !== "default") return null;
  const input = (tokens.input - tokens.cached) * standardRate.input;
  const cached = tokens.cached * standardRate.cached;
  const output = tokens.output * standardRate.output;
  return { input, cached, output, total: input + cached + output };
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
  const tokens = isRecord(t) ? counts(t.input, t.cached, t.output) : null;
  if (t !== null && !tokens) throw new Error("Invalid token counts");
  return { at: value.at, owner: value.owner, saved: value.saved, ownerTurn: value.ownerTurn,
    tokens, rate: value.rate, model: value.model, tier: value.tier };
}
