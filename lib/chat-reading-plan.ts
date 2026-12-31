import { DateTime } from "luxon";
import { VARGAS, type DashaSystem, type Varga } from "./astrology/contracts";
import { EVENT_PLANETS } from "./astrology/year-transit-contract";
import type { ReadingArchiveSource } from "./chat-reading-source";

const vargaAliases: Partial<Record<Varga, RegExp>> = {
  D2: /\bhora\b|хора/u, D3: /drekkana|дрешкан/u, D4: /chaturthamsha|чатуртхамш/u,
  D7: /saptamsha|саптамш/u, D9: /navam(?:sha|sa)|навамш/u, D10: /dasham(?:sha|sa)|дашамш/u,
  D12: /dvadashamsha|двадашамш/u, D16: /shodashamsha|шодашамш/u, D20: /vimshamsha|вимшамш/u,
  D24: /siddhamsha|chaturvimshamsha|сиддхамш/u, D27: /bhamsa|saptavimshamsha|бхамш/u,
  D30: /trimshamsha|тримшамш/u, D40: /khavedamsha|кхаведамш/u, D45: /akshavedamsha|акшаведамш/u,
  D60: /shashtiamsha|шаштиамш/u,
};
const themes: [Varga, RegExp][] = [
  ["D9", /\b(?:marriage|spouse|relationships?)\b|брак|супруг|отношени/u],
  ["D10", /\b(?:career|profession|promotion|new job)\b|карьер|професси|повышени/u],
  ["D7", /\b(?:children|parenthood)\b|родительств|\bchildbirth\b|детей|дети/u],
  ["D24", /\b(?:education|studies|academic)\b|учёб|учеб|образовани/u],
];
const russianPlanets = [/солнц/u, /лун/u, /марс/u, /меркур/u, /юпитер/u, /венер/u, /сатурн/u, /раху/u, /кету/u];
const yearPlanets = ["Jupiter", "Saturn", "Rahu", "Ketu"] as const;
const months = [
  "january|январ[ьяе]", "february|феврал[ьяе]", "march|март[ае]?", "april|апрел[ьяе]", "may|ма[йея]", "june|июн[ьяе]",
  "july|июл[ьяе]", "august|август[ае]?", "september|сентябр[ьяе]", "october|октябр[ьяе]", "november|ноябр[ьяе]", "december|декабр[ьяе]",
];
export const namedDate = new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:(\\d{1,2})\\s+)?(${months.join("|")})(?:\\s+(\\d{1,2}),?)?\\s+(\\d{4})\\b`, "u");
export const namedZone = /\b(?:africa|america|asia|atlantic|australia|europe|indian|pacific)\/[a-z_]+(?:\/[a-z_]+)?\b/u;
const supported = new Set<string>(VARGAS);
export const MAX_READING_CHARTS = 5;
export const MAX_READING_EVENTS = 32;

function requestedDate(q: string, now: DateTime, notices: string[]) {
  const days = [...q.matchAll(/\b(\d{4}-\d\d-\d\d)(?:[t ](\d\d:\d\d(?::\d\d)?)(z|[+-]\d\d:\d\d|\s+utc\b)?)?/gu)];
  const names = namedDate.exec(q);
  const years = [...new Set((q.match(/\b\d{4}\b/g) ?? []).map(Number))];
  const monthNumber = names ? months.findIndex(pattern => new RegExp(`^(?:${pattern})$`, "u").test(names[2])) + 1 : 0;
  const monthPrefix = names && `${names[4]}-${String(monthNumber).padStart(2, "0")}`;
  const namedDay = names?.[1] ?? names?.[3];
  const month = days.length || namedDay ? undefined : monthPrefix || /\b(\d{4}-\d\d)(?!-\d)\b/u.exec(q)?.[1];
  const explicitYear = years[0] ?? (/\bnext year\b|следующ[а-яё]+ год/u.test(q) ? now.year + 1 : undefined);
  const invalid = "Specify one valid date or year (1900–2100). Use YYYY-MM-DD and optionally HH:mm or an explicit UTC offset.";
  if (days.length > 1 || (days.length && names) || years.length > 1 || /\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/u.test(q) ||
      (explicitYear !== undefined && (explicitYear < 1900 || explicitYear > 2100))) {
    notices.push(invalid);
    return null;
  }
  const day = days[0];
  const exactDate = day?.[1] ?? (namedDay ? `${monthPrefix}-${namedDay.padStart(2, "0")}` : undefined);
  const base = exactDate ?? month ?? (explicitYear === undefined ? undefined : `${explicitYear}-01-01`);
  const relative = /\btomorrow\b|завтра/u.test(q) ? 1 : /\byesterday\b|вчера/u.test(q) ? -1 : 0;
  const clock = day?.[2] ?? /(?<![:\d])\b(\d{1,2}:\d\d(?::\d\d)?)(?![:\d])/u.exec(q)?.[1]?.replace(/^\d:/, h => "0" + h);
  const utc = day?.[3]?.trim().toUpperCase() === "UTC" || /\butc\b/u.test(q);
  const suffix = day?.[3]?.trim().toUpperCase().replace("UTC", "Z") ?? (utc ? "Z" : "");
  const zone = utc ? "Etc/UTC" : namedZone.exec(q)?.[0] ?? now.zone;
  const local = base || clock ? `${base ? (base.length === 7 ? base + "-01" : base) : now.plus({ days: relative }).toISODate()}T${clock ?? "12:00"}` : null;
  const at = local ? DateTime.fromISO(local + suffix, { zone, setZone: Boolean(suffix) }) : now.plus({ days: relative });
  if (!at.isValid || at.year < 1900 || at.year > 2100 || (local && !suffix &&
      (at.toFormat(local.length === 19 ? "yyyy-MM-dd'T'HH:mm:ss" : "yyyy-MM-dd'T'HH:mm") !== local ||
        at.getPossibleOffsets().length > 1))) {
    notices.push(invalid);
    return null;
  }
  return { at, day: Boolean(exactDate), year: explicitYear ?? at.year, month, dateOnly: Boolean(local && !clock),
    zone: typeof zone === "string" ? zone : now.zoneName!, wholeYear: Boolean((explicitYear !== undefined && !exactDate && !month) ||
      /\b(?:this|next) year\b|этот год|в этом году|следующ[а-яё]+ год/u.test(q)) };
}

export function planReading(question: string, now: Date, timezone: string, previous?: ReadingArchiveSource) {
  const q = question.toLowerCase().normalize("NFKC");
  const notices: string[] = [];
  const ids = [...q.matchAll(/(?:^|[^\p{L}\p{N}])[dд]\s*[\p{Pd}−]?\s*(\d{1,3})(?![\p{L}\p{N}])/gu)].map(m => `D${Number(m[1])}`);
  const explicit = VARGAS.filter(v => ids.includes(v) || vargaAliases[v]?.test(q));
  const unknown = [...new Set(ids.filter(id => !supported.has(id)))];
  if (unknown.length) notices.push(`The workshop does not support ${unknown.slice(0, 8).join(", ")}${unknown.length > 8 ? " and other requested vargas" : ""}.`);
  const followUp = /^(?:and\b|what about\b|how about\b|а\s|и\s|а\s*если)/u.test(q.trim());
  const topical = themes.filter(([, pattern]) => pattern.test(q)).map(([v]) => v);
  const chosen = explicit.length ? explicit : (topical.length ? topical : (followUp ? previous?.charts ?? [] : []));
  const charts = [...new Set<Varga>(["D1", ...chosen])].slice(0, MAX_READING_CHARTS);
  if (chosen.some(v => !charts.includes(v)) || /\ball (?:the )?(?:vargas|divisional charts)\b|все (?:варги|дробные карты)/u.test(q)) {
    notices.push("Ask about up to four divisional charts at a time, in addition to D1.");
  }
  const vim = /vimshottari|вимшоттари/u.test(q), yogini = /yogini|йогини/u.test(q);
  const levels = /sukshma|sookshma|сукшма|all (?:dasha )?levels|(?:fourth|4th)[ -]level|все уровни|четв[её]рт[а-яё]+ уров/u.test(q) ? 4 :
    /pratyantar|пратьянтар|пратъянтар|(?:third|3rd)[ -]level|трет[а-яё]+ уров/u.test(q) ? 3 : 2;
  const dasha = /\bdashas?\b|даши|даша|даш[ауие]|mahadasha|antardasha|маха.?даш|антар.?даш/u.test(q) || levels > 2;
  const timing = /\b(?:when|upcoming|what.s next|next year|current period)\b|когда|ближайш[а-яё]+ период/u.test(q);
  const unsupportedDasha = /\b(?:chara|ashtottari|kalachakra|narayana)\s+dasha\b|чара.?даш|аштоттари|калачакра.?даш|нараяна.?даш/u.test(q);
  if (unsupportedDasha) notices.push("The requested dasha method is unavailable. The workshop supports Vimshottari and Yogini.");
  const systems: DashaSystem[] = vim || yogini ? [...(vim ? ["vimshottari" as const] : []), ...(yogini ? ["yogini" as const] : [])] :
    !unsupportedDasha && (dasha || timing) ? ["vimshottari"] : followUp && !explicit.length ? previous?.dashas.map(section => section.system) ?? [] : [];
  const uiZone = DateTime.fromJSDate(now, { zone: timezone });
  const date = requestedDate(q, uiZone, notices);
  const sade = /s[āa]de[ -]?s[āa]ti|саде[ -]?сати/u.test(q);
  const station = /retrograd|ретроград|станци|station/u.test(q);
  const ingress = /ingress|enter.{0,30}(?:sign|aries|taurus|gemini|cancer|leo|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces)|переход.{0,24}знак|войд[её]т.{0,20}(?:в|знак)/u.test(q);
  const planets = EVENT_PLANETS.filter((p, i) => new RegExp(`\\b${p.toLowerCase()}\\b`, "u").test(q) || russianPlanets[i].test(q));
  const allPlanets = /all (?:the )?planets|все планеты|всех планет/u.test(q);
  const relativeMoment = /\b(?:now|today|currently|tomorrow|yesterday)\b|сейчас|сегодня|завтра|вчера/u.test(q);
  const transits = /\btransit(?:s|ing|ed)?\b|транзит/u.test(q) || (!sade && (station || ingress ||
    (planets.length > 0 && (relativeMoment || date?.day || date?.wholeYear || date?.month) &&
      /\b(?:where|position|which sign|moving)\b|где|положени|в каком знаке/u.test(q))));
  if (sade && (ingress || station || (transits && planets.some(planet => planet !== "Saturn")))) {
    notices.push("This calculation covers Sade Sati. Ask a separate question for other transit positions or events.");
  }
  const inherited = followUp && !explicit.length && !dasha && !vim && !yogini ? previous?.transit?.kind : undefined;
  const eventKind: "station" | "ingress" | "all" = station && !ingress ? "station" : ingress && !station ? "ingress" :
    (inherited === "year" && previous?.transit?.kind === "year" ? previous.transit.eventKind : "all");
  const currentMotion = relativeMoment && !timing;
  const mode = sade ? "sade-sati" : transits ? (date?.wholeYear || date?.month || ((station || ingress) && !date?.day && !currentMotion) ? "year" : "moment") :
    inherited === "year" && date?.day ? "moment" : inherited;
  if (date?.dateOnly && (systems.length || mode === "moment")) {
    notices.push("No clock time was specified. The selected periods or transit positions use noon in the applicable time zone.");
  }
  const depth = followUp && !dasha && !vim && !yogini ? Math.max(levels, ...(previous?.dashas.map(section => section.periods.length) ?? [])) : levels;
  const requested = { explicit, unknown, followUp, unsupportedDasha, periods: vim || yogini || dasha, transits: transits || sade };
  return { requested, charts, systems, levels: depth, mode, date, eventKind, planets: allPlanets ? [...EVENT_PLANETS] : planets.length ? planets :
    (inherited === "year" && previous?.transit?.kind === "year" ? previous.transit.planets : [...yearPlanets]), notices };
}
