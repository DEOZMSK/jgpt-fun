import type { ReadingArchiveSource } from "./chat-reading-source";
import type { ClaimTrace } from "./reading-claims";

export const READING_QUESTION_LIMIT = 500;
export const READING_ANSWER_LIMIT = 4000;
export const HISTORY_DAYS = 365;

export type ReadingTurn = {
  id: string;
  at: string;
  question: string;
  answer: string;
  basis: string[];
};
export type ReadingSource = {
  asOf: string;
  digest: string;
  periods: readonly { id: "Mahadasha" | "Antardasha"; lord: string; start: string; end: string }[];
};
export type StoredReadingTurn = ReadingTurn & {
  chartKey: string; source?: ReadingSource | ReadingArchiveSource; trace?: ClaimTrace;
};

const turnId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const utcTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isReadingTurnId(value: unknown): value is string {
  return typeof value === "string" && turnId.test(value);
}

export function isHistoryCursor(value: unknown): value is string {
  if (typeof value !== "string" || value.length !== 61 || value[24] !== "/") return false;
  const at = value.slice(0, 24);
  return utcTimestamp.test(at) && Number.isFinite(Date.parse(at)) && isReadingTurnId(value.slice(25));
}

export function parseReadingRequest(value: unknown) {
  if (!isRecord(value) || Object.keys(value).length !== 3 ||
      !isReadingTurnId(value.id) ||
      (value.previousTurnId !== null && !isReadingTurnId(value.previousTurnId)) ||
      typeof value.question !== "string") return null;
  const question = value.question.trim();
  if (!question || question.length > READING_QUESTION_LIMIT) return null;
  return { id: value.id, previousTurnId: value.previousTurnId, question };
}

export function isReadingTurn(value: unknown): value is ReadingTurn {
  return isRecord(value) && isReadingTurnId(value.id) &&
    typeof value.at === "string" && utcTimestamp.test(value.at) && Number.isFinite(Date.parse(value.at)) &&
    typeof value.question === "string" && value.question.trim().length > 0 && value.question.length <= READING_QUESTION_LIMIT &&
    typeof value.answer === "string" && value.answer.trim().length > 0 && value.answer.length <= READING_ANSWER_LIMIT &&
    Array.isArray(value.basis) && value.basis.length <= 4 &&
    value.basis.every((item) => typeof item === "string" && item.length > 0 && item.length <= 160);
}

export function visibleReadingTurns(turns: readonly StoredReadingTurn[]): ReadingTurn[] {
  return turns.map(({ id, at, question, answer, basis }) => ({ id, at, question, answer, basis }));
}

export function withinHistoryWindow(at: string, now: number) {
  return Date.parse(at) > now - HISTORY_DAYS * 86_400_000;
}

export function readingContext(turns: readonly StoredReadingTurn[], chartKey: string) {
  return turns.filter((turn) => turn.chartKey === chartKey).slice(-3)
    .map(({ question, answer }) => ({ question, answer: answer.slice(0, 1600) }));
}

export function readingRequestState(turns: readonly ReadingTurn[], request: NonNullable<ReturnType<typeof parseReadingRequest>>) {
  const existing = turns.find((turn) => turn.id === request.id);
  if (existing) return existing.question === request.question ? "replay" : "invalid";
  return (turns.at(-1)?.id ?? null) === request.previousTurnId ? "new" : "stale";
}
