import { askForInterpretation, comparisonModels, type ModelEvidence, ReadingProviderError } from "./chat-interpretation";
import { isReadingTurnId, isRecord, READING_QUESTION_LIMIT } from "./chat-thread";
import { measureResponse, type UsageEntry } from "./reading-usage";

export const COMPARISONS_PER_MONTH = 5;
export type ComparisonInput = { question: string } | { turnId: string };
export type ComparisonResult = {
  requested: string;
  elapsedMs: number;
  usage: UsageEntry;
  answer: string | null;
  basis: string[];
  error: string | null;
};
export type Comparison = {
  question: string;
  turnId: string | null;
  at: string;
  asOf: string;
  sections: string[];
  notices: string[];
  results: ComparisonResult[];
};

export function parseComparison(value: unknown): ComparisonInput | null {
  if (!isRecord(value) || Object.keys(value).length !== 1) return null;
  if (isReadingTurnId(value.turnId)) return { turnId: value.turnId };
  if (typeof value.question !== "string" || value.question.length > READING_QUESTION_LIMIT) return null;
  return value.question.trim() ? { question: value.question.trim() } : null;
}

export function matchesComparison(run: Comparison, input: ComparisonInput) {
  return "turnId" in input ? run.turnId === input.turnId : !run.turnId && run.question === input.question;
}

export async function compareModels(key: string, question: string,
  facts: ModelEvidence, send = fetch, deep = false, astraOnly = false): Promise<ComparisonResult[]> {
  // Neither model sees the other's output or the original chat answer.
  const models = deep || astraOnly ? [comparisonModels[1]] : comparisonModels;
  return Promise.all(models.map(async requested => {
    const start = performance.now();
    const usage: UsageEntry = { ...measureResponse({ model: requested }), at: new Date().toISOString(),
      owner: true, saved: false, ownerTurn: null, comparison: true };
    let answer: string | null = null;
    let basis: string[] = [];
    let error: string | null = null;
    try {
      const result = await askForInterpretation(key, question, facts, [], send,
        meter => Object.assign(usage, meter), requested, deep);
      answer = result.answer;
      basis = result.basis;
      usage.saved = true;
    } catch (e) {
      error = e instanceof ReadingProviderError && (e.category === "model_not_found" || e.status === 403)
        ? "Модель недоступна для этого проекта OpenAI."
        : e instanceof ReadingProviderError ? "OpenAI отклонил запрос (HTTP " + e.status + ")."
        : e instanceof Error && e.name === "TimeoutError" ? "Истекло время ожидания ответа."
        : "Не получен полный ответ с проверяемыми ссылками на расчёты.";
    }
    return { requested, usage, answer, basis, error, elapsedMs: Math.round(performance.now() - start) };
  }));
}
