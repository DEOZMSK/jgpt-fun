import { namedDate, namedZone, type planReading } from "./chat-reading-plan";

type ReadingDate = ReturnType<typeof planReading>["date"];
type TimeScope = "invalid" | "range" | "moment" | "none";

const now = /\b(?:now|today|currently|current|presently|at the moment|(?:is (?:this|it)|would it be) (?:an? |the )?(?:appropriate|good|right) time|tomorrow|yesterday)\b|(?:^|\P{L})(?:сейчас|сегодня|завтра|вчера|на данный момент|пора ли|текущ\p{L}*)(?!\p{L})/u;
const openWhen = /\bwhen\b(?!\s+(?:i|we|you|they|my|our)\b)|\b(?:best|right) time\b|(?:^|\P{L})когда(?!\p{L}|\s+(?:я|мы|мой|моя|мои)(?!\p{L}))|лучшее время/u;
const interval = /\b(?:next|last|this|past|coming|following|in|within|over|for)\s+(?:the\s+)?(?:[\w-]+\s+){0,2}(?:days?|weeks?|months?|years?|quarters?)\b|\b(?:days?|weeks?|months?|years?) (?:from now|from today|later|ahead)\b/u;
const ruInterval = /полгода|(?:^|\P{L})(?:через|за|спустя|ближайш\p{L}*|следующ\p{L}*|эт\p{L}*|прошл\p{L}*)\s+(?:[\p{L}\d-]+\s+){0,2}(?:день|дн\p{L}*|недел\p{L}*|месяц\p{L}*|год\p{L}*|лет|квартал\p{L}*)(?!\p{L})/u;
const monthName = /\b(?:january|february|march|april|june|july|august|september|october|november|december)\b|\b(?:in|by|next|until) may\b|(?:^|\P{L})(?:январ|феврал|март|апрел|ма[яей]|ию[нл]|август|сентябр|октябр|ноябр|декабр)\p{L}{0,2}(?!\p{L})/u;

// The shared resolver accepts IANA zones, UTC and ISO offsets, not abbreviations
// or detached offsets. Never silently let a birth-zone default stand in for one.
const unsupportedZone = /\b(?:[ecmp][sd]t|[ecmp]t|gmt|bst|ist|cest|cet|eest|eet|msk|jst|kst|aest|aedt|nzst|nzdt)\b|(?:^|\P{L})мск(?!\p{L})|\butc\s*[+-]\s*\d/u;
const isoOffset = /\b\d{4}-\d\d-\d\d[t ]\d\d:\d\d(?::\d\d)?([+-])(\d\d):(\d\d)\b/u;
const clock = /\d{1,2}:\d\d(?::\d\d)?/u;
const numericDate = /\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\b|\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/u;
const numericWindow = /\b\d{4}-\d\d(?:-\d\d)?(?!\d)/u;
const zones = new RegExp(namedZone.source, "gu");
const amount = /[$€£₽₹]\s*\d{4}\b|\b\d{4}\s*(?:usd|eur|dollars?|euros?|руб\p{L}*|сом\p{L}*|[$€£₽₹])/gu;

// A four-digit price is not a calendar year. The submitted question is never rewritten.
export function withoutPrices(question: string) {
  return question.replace(amount, " ");
}

/** Classify the requested coverage without reinterpreting the resolved instant. */
export function ownerReadingTime(question: string, date: ReadingDate): TimeScope {
  const q = question.slice(0, 500).normalize("NFKC").toLowerCase();
  const withoutMoney = q.replace(amount, " ");
  if (withoutMoney !== q && (!date || date.wholeYear)) {
    // A four-digit price may look like a year. Never use the resulting January snapshot.
    return now.test(withoutMoney) || openWhen.test(withoutMoney) || interval.test(withoutMoney) ||
      ruInterval.test(withoutMoney) || /\d{4}/u.test(withoutMoney) || clock.test(withoutMoney) ? "invalid" : "none";
  }
  if (!date || unsupportedZone.test(q) || (numericDate.test(q) && !date.day))
    return "invalid";
  // The resolver selects one calendar window. A repeated year alone does not
  // distinguish two months or two named days within it.
  if (date.day || date.month) {
    const rest = q.replace(namedDate.test(q) ? namedDate : numericWindow, " ");
    if (namedDate.test(rest) || numericWindow.test(rest) || monthName.test(rest) || date.wholeYear) return "invalid";
  }
  const relative = q.match(/\b(?:now|today|yesterday|tomorrow)\b|(?:^|\P{L})(?:сейчас|сегодня|завтра|вчера)(?!\p{L})/gu);
  if (relative && (date.month || date.wholeYear)) return "invalid";
  if (date.wholeYear && monthName.test(q)) return "invalid";
  const offset = isoOffset.exec(q);
  if (offset) {
    const minutes = Number(offset[2]) * 60 + Number(offset[3]);
    if (Number(offset[3]) >= 60 || minutes > 14 * 60 ||
        date.at.offset !== (offset[1] === "-" ? -minutes : minutes)) return "invalid";
  }
  // A suffix or UTC label can take precedence over a named zone in the
  // resolver. Check every explicit zone against the actual instant.
  const utc = /\butc\b|\d:\d\dz\b/u.test(q);
  const explicitZones = new Set(q.match(zones));
  if (utc && date.at.offset !== 0) return "invalid";
  // Zones that agree at the start of a month/year can diverge after a DST change.
  if ((date.month || date.wholeYear) && explicitZones.size + Number(utc) > 1) return "invalid";
  if (offset || utc || explicitZones.size > 1) {
    for (const zone of explicitZones) if (date.at.setZone(zone).offset !== date.at.offset) return "invalid";
  }
  const rest = q.replace(isoOffset, "");
  if ((/\d:\d\d\s*z\b/u.test(rest) && !/\d{4}-\d\d-\d\d[t ]\d\d:\d\d(?::\d\d)?z\b/u.test(rest)) ||
      /\d{1,2}:\d\d(?::\d\d)?\s*[+-]\s*\d|\d\s*(?:am|pm)\b|\d:\d(?!\d)/u.test(rest)) return "invalid";
  if (date.month || date.wholeYear || (!date.day && monthName.test(q)) || interval.test(q) || ruInterval.test(q) ||
      (q.match(/\d{1,2}:\d\d(?::\d\d)?/gu)?.length ?? 0) > (offset ? 2 : 1)) return "range";
  if (relative && (date.day || relative.length > 1)) return "range";
  if (date.day || now.test(q) || clock.test(q)) return "moment";
  return openWhen.test(q) ? "range" : "none";
}
