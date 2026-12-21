import { createHash } from "node:crypto";
import { calculateChatReadingFacts, calculateReadingSource } from "./chat-reading-calculation";
import { planReading } from "./chat-reading-plan";
import { archivedReading, validReadingSource } from "./chat-reading-source";
import { comparisonModels, comparisonOutput, interpretationEvidence, readingPayload } from "./chat-interpretation";
import { astraRate, standardRate, usageCost } from "./reading-usage";
import type { ComparisonResult } from "./model-comparison";

const dates = ["2027-01-01", "2027-07-01"];
const question = "I have a new job offer abroad. How would moving on January 1, 2027 compare with waiting until July 1, 2027 for my career and relationship? Use the supplied snapshots only.";
export const trialBudget = 2_000_000_000; // nano-USD, one series, never refreshed by calendar month
export type TrialStep = "short" | "deep";
export type TrialRun = { at: string; fingerprint: string; reserved: number; rows: ComparisonResult[] };

export function syntheticBirth() {
  // Same synthetic Greenwich case as the engine baseline. Never read a customer profile.
  return { date: "2000-01-01", time: "12:00:00", place: "Synthetic Greenwich",
    latitude: 51.48, longitude: 0, timezone: "Etc/UTC", utcOffsetMinutes: 0,
    utc: "2000-01-01T12:00:00.000Z", nodes: "true", accuracy: "exact", placeId: null } as const;
}

export function trialFacts() {
  const birth = syntheticBirth();
  const facts = calculateChatReadingFacts(birth);
  const digest = createHash("sha256").update(JSON.stringify(facts)).digest("hex");
  const labels = new Map<string, string>();
  const samples = dates.map(day => {
    const now = new Date(day + "T12:00:00Z");
    const plan = planReading(`D9 D10 Vimshottari Yogini transits ${day} 12:00 UTC`, now, birth.timezone);
    const source = calculateReadingSource({ facts, digest }, plan, birth, now);
    const archive = validReadingSource(source) && archivedReading(facts, source);
    if (!archive || archive.notices.length || archive.transit?.kind !== "moment" ||
        archive.transit.at !== now.toISOString() || archive.dashas.length !== 2 ||
        archive.dashas.some(d => d.periods.length < 2)) throw new Error("Incomplete trial evidence");
    const { evidence, labels: names } = interpretationEvidence(archive);
    const dated = (id: string) => day + "/" + id;
    for (const [id, label] of names) {
      if (id.startsWith("D")) labels.set(id, label);
      else labels.set(dated(id), day + " · " + label);
    }
    const { charts, dashas, transits, notices } = evidence;
    if (transits?.kind !== "moment") throw new Error("Missing transit");
    const snapshot = {
      dashas: dashas.map(d => ({ ...d, periods: d.periods.map(p => ({ ...p, id: dated(p.id) })) })),
      transits: { ...transits, positions: transits.positions.map(p => ({ ...p, id: dated(p.id) })) },
      notices,
    };
    return { charts, snapshot };
  });
  const evidence = { charts: samples[0].charts, snapshots: samples.map(s => s.snapshot) };
  const input = { evidence, labels };
  const fingerprint = createHash("sha256").update(JSON.stringify({ question, evidence, digest })).digest("hex");
  return { question, input, fingerprint, version: facts.version, engine: facts.engineVersion };
}

// The payload is server-generated and fixed. Bound text by UTF-8 bytes, including the
// entire schema and enum, plus headroom for framing. Price every Astra input at the
// most expensive short-context cache-write rate, and include all reasoning tokens.
export function trialLimits(test: ReturnType<typeof trialFacts>) {
  const cost = (model: typeof comparisonModels[number], deep: boolean) => {
    const bytes = Buffer.byteLength(readingPayload(test.question, test.input, [], model, deep));
    const upper = bytes + 8192;
    if (upper > 34000) throw new Error("Trial input too large");
    const rate = model === standardRate.model ? standardRate : astraRate;
    return upper * ("write12" in rate ? rate.write12 : rate.input) +
      comparisonOutput[deep ? "deep" : "short"] * rate.output;
  };
  const short = cost(standardRate.model, false) + cost(astraRate.model, false);
  const deep = cost(astraRate.model, true);
  if (short + deep > trialBudget) throw new Error("Trial budget exceeded");
  return { short, deep };
}

export function canRunDeep(pair: TrialRun | null, fingerprint: string, reserve: number) {
  if (!pair || pair.fingerprint !== fingerprint || pair.rows.length !== 2) return false;
  let spent = 0;
  for (const row of pair.rows) {
    const price = usageCost(row.usage);
    if (!price || !row.answer || row.error || !row.basis.length) return false;
    spent += price.total;
  }
  return spent <= pair.reserved && spent + reserve <= trialBudget;
}
