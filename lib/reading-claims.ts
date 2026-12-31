import { createHash } from "node:crypto";
import { SIGNS } from "./astrology/contracts";
import { dashaChildren, periodAt } from "./astrology/dasha";
import type { archivedReading } from "./chat-reading-source";
import { isRecord, READING_ANSWER_LIMIT, type StoredReadingTurn } from "./chat-thread";

type Archive = NonNullable<ReturnType<typeof archivedReading>>;
type Request = Pick<StoredReadingTurn, "id" | "chartKey" | "question">;
export type ClaimTrace = { version: 1; calculation: string; refs: string[][]; checksum: string };
export type ReadingClaim = { text: string; sources: { id: string; label: string }[] };

function fingerprint(parts: unknown[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

// Stable for the same saved inputs. Never send the calculation or chart key to the provider.
function calculationId(a: Archive, chartKey: string, digest: string) {
  return fingerprint(["reading-evidence-v1", chartKey, digest, a.version, a.engineVersion,
    a.asOf, a.charts, a.dashas, a.transit, a.notices, ...(a.selection ? [a.selection] : [])]);
}

export function bindClaims(archive: Archive, request: Request, digest: string) {
  // Check the actual branch before sending. Reopening an old receipt never runs today's methods.
  for (const { system, at, timeline, periods } of archive.dashas) {
    let level = timeline;
    for (const period of periods) {
      const expected = periodAt(level, at);
      if (!expected || expected.lord !== period.lord || expected.start !== period.start ||
          expected.end !== period.end || expected.ref !== period.ref) throw new Error("Invalid period branch");
      level = dashaChildren(expected, system);
    }
  }
  const calculation = calculationId(archive, request.chartKey, digest);
  const aliases = new Map<string, string>();
  const requestKey = fingerprint([calculation, request.id, request.question]);
  function encode(id: string) {
    const alias = createHash("sha256").update(requestKey + ":" + id).digest("base64url").slice(0, 11);
    if (aliases.has(alias)) throw new Error("Duplicate reading reference");
    aliases.set(alias, id);
    return alias;
  }
  return { calculation, requestKey, question: request.question, encode, aliases, grouped: !!archive.selection?.factorMethod };
}
export type ClaimBinding = ReturnType<typeof bindClaims>;

export const claimStyle = [
  "Use English unless another language is requested. Return one to three short, distinct insights.",
  "Each insight is one plain-language inference addressing the question, with one or two exact IDs that directly support it. Use at most four different IDs in total.",
  "The server shows the calculations separately. Do not write technical facts, names of planets or signs, houses, dates, numbers, IDs, URLs or citations in the text.",
  "A placement is not a timing prediction. For timing use the matching period or dated transit only. Never count multiple references as independent votes.",
  "Do not infer lifespan, death, infertility or curses. Keep each inference tentative and separate from the data.",
  "If no insight is supported, return an empty claims list so the server can request clarification. Do not substitute a natal inference for missing timing data.",
].join(" ");

export function claimSchema(labels: Map<string, string>) {
  return {
    type: "object", additionalProperties: false, required: ["claims"],
    properties: { claims: { type: "array", maxItems: 3, items: {
      type: "object", additionalProperties: false, required: ["text", "ids"],
      properties: { text: { type: "string" }, ids: { type: "array", minItems: 1, maxItems: 2,
        items: { type: "string", enum: [...labels.keys()] } } },
    } } },
  };
}

// A conservative prose tripwire. Valid references establish provenance, not interpretive truth.
const english = new RegExp("\\b(?:" + SIGNS.join("|") +
  "|sun|moon|mars|mercury|jupiter|venus|saturn|rahu|ketu|dasha|mahadasha|antardasha|yogini|vimshottari|lagna|ascendant|nakshatra|transits?|retrograde|house of|(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth) house|guaranteed|destined to)\\b", "iu");
const russian = /(?:^|[^\p{L}])(?:солнц|лун[аыуеой]|меркури|венер|марс|юпитер|сатурн|раху|кету|лагн[аыуеой]|накшатр|транзит|вимшоттар|йогини|(?:маха|антар)?даш[аиеуы]|ретроград|гарантирован)/iu;
const month = /\b(?:january|february|march|april|june|july|august|september|october|november|december)\b|(?:^|[^\p{L}])(?:январ|феврал|март|апрел|ма[йея]|ию[нл]|август|сентябр|октябр|ноябр|декабр)\p{L}{0,2}(?!\p{L})/iu;
const timed = /\b(?:today|tomorrow|yesterday|now|currently|(?:this|next) (?:week|month|year)|current period|in six months)\b|сегодня|завтра|вчера|сейчас|через полгода|через шесть месяцев|текущ[а-я]+ период/iu;
// A statement about independent evidence or unanimity is never established by
// the reference list. Do not reject ordinary advice about acting independently.
const independent = /\bindependent (?:confirmations?|evidence|signals?|indicators?|factors?|proof|sources?)\b|\bindependently (?:confirm|support|prove|point|agree)\w*\b|независим\p{L}* (?:подтвержден|сигнал|показател|фактор|свидетельств|доказательств|источник)/iu;
const unanimous = /\b(?:all|both) (?:the )?(?:signals|indicators|sources|factors) (?:agree|confirm|prove|point(?! (?:in |to |towards? )?(?:different|opposite|conflicting|divergent)\b))\b|(?:все|оба) (?:показател|фактор|сигнал)\p{L}* (?:соглас|подтвержд|указыва(?!\p{L}* (?:на |в )?(?:разн|противоположн|противореч)))/iu;
function insight(value: unknown) {
  if (typeof value !== "string" || !value.trim() || value.length > 1300) throw new Error("Invalid insight");
  const normalized = value.normalize("NFKC");
  if (/[\p{N}\p{Cc}\p{Cf}\p{Zl}\p{Zp}°♈-♓]|https?:|www\./iu.test(normalized) ||
      !/\p{L}/u.test(normalized) || english.test(normalized) || russian.test(normalized) || month.test(normalized) || /\bMay\b/u.test(normalized))
    throw new Error("Unsupported calculation in prose");
  return value.trim();
}

export function parseClaims(raw: unknown, binding: ClaimBinding, labels: Map<string, string>) {
  if (!isRecord(raw) || Object.keys(raw).length !== 1 || !Array.isArray(raw.claims) || raw.claims.length > 3)
    throw new Error("Invalid claim list");
  const used = new Map<string, string>(), texts = new Set<string>(), refs: string[][] = [];
  const paragraphs = raw.claims.map(row => {
    if (!isRecord(row) || Object.keys(row).length !== 2 || !Array.isArray(row.ids) ||
        row.ids.length < 1 || row.ids.length > 2 || new Set(row.ids).size !== row.ids.length)
      throw new Error("Invalid claim references");
    const text = insight(row.text);
    const prose = text.normalize("NFKC").replace(/[\p{P}\s]+/gu, " ");
    if (binding.grouped && (independent.test(prose) || unanimous.test(prose)))
      throw new Error("Unsupported evidence count");
    const key = text.normalize("NFKC").toLowerCase().replace(/[\p{P}\s]/gu, "");
    if (texts.has(key)) throw new Error("Repeated claim");
    texts.add(key);
    const ids = row.ids.map(alias => {
      const id = typeof alias === "string" && binding.aliases.get(alias);
      const label = id && labels.get(alias);
      if (!id || !label) throw new Error("Unknown claim source");
      used.set(id, label);
      return id;
    });
    if (ids.every(id => id.startsWith("D")) && timed.test(text.normalize("NFKC")))
      throw new Error("Timing requires dated evidence");
    if ([...binding.aliases.keys()].some(alias => text.includes(alias))) throw new Error("Embedded reference");
    refs.push(ids);
    return text;
  });
  const answer = paragraphs.join("\n\n") || (/\p{Script=Cyrillic}/u.test(binding.question)
    ? "Для вывода недостаточно расчётных данных. Уточните одну тему и, если важны сроки, одну дату."
    : "I don’t have enough calculation evidence to answer this. Could you narrow the question to one topic and, for timing, one date?");
  const basis = [...used.values()];
  if (answer.length > READING_ANSWER_LIMIT || basis.length > 4) throw new Error("Reading exceeds limits");
  const checksum = fingerprint([binding.requestKey, answer, basis, refs]);
  const trace: ClaimTrace = { version: 1, calculation: binding.calculation, refs, checksum };
  return { answer, basis, trace };
}

// Resolve only against this immutable snapshot, never against today's profile or a fresh model call.
export function verifyClaims(turn: StoredReadingTurn, archive: Archive, digest: string, labels: Map<string, string>) {
  const trace = turn.trace;
  if (!isRecord(trace) || trace.version !== 1 || !Array.isArray(trace.refs) ||
      trace.refs.length > 3 || trace.calculation !== calculationId(archive, turn.chartKey, digest)) return null;
  const requestKey = fingerprint([trace.calculation, turn.id, turn.question]);
  if (trace.checksum !== fingerprint([requestKey, turn.answer, turn.basis, trace.refs])) return null;
  if (!trace.refs.length) return turn.basis.length ? null : [];
  const paragraphs = turn.answer.split("\n\n"), claims: ReadingClaim[] = [], used = new Map<string, string>();
  if (paragraphs.length !== trace.refs.length) return null;
  for (const [index, row] of trace.refs.entries()) {
    if (!Array.isArray(row) || row.length < 1 || row.length > 2 || new Set(row).size !== row.length) return null;
    const sources = [];
    for (const id of row) {
      const label = typeof id === "string" && labels.get(id);
      if (!label) return null;
      sources.push({ id, label });
      used.set(id, label);
    }
    claims.push({ text: paragraphs[index], sources });
  }
  if (used.size !== turn.basis.length || [...used.values()].some((label, i) => turn.basis[i] !== label)) return null;
  return claims;
}
