import type { PlanetName, Varga } from "./astrology/contracts";
import type { Topic } from "./astrology/question-tools";
import { isRecord } from "./chat-thread";

export const topicCharts = {
  work: "D10", home: "D4", money: "D2", partner: "D9", education: "D24", self: "D1", children: "D7",
} as const satisfies Record<Topic | "children", Varga>;

export type ReadingTopic = keyof typeof topicCharts;
export const FACTOR_METHOD = "owner-source-groups-v1";
export type OwnerSelection = {
  version: 1;
  factorMethod?: typeof FACTOR_METHOD;
  origin: "question" | "named" | "follow-up" | "natal";
  timing: "moment" | "requested" | "none";
  topics: ReadingTopic[];
  methods: { topics: string; houses: string; arudhas: string; roles: string };
  houses: { house: number; lord: PlanetName; projection: number | null }[];
  roles: { role: "AK" | "AmK" | "DK"; planet: PlanetName | null }[];
};

function unique<T>(items: T[]) { return new Set(items).size === items.length; }

export function validOwnerSelection(x: unknown, names: readonly string[]): x is OwnerSelection {
  if (!isRecord(x) || x.version !== 1 || !["question", "named", "follow-up", "natal"].some(v => v === x.origin) ||
      (x.factorMethod !== undefined && x.factorMethod !== FACTOR_METHOD) ||
      !["moment", "requested", "none"].some(v => v === x.timing) ||
      !Array.isArray(x.topics) || x.topics.length > Object.keys(topicCharts).length || !unique(x.topics) ||
      !x.topics.every(t => typeof t === "string" && Object.hasOwn(topicCharts, t))) return false;
  const { methods, houses, roles } = x;
  const planet = (name: unknown) => typeof name === "string" && name !== "Lagna" && names.includes(name);
  return isRecord(methods) && ["topics", "houses", "arudhas", "roles"].every(key =>
    typeof methods[key] === "string" && /^[a-z0-9.-]{1,80}$/.test(methods[key])) &&
    Array.isArray(houses) && houses.length <= 12 && houses.every(h =>
      isRecord(h) && typeof h.house === "number" && Number.isInteger(h.house) && h.house >= 1 && h.house <= 12 &&
      planet(h.lord) && (h.projection === null || (typeof h.projection === "number" &&
        Number.isInteger(h.projection) && h.projection >= 0 && h.projection < 12))) && unique(houses.map(h => h.house)) &&
    Array.isArray(roles) && roles.length <= 3 && roles.every(r => isRecord(r) &&
      (r.role === "AK" || r.role === "AmK" || r.role === "DK") && (r.planet === null || planet(r.planet))) &&
    unique(roles.map(r => r.role));
}

const issues = {
  reading_method: [
    "This method is unavailable in chat. Please ask about a supported chart, Vimshottari, Yogini or transits. No other method was substituted.",
    "Этот метод недоступен в чате. Можно запросить поддерживаемую варгу, Вимшоттари, Йогини или транзиты. Другой метод не подставлялся.",
  ],
  reading_time: [
    "I could not resolve one exact time. Use YYYY-MM-DD and a 24-hour time with UTC or an offset, for example 2027-11-07 01:30-04:00.",
    "Не удалось однозначно определить время. Укажите дату, время и смещение, например 2027-11-07 01:30-04:00.",
  ],
  reading_window: [
    "This question needs a time range. Please choose one date or ask about the present. One snapshot cannot cover the entire interval.",
    "Для вопроса нужен диапазон. Выберите одну дату или спросите о текущем моменте. По одному снимку нельзя оценить весь интервал.",
  ],
  reading_scope: [
    "Please narrow your question to at most four divisional charts in addition to D1, or focus on fewer topics.",
    "Уточните вопрос. За один раз можно проверить D1 и до четырёх дробных карт. Попробуйте оставить меньше тем.",
  ],
  reading_coverage: [
    "The saved calculation does not cover all requested periods or events. Please try another date or a narrower question.",
    "Сохранённый расчёт не охватывает запрошенные периоды или события. Уточните дату или сузьте вопрос.",
  ],
} as const;
export type SelectionIssue = keyof typeof issues;

export function selectionMessage(code: unknown, ru: boolean) {
  return typeof code === "string" && Object.hasOwn(issues, code) ? issues[code as SelectionIssue][ru ? 1 : 0] : undefined;
}
