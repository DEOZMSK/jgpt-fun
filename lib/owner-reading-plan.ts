import { VARGAS, type ChartFact, type Varga } from "./astrology/contracts";
import { D1_LINKS_METHOD } from "./astrology/d1-links";
import { ARUDHA_METHOD, KARAKA_METHOD } from "./astrology/karakas-arudhas";
import { namesWorkshopMethod, QUESTION_METHOD, questionTools, workshopTopics } from "./astrology/question-tools";
import { VARGA_METHODS } from "./astrology/varga-methods";
import { MAX_READING_CHARTS, planReading } from "./chat-reading-plan";
import type { ReadingArchiveSource } from "./chat-reading-source";
import { ownerReadingTime, withoutPrices } from "./owner-reading-time";
import { topicCharts, type OwnerSelection, type ReadingTopic, type SelectionIssue } from "./owner-selection";

type Plan = ReturnType<typeof planReading>;
type Selection = Pick<OwnerSelection, "origin" | "topics" | "timing">;
type Result = { issue: SelectionIssue } | { plan: Plan; selection: Selection };

// Only the server's supported tools can supply evidence. A research name must not
// accidentally select its similarly named division or a default period system.
const research = /\b(?:arudhas?|upapada|karakas?|atmakaraka|amatyakaraka|darakaraka|amk|dk|ul|a(?:1[012]|[1-9])|(?:chandra|tara|shad|bhava)[ -]?bala|nava[ -]?tara|ashtaka?varga|kalachakra|narayana|shoola|bhrigu|muhurta|panchanga)\b|арудх|упапад|карак[аиуео]|(?:тара|чандра|шад|бхава)[ -]?бал|нава[ -]?тар|аштакаварг|калачакр|нараяна|мухурт|панчанг/u;
const otherDasha = /\b(?:shatabdika|shatabdik|sthi?ra|dvisaptati|dwisaptati|drig|manduka|brahma|tribhagi|sudarshana|moola|mula|unknown|unsupported|made[- ]up)[ -]+(?:\w+[ -]+)?da[sś]h?[aā]\b|шатабдик|стхира[ -]?даш|двисаптат|дриг[ -]?даш|мандука[ -]?даш|брахма[ -]?даш|трибхаги|мула[ -]?даш/u;
const otherLagna = /\b(?:hora|ghati|bhava|sri|paka|pranapada|varnada|karakamsa)[ -]?lagna\b|(?:хора|гхати|бхава|шри|пака|пранапада|варнада|каракамша)[ -]?лагн/u;
const children = /\b(?:children|kids?|toddler|child|parenthood|childbirth)\b|родительств|детей|дети|ребенк/u;
const allDivisions = /\ball (?:the )?(?:vargas|divisional charts)\b|все (?:варги|дробные карты)/u;

function checkRequest(q: string, plan: Plan): { issue: SelectionIssue } |
  { time: ReturnType<typeof ownerReadingTime>; date: NonNullable<Plan["date"]> } {
  const { requested, date } = plan;
  const methods = q.replace(/[\p{Pd}−]/gu, "-").replace(/\s+/gu, " ").replace(/\bdashas\b/gu, "dasha");
  if (requested.unknown.length || requested.unsupportedDasha || namesWorkshopMethod(methods) || research.test(methods) ||
      otherDasha.test(methods) || otherLagna.test(methods) ||
      /(?:^|\P{L})[dд]\s*-?\s*\d{4,}(?!\p{L})/u.test(methods)) return { issue: "reading_method" };
  const time = ownerReadingTime(q, date);
  if (!date || time === "invalid") return { issue: "reading_time" };
  if (allDivisions.test(methods) || requested.explicit.some(v => !plan.charts.includes(v)))
    return { issue: "reading_scope" };
  // A period snapshot cannot cover a whole calendar window.
  const window = (date.wholeYear || date.month) && (plan.mode === "year" || plan.mode === "sade-sati");
  if (time === "range" && (!window || requested.periods)) return { issue: "reading_window" };
  if (window && !requested.periods) plan.systems = [];
  return { time, date };
}

// Share the refusal rules, not the owner's expanded choice of tools or metadata.
export function planCustomerReading(question: string, now: Date, zone: string, previous?: ReadingArchiveSource) {
  const q = withoutPrices(question.normalize("NFKC").toLowerCase());
  const plan = planReading(q, now, zone, previous?.selection ? undefined : previous);
  const check = checkRequest(q.replaceAll("ё", "е"), plan);
  return "issue" in check ? check.issue : plan;
}

export function planOwnerReading(question: string, now: Date, zone: string, previous?: ReadingArchiveSource): Result {
  const normalized = question.normalize("NFKC").toLowerCase().replaceAll("ё", "е");
  const q = withoutPrices(normalized);
  const topics: ReadingTopic[] = workshopTopics(normalized).map(r => r.topic);
  if (children.test(q)) topics.push("children");
  // A newly named subject starts a new selection, even when introduced with "and".
  const plan = planReading(q, now, zone, topics.length ? undefined : previous);
  const check = checkRequest(q, plan);
  if ("issue" in check) return check;
  const { time, date } = check;
  const { requested } = plan;
  const named = requested.explicit.length > 0;

  const carry = !named && !topics.length && requested.followUp ? previous : undefined;
  const origin = named ? "named" : topics.length ? "question" : carry ? "follow-up" : "natal";
  const active = carry?.selection?.topics ?? topics;
  const linked = new Set<Varga>(topics.map(t => topicCharts[t]));
  if (!named && !carry) plan.charts = VARGAS.filter(v => v === "D1" || linked.has(v));
  if (plan.charts.length > MAX_READING_CHARTS) return { issue: "reading_scope" };
  const automatic = time === "moment" && active.length > 0 && !named &&
    !requested.periods && !requested.transits && (!carry || carry.selection?.timing !== "requested");
  if (automatic) {
    plan.systems = ["vimshottari", "yogini"];
    plan.mode = "moment";
    if (date.dateOnly && !plan.notices.length)
      plan.notices.push("No clock time was specified. The selected periods or transit positions use noon in the applicable time zone.");
  }
  const timing = automatic ? "moment" : plan.mode || plan.systems.length ? "requested" : "none";
  return { plan, selection: { origin, topics: active, timing } };
}

// Kept for the owner to inspect independently. These rows are not model references.
export function ownerSelection(rows: readonly ChartFact[], question: string, selection: Selection,
  previous?: ReadingArchiveSource): OwnerSelection {
  if (selection.origin === "follow-up" && previous?.selection)
    return { ...previous.selection, ...selection };
  const result: OwnerSelection = {
    version: 1, ...selection,
    methods: { topics: QUESTION_METHOD, houses: D1_LINKS_METHOD, arudhas: ARUDHA_METHOD, roles: KARAKA_METHOD },
    houses: [], roles: [],
  };
  if (selection.origin !== "question") return result;
  const lagna = rows.find(p => p.name === "Lagna");
  if (!lagna || rows.some(p => p.sign !== Math.floor(p.longitude / 30))) throw new Error("Inconsistent natal positions");
  const view = questionTools({
    method: VARGA_METHODS.D1, ascendant: lagna.longitude,
    planets: rows.flatMap(({ name, longitude, sign }) => name === "Lagna" ? [] : [{ name, longitude, sign }]),
  }, question);
  if (!view) throw new Error("Incomplete owner selection");
  result.houses = view.houses.map(h => ({
    house: h.number, lord: h.lord.name, projection: view.arudhas.find(a => a.house === h.number)?.sign ?? null,
  }));
  for (const { role, status, planets } of view.karakas) {
    if (role === "AK" || role === "AmK" || role === "DK")
      result.roles.push({ role, planet: status === "assigned" ? planets[0].name : null });
  }
  return result;
}
