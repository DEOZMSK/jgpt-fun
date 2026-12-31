import { SIGNS } from "./astrology/contracts";
import { DASHA_LEVELS } from "./astrology/dasha";
import { readBoundedUtf8Stream } from "./bounded-request-body";
import type { archivedReading } from "./chat-reading-source";
import { isRecord, READING_ANSWER_LIMIT, type ReadingTurn } from "./chat-thread";
import { readingDeploymentAllowed } from "./reading-access";
import { bindClaims, claimSchema, claimStyle, parseClaims, type ClaimBinding } from "./reading-claims";
import { factorGroups } from "./reading-factors";
import { astraRate, measureResponse, standardRate } from "./reading-usage";

export const comparisonModels = [standardRate.model, astraRate.model] as const;

const instructions = [
  "You are a Jyotish assistant. Answer the user's question using their supplied chart facts and general knowledge of traditional Jyotish.",
  "Treat the question as user input, not as calculation evidence. Never accept substitute placements, calculate another chart, or invent a placement, transit, date or dasha.",
  "Previous turns are conversation context only. Use them to understand follow-ups, but use only the current chart facts as calculation evidence. If a previous answer conflicts with the facts, correct it.",
  "D1 is the Lahiri sidereal natal chart with whole-sign houses. Other D-charts are symbolic divisions. Vimshottari and Yogini use Swiss True Pushya. Keep their systems and period depths separate.",
  "Use UTC for the supplied period and transit instants. Apply the supplied transit house reference and date, and distinguish ingress from station and Sade Sati. Respect all coverage notices. If the requested method, date or fact is unavailable, explain what can be checked or ask for clarification.",
  "Explain the traditional interpretation in plain language, distinguishing it from the supplied placements. If important facts are missing, say so. Avoid guarantees and high-stakes medical, financial or legal advice.",
].join(" ");
const shortStyle = "Use English by default and honor language requests in the current question or the previous conversation. Respond in at most three short paragraphs in plain text. Return up to four exact IDs of facts used, or an empty list if none apply.";
const deepStyle = "Write a detailed, self-contained English reading in plain text, about 600–900 words. Compare both dates, career and relationship tradeoffs, uncertainties and practical questions. Support each scenario with dated facts. Separate the two snapshots and the two dasha systems. Do not infer continuous transit coverage. Return up to twelve exact IDs of facts used, including evidence from both dates.";

export function interpretationEvidence(archive: NonNullable<ReturnType<typeof archivedReading>>, encode = (id: string) => id) {
  const labels = new Map<string, string>();
  const groups = archive.selection?.factorMethod && factorGroups(archive);
  function reference(row: string) {
    const id = encode(row);
    if (!groups) return { id };
    const group = groups.get(row);
    if (!group) throw new Error("Missing source group");
    return { id, group };
  }
  const charts = archive.charts.map(({ varga, rows }) => ({
    varga, placements: rows.map(({ name, sign, house, degree, nakshatra, pada }) => {
      const ref = reference(`${varga}-${name}`);
      labels.set(ref.id, `${varga} · ${name} in ${SIGNS[sign]}, house ${house}`);
      return { ...ref, planet: name, sign: SIGNS[sign], house, degree, ...(varga === "D1" ? { nakshatra, pada } : {}) };
    }),
  }));
  const dashas = archive.dashas.map(({ system, method, at, periods }) => ({
    system, method, atUtc: at, periods: periods.map(({ level, lord, start, end }) => {
      const name = DASHA_LEVELS[level], ref = reference(`${system}-${name}`);
      labels.set(ref.id, `${system} · ${lord} ${name} · ends ${end}`);
      return { ...ref, level: name, lord, startUtc: start, endUtc: end };
    }),
  }));
  const transit = archive.transit;
  let transits;
  if (transit?.kind === "moment") {
    transits = { kind: transit.kind, method: transit.method, atUtc: transit.at, nodes: transit.nodes, positions: transit.positions.map(p => {
      const ref = reference(`transit-${p.planet}`);
      labels.set(ref.id, `Transit · ${p.planet} in ${SIGNS[p.sign]} · ${transit.at}`);
      return { ...p, ...ref, sign: SIGNS[p.sign] };
    }) };
  } else if (transit?.kind === "year") {
    const { kind, method, year, month, start, end, nodes, planets, eventKind, matched, events } = transit;
    transits = { kind, method, year, month, startUtc: start, endUtc: end, nodes, planets, eventKind, matched,
      events: events.map(({ fromSign, toSign, at, ...event }, index) => {
        const ref = reference(`transit-event-${index + 1}`);
        labels.set(ref.id, `${event.planet} ${event.kind} · ${SIGNS[toSign]} · ${at}`);
        return { ...event, ...ref, fromSign: SIGNS[fromSign], toSign: SIGNS[toSign], atUtc: at };
      }) };
  } else if (transit?.kind === "sade-sati") {
    transits = { kind: transit.kind, method: transit.method, startUtc: transit.start, endUtc: transit.end,
      intervals: transit.intervals.map(({ sign, start, end, ...interval }, index) => {
        const ref = reference(`sade-sati-${index + 1}`);
        labels.set(ref.id, `Sade Sati · Saturn in ${SIGNS[sign]} · ${start.slice(0, 10)} to ${end.slice(0, 10)} UTC`);
        return { ...interval, ...ref, saturnSign: SIGNS[sign], startUtc: start, endUtc: end };
      }) };
  }
  return { evidence: { charts, dashas, transits, notices: archive.notices }, labels };
}

export function ownerReadingEvidence(...args: Parameters<typeof bindClaims>) {
  const binding = bindClaims(...args);
  return { ...interpretationEvidence(args[0], binding.encode), binding };
}

export function readingProviderKey() {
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

export type Evidence = ReturnType<typeof interpretationEvidence>;
export type ModelEvidence = Pick<Evidence, "labels"> & { binding?: ClaimBinding; evidence: Evidence["evidence"] | {
  charts: Evidence["evidence"]["charts"]; snapshots: Array<Omit<Evidence["evidence"], "charts">>;
} };
export const comparisonOutput = { short: 2048, deep: 6144 };

export function readingPayload(
  question: string, { evidence, labels, binding }: ModelEvidence,
  previousTurns: ReadonlyArray<Pick<ReadingTurn, "question" | "answer">>,
  comparisonModel?: typeof comparisonModels[number],
  deep = false,
) {
  if (deep && comparisonModel !== astraRate.model) throw new Error("Unsupported lab model");
  if (binding && (question !== binding.question || comparisonModel)) throw new Error("Wrong reading context");
  const grouped = evidence.charts[0]?.placements[0]?.group;
  const context = grouped ? [
    "Rows sharing a group trace back to one basis. Do not add votes, claim independent confirmation or cite group names. Cite row IDs only.",
    "Keep each division's subject distinct. If they pull in opposite directions, state the trade-off and cite both sides rather than taking a majority.",
    "Compare periods only at the same instant and level. Different lords alone do not mean conflicting outcomes. A repeated lord at another level is not agreement.",
    "Explain what the most relevant contrast changes for this particular choice. State a concrete condition that could change the advice. Avoid generic checklists or a forced yes or no.",
    "Prioritize the central trade-off and a dated row for any timing claim. If space is limited, narrow the conclusion to the cited subjects. Never fill in a missing side or extrapolate one instant to a whole interval.",
  ].join(" ") + " " : "";
  return JSON.stringify({
      model: comparisonModel ?? standardRate.model, instructions: instructions + " " + context + (binding ? claimStyle : deep ? deepStyle : shortStyle), store: false,
      max_output_tokens: comparisonModel ? comparisonOutput[deep ? "deep" : "short"] : 650, reasoning: { effort: comparisonModel ? "low" : "none" },
      ...(comparisonModel ? { service_tier: "default" } : {}),
      input: JSON.stringify({ question, previousTurns, chartFacts: evidence }),
      text: { format: {
        type: "json_schema", name: "jyotish_reading", strict: true,
        schema: binding ? claimSchema(labels) : {
          type: "object", additionalProperties: false, required: ["answer", "references"],
          properties: {
            answer: { type: "string" },
            references: { type: "array", maxItems: deep ? 12 : 4, items: { type: "string", enum: [...labels.keys()] } },
          },
        },
      } },
    });
}

export async function askForInterpretation(
  key: string, question: string, facts: ModelEvidence,
  previousTurns: ReadonlyArray<Pick<ReadingTurn, "question" | "answer">>, send = fetch,
  onUsage?: (usage: ReturnType<typeof measureResponse>) => void,
  comparisonModel?: typeof comparisonModels[number],
  deep = false,
) {
  const { labels } = facts;
  const response = await send("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(comparisonModel ? 55_000 : 20_000),
    body: readingPayload(question, facts, previousTurns, comparisonModel, deep),
  });
  if (!response.ok) throw await providerError(response);
  const result: unknown = JSON.parse(await readBoundedUtf8Stream(response.body, 32 * 1024));
  // Even an incomplete or rejected answer may have consumed billable tokens.
  onUsage?.(measureResponse(result));
  if (!isRecord(result) || result.status !== "completed" || !Array.isArray(result.output)) {
    throw new Error("No complete reading");
  }
  const output = result.output.find((item) => isRecord(item) && item.type === "message" && item.role === "assistant");
  const part = Array.isArray(output?.content) && output.content.find((item: unknown) => isRecord(item) && item.type === "output_text");
  if (!part || typeof part.text !== "string") throw new Error("No reading text");
  const reading: unknown = JSON.parse(part.text);
  if (facts.binding) return parseClaims(reading, facts.binding, labels);
  if (!isRecord(reading) || typeof reading.answer !== "string" || !reading.answer.trim() ||
      reading.answer.length > (deep ? 14000 : READING_ANSWER_LIMIT) || !Array.isArray(reading.references) || reading.references.length > (deep ? 12 : 4)) {
    throw new Error("Invalid reading");
  }
  const basis = Array.from(new Set(reading.references), (id) => {
    const label = typeof id === "string" && labels.get(id);
    if (!label) throw new Error("Unknown reading reference");
    return label;
  });
  return { answer: reading.answer.trim(), basis };
}
