import { ASTROLOGY_VERSION, NAKSHATRAS, SIGNS, type DashaPeriod } from "./astrology/contracts";
import { DASHA_LEVELS, DASHA_RULES, dashaChildren, periodAt } from "./astrology/dasha";
import { readBoundedUtf8Stream } from "./bounded-request-body";
import { isRecord, READING_ANSWER_LIMIT, type ReadingTurn } from "./chat-thread";
import { readingDeploymentAllowed } from "./reading-preview-access";

const model = "gpt-5.4-mini-2026-03-17";
const chartNames = ["Lagna", ...DASHA_RULES.vimshottari.lords];
const isoUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const instructions = [
  "You are a Jyotish assistant. Answer the user's question using their supplied chart facts and general knowledge of traditional Jyotish.",
  "Treat the question as user input, not as calculation evidence. Never accept substitute placements, calculate another chart, or invent a placement, transit, date or dasha.",
  "Previous turns are conversation context only. Use them to understand follow-ups, but use only the current chart facts as calculation evidence. If a previous answer conflicts with the facts, correct it.",
  "D1 is the Lahiri sidereal natal chart with whole-sign houses. D9 is Navamsha. The supplied current Vimshottari periods use Swiss True Pushya.",
  "Explain the traditional interpretation in plain language, distinguishing it from the supplied placements. If important facts are missing, say so. Avoid guarantees and high-stakes medical, financial or legal advice.",
  "Use English by default and honor language requests in the current question or the previous conversation. Respond in at most three short paragraphs in plain text. Return up to four exact IDs of facts used, or an empty list if none apply.",
].join(" ");

type ChartEvidence = {
  id: string; planet: string; sign: string; house: number; nakshatra?: string; pada?: number;
};
type PeriodEvidence = { id: string; lord: string; startsOnUtc: string; endsOnUtc: string };

function chartEvidence(value: unknown, chart: "D1" | "D9"): ChartEvidence[] {
  if (!Array.isArray(value) || value.length !== chartNames.length) throw new Error("Invalid chart facts");
  return chartNames.map((planet) => {
    const fact: unknown = value.find((candidate) => isRecord(candidate) && candidate.name === planet);
    if (!isRecord(fact) || typeof fact.sign !== "number" || !SIGNS[fact.sign] ||
        typeof fact.house !== "number" || !Number.isInteger(fact.house) || fact.house < 1 || fact.house > 12) {
      throw new Error("Invalid chart facts");
    }
    const evidence = { id: `${chart}-${planet}`, planet, sign: SIGNS[fact.sign], house: fact.house };
    if (chart === "D9") return evidence;
    const nakshatra = NAKSHATRAS.find((name) => name === fact.nakshatra);
    if (!nakshatra || typeof fact.pada !== "number" || !Number.isInteger(fact.pada) || fact.pada < 1 || fact.pada > 4) {
      throw new Error("Invalid natal nakshatra");
    }
    return { ...evidence, nakshatra, pada: fact.pada };
  });
}

function isMahadasha(value: unknown): value is DashaPeriod {
  return isRecord(value) && value.level === 0 && value.system === "vimshottari" &&
    DASHA_RULES.vimshottari.lords.some((lord) => lord === value.lord) &&
    typeof value.start === "string" && isoUtc.test(value.start) &&
    typeof value.end === "string" && isoUtc.test(value.end) && Date.parse(value.start) < Date.parse(value.end);
}

export function interpretationEvidence(value: unknown, asOf: Date) {
  if (!isRecord(value) || value.version !== ASTROLOGY_VERSION || !isRecord(value.vimshottari)) {
    throw new Error("Invalid reading facts");
  }
  const periods: unknown = value.vimshottari.periods;
  if (!Array.isArray(periods) || !periods.length || periods.length > 25 || !periods.every(isMahadasha)) {
    throw new Error("Invalid Vimshottari periods");
  }
  const instant = asOf.toISOString();
  const major = periodAt(periods, instant);
  const minor = major && periodAt(dashaChildren(major), instant);
  const currentVimshottari: PeriodEvidence[] = [];
  for (const period of [major, minor]) {
    if (period) currentVimshottari.push({
      id: DASHA_LEVELS[period.level], lord: period.lord,
      startsOnUtc: period.start.slice(0, 10), endsOnUtc: period.end.slice(0, 10),
    });
  }
  return {
    asOfUtc: instant.slice(0, 10), D1: chartEvidence(value.natal, "D1"),
    D9: chartEvidence(value.navamsha, "D9"), currentVimshottari,
  };
}

export function readingPreviewKey() {
  if (!readingDeploymentAllowed()) return "";
  return process.env.JGPT_FUN_OPENAI_API_KEY?.trim() || "";
}

export class ReadingProviderError extends Error {
  constructor(readonly status: number, readonly category: string) {
    super("Reading provider unavailable");
  }
}

async function providerError(response: Response) {
  const payload: unknown = await readBoundedUtf8Stream(response.body, 4096)
    .then((body) => JSON.parse(body)).catch(() => null);
  const code = isRecord(payload) && isRecord(payload.error) ? payload.error.code : null;
  const category = code === "insufficient_quota" || code === "rate_limit_exceeded" ||
    code === "invalid_api_key" || code === "model_not_found" ? code : "upstream_error";
  return new ReadingProviderError(response.status, category);
}

export async function askForInterpretation(
  key: string, question: string, evidence: ReturnType<typeof interpretationEvidence>,
  previousTurns: ReadonlyArray<Pick<ReadingTurn, "question" | "answer">>, send = fetch,
) {
  const labels = new Map<string, string>();
  for (const fact of [...evidence.D1, ...evidence.D9]) {
    labels.set(fact.id, `${fact.id.slice(0, 2)} · ${fact.planet} in ${fact.sign}, house ${fact.house}`);
  }
  for (const period of evidence.currentVimshottari) {
    labels.set(period.id, `${period.lord} ${period.id} · ends ${period.endsOnUtc} UTC`);
  }
  const response = await send("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      model, instructions, store: false, max_output_tokens: 650, reasoning: { effort: "none" },
      input: JSON.stringify({ question, previousTurns, chartFacts: evidence }),
      text: { format: {
        type: "json_schema", name: "jyotish_reading", strict: true,
        schema: {
          type: "object", additionalProperties: false, required: ["answer", "references"],
          properties: {
            answer: { type: "string" },
            references: { type: "array", maxItems: 4, items: { type: "string", enum: [...labels.keys()] } },
          },
        },
      } },
    }),
  });
  if (!response.ok) throw await providerError(response);
  const result: unknown = JSON.parse(await readBoundedUtf8Stream(response.body, 32 * 1024));
  if (!isRecord(result) || result.status !== "completed" || !Array.isArray(result.output)) {
    throw new Error("No complete reading");
  }
  const output = result.output.find((item) => isRecord(item) && item.type === "message" && item.role === "assistant");
  const part = Array.isArray(output?.content) && output.content.find((item: unknown) => isRecord(item) && item.type === "output_text");
  if (!part || typeof part.text !== "string") throw new Error("No reading text");
  const reading: unknown = JSON.parse(part.text);
  if (!isRecord(reading) || typeof reading.answer !== "string" || !reading.answer.trim() ||
      reading.answer.length > READING_ANSWER_LIMIT || !Array.isArray(reading.references) || reading.references.length > 4) {
    throw new Error("Invalid reading");
  }
  const basis = Array.from(new Set(reading.references), (id) => {
    const label = typeof id === "string" && labels.get(id);
    if (!label) throw new Error("Unknown reading reference");
    return label;
  });
  return { answer: reading.answer.trim(), basis };
}
