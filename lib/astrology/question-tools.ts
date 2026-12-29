import type { VargaChart } from "./contracts";
import { SAHAMS, type SahamId } from "./sahams";
import { CLASSICAL, d1Links, type Lord } from "./d1-links";
import { transitHouse } from "./transit-contract";
import { bhavaArudhas, charaKarakas, emptyArudhaSelection, KARAKA_ROLES } from "./karakas-arudhas";

export const QUESTION_METHOD = "owner-d1-topics-v16";
const mediationName=/(?:^|\P{L})(?:nakt[aā]|yamay[aā]|накт(?:а|ы|у|е|ой)|яма(?:я|и|ю|е|ей))(?!\p{L})/u;
const annualName = /\b(?:var[sṣ]h?[aā]ph?al[aā]?|solar[ -]return|annual chart)\b|варша[ -]?пхал|солнечн[а-я]* возвращени|возвращени[а-я]* солнца|годов[а-я]* карт[ауые]/u;
const munthaName = /(?:^|\P{L})(?:munth(?:[aā]|e[śs]h?[aā]?)|мунтх(?:[аиуе]|ой|еш[аиуе]?|ешей|ешем))(?!\p{L})/u;
const muddaName = /(?:^|\P{L})(?:muddh?[aā](?:[ -]?da[sś]h?[aā])?|var[sṣ]h?[aā][ -]?vi[mṃṁ][sś]h?ottar[iī]|муддх?[ауые](?:[ -]?даш[аиуе])?|варша[ -]?вимшоттари)(?!\p{L})/u;
const patyayiniName = /(?:^|\P{L})(?:p[aā]t(?:iy?|y)[aā]y?in[iī]|пат(?:ь?я|йа)й?ини)(?!\p{L})/u;
const tajikaName = /(?:^|\P{L})(?:t[aā]j[ai]ka|тадж[аи]к[аиуе]|d[iī]pt[aā][mṃṁ][sś]h?[aā]|deept[aā]msh?a|диптамш[аиуе])(?!\p{L})/u;
const contactName = /(?:^|\P{L})(?:it{1,2}h[aā][sś]h?[aā]l[aā]?|[eiī]{1,2}(?:[sś]h?[aā]?r[aā]?(?:ph?|f))[aā]?|(?:итт?х?асал|[ие](?:сара?пх|сара?ф|ша?раф))(?:[аыеу]|ой)?)(?!\p{L})/u;
const yearLordName = /(?:^|\P{L})(?:var[sṣ]h?e[sś]h?(?:[vw]ar)?a?|варшеш(?:вар)?[аиуеы]?|(?:управител[ьяю]|владыка|хозяин)\s+года|(?:lord|ruler)\s+of\s+(?:the\s+)?year|year[ -]lord|pa[nñ]ch?[aā][ -]?varg[iī]ya[ -]?bala|панча[ -]?варги[яй][ -]?бал[аыу]?)(?!\p{L})/u;
const charaName = /(?:^|\P{L})(?:ch?ara[\s-]*da[sś]h?[aā]|чара[\s-]*даш(?:а|и|у|е|ей)?)(?!\p{L})/u;
const ashtottariName = /\ba(?:sh|s|ṣ)(?:t+|ṭ)ot+ar[iī](?!\p{L})|ашт+от+ар/iu;
const navamshaName = /(?:^|\P{L})(?:nav[aā][mṃṁ][sś]h?a[\s-]*da[sś]h?[aā]|навамш[аиуе][\s-]*даш(?:а|и|у|е|ей)?)(?!\p{L})/u;
const namedPlanets: Record<Lord, RegExp> = {
  Sun: /\bsun\b|солнц/u, Moon: /\bmoon\b|лун[аеуыой]/u, Mars: /\bmars\b|марс/u,
  Mercury: /\bmercury\b|меркур/u, Jupiter: /\bjupiter\b|юпитер/u,
  Venus: /\bvenus\b|венер/u, Saturn: /\bsaturn\b|сатурн/u,
};
type Role = typeof KARAKA_ROLES[number];
type Topic = "work" | "home" | "money" | "partner" | "education" | "self";

// Explicit workshop hypotheses for review. These do not score outcomes or replace the reader's planner.
const routes: { topic: Topic; match: RegExp; houses: number[]; role?: Role }[] = [
  { topic: "work", match: /\b(?:career|job|promotion|work|employer|business|leadership|profession|(?:lead|manage|run) a team|head up|take charge)\b|работ|карьер|повышени|бизнес|руковод|должност|професси|команд[ау]/u, houses: [10], role: "AmK" },
  { topic: "home", match: /\b(?:move|moving|relocat\w*|abroad|overseas|another country|home|rent\w*|flat|households?|housing)\b|переезд|переех|за границ|жиль|аренд|квартир|недвижим/u, houses: [4] },
  { topic: "money", match: /\b(?:money|financ\w*|income|pay(?:ing|ments?)?|salary|earnings|savings|expenses|rent\w*|budget|afford)\b|доход|деньг|денег|финанс|зарплат|расход|оплат|бюджет|(?:^|\P{L})(?:за|вы)?плат(?:ить|ят|им|ит|ишь|ите|ил[аои]?|еж[а-я]*)(?!\p{L})/u, houses: [2] },
  { topic: "partner", match: /\b(?:marriage|marry|spouse|husband|wife|partner|relationships?|wedding)\b|брак|супруг|отношени|партн[её]р|замуж|женить|(?:^|\P{L})(?:муж[ауе]?|жен[аыеу])(?:$|\P{L})/u, houses: [7, 12], role: "DK" },
  { topic: "education", match: /\b(?:education|stud(?:y|ies|ying)|school|university|college|learn\w*)\b|уч[её]б|учиться|образован|обучен|университет/u, houses: [4, 5] },
  { topic: "self", match: /\b(?:identity|personality|self|image|reputation|purpose)\b|личност|характер|призвани|репутаци|самореализаци/u, houses: [1], role: "AK" },
];

const sahamName=/(?:^|\P{L})(?:sahams?|сахам(?:а|у|ов|ы|е|ами|ах)?)(?!\p{L})/u;
function selectSahams(q:string,topics:Topic[]) {
  const selected=new Set<SahamId>();
  if (sahamName.test(q)) {
    if (/pu[nṇ]ya|пунья|пунйа/u.test(q)) selected.add("punya");
    if (/(?:^|\P{L})(?:karma|карм[аы])(?!\p{L})/u.test(q)) selected.add("karma");
    if (/r[aā]jya|радж(?:ья|йа|я)/u.test(q)) selected.add("rajya");
    if (/parade[sś]|de[sś]h?antara|парад[еэ]ш|дешантар/u.test(q)) selected.add("paradesa");
    if (/(?:^|\P{L})(?:artha|артх[аы])(?!\p{L})/u.test(q)) selected.add("artha");
    if (/viv[aā]ha|вивах/u.test(q)) selected.add("vivaha");
    if (selected.size) return [...selected];
    return /(?:^|\P{L})(?:sahams|сахам(?:ы|ов|ами|ах))(?!\p{L})/u.test(q) ? [...SAHAMS] : [];
  }
  if (/\b(?:abroad|overseas|another country|international relocation|emigrat\w*|foreign country)\b|за границ|за рубеж|в другую стран|в другой стран|эмиграц/u.test(q)) selected.add("paradesa");
  if (topics.includes("work")) selected.add("karma");
  if (/\b(?:leadership|promotion|lead a team|manage a team|run a team|head up|take charge)\b|руковод|повышени|возглав/u.test(q)) selected.add("rajya");
  if (topics.includes("money")) selected.add("artha");
  if (topics.includes("partner")) selected.add("vivaha");
  return [...selected];
}

export function questionTools(chart: VargaChart, question: string) {
  const d1 = d1Links(chart);
  if (!d1) return null;
  const q = question.slice(0, 500).toLowerCase().replaceAll("ё", "е");
  const topics = routes.filter(r => r.match.test(q));
  const sahamFocus=selectSahams(q,topics.map(r=>r.topic));
  const asksVarsha = annualName.test(q) || munthaName.test(q) || muddaName.test(q) || patyayiniName.test(q) || tajikaName.test(q) || yearLordName.test(q) || contactName.test(q)
    || sahamName.test(q) || sahamFocus.includes("paradesa") || mediationName.test(q);

  const selected = new Set(topics.flatMap(t => t.houses));
  for (const m of q.matchAll(/(?:^|[^\p{L}\d])(1[0-2]|[1-9])(?:st|nd|rd|th|[- ]?(?:й|го|му|ом))?\s+(?:house\b|дом(?:а|у|е|ом)?(?:$|\P{L}))/gu)) selected.add(Number(m[1]));
  for (const m of q.matchAll(/(?:\bhouse|дом)\s*№?\s*(1[0-2]|[1-9])(?![\p{L}\d])/gu)) selected.add(Number(m[1]));
  for (const m of q.matchAll(/(?:^|[^\p{L}\d])[aа](1[0-2]|[1-9])(?![\p{L}\d])/gu)) selected.add(Number(m[1]));
  if (/\bal\b|арудха[- ]лагн/u.test(q)) selected.add(1);
  if (/\bul\b|упапад|upapada/u.test(q)) selected.add(12);
  const roles = new Set(topics.flatMap(t => t.role ? [t.role] : []));
  if (/\bak\b|atmakaraka|атмакарак/u.test(q)) roles.add("AK");
  if (/\bamk\b|amatyakaraka|аматьякарак/u.test(q)) roles.add("AmK");
  if (/\bdk\b|darakaraka|даракарак/u.test(q)) roles.add("DK");
  if (/\b(?:chara[- ]?)?karakas\b|анализ (?:чара[- ]?)?карак|чара[- ]?карак[иаы]/u.test(q)) {
    for (const role of KARAKA_ROLES) roles.add(role);
  }
  if (!selected.size && /\b(?:bhava[- ]?)?arudhas\b|анализ (?:бхава[- ]?)?арудх|бхава[- ]?арудх/u.test(q)) {
    for (const h of d1.houses) selected.add(h.number);
  }

  const houses = d1.houses.filter(h => selected.has(h.number));
  const rulers = new Set(houses.map(h => h.lord.name));
  const allPairs = /maitri|майтри/u.test(q);
  const allExchanges = /parivartana|паривартан|mutual exchange|обмен знак/u.test(q);
  const paka = selected.has(1) || /paaka|paka[- ]lagna|пака[- ]лагн/u.test(q);
  const arudhas = selected.size ? bhavaArudhas(chart, emptyArudhaSelection()).rows.filter(a => selected.has(a.house)) : [];
  const karakas = roles.size ? charaKarakas(chart).rows.filter(k => roles.has(k.role)) : [];
  const named = CLASSICAL.filter(name => namedPlanets[name].test(q));
  const relevant = new Set<Lord>([...rulers, ...named]);
  if (paka) relevant.add(d1.paka.name);
  for (const role of karakas) {
    const planet = role.planets[0]?.name;
    if (role.status === "assigned" && planet && planet !== "Rahu") relevant.add(planet);
  }
  const overview = !q.trim();
  const allHouses = overview || /bhava[- ]?bala|ashtaka?varga|\b[bs]av\b|бхава[- ]?бал|аштакаварг|сила домов|(?:rashi|graha)[- ]?drishti|(?:раши|граха)[- ]?дришти/u.test(q);
  const allPlanets = overview || /(?:shad|sthana|dig|kala|chesh?ta|drik|naisargika)[- ]?bala|(?:шад|стхана|диг|кала|чешта|дрик|найсаргика)[- ]?бал/u.test(q)
    || /baladi|vimsh?opaka|vaish?esh?ikamsa|балади|вимшопак|вайшешикамш|сила планет|\bbav\b|бхинна[- ]?аштакаварг/u.test(q)
    || /(?:ishta|kashta)[- ]?phala|(?:ишта|кашта)[- ]?пхал/u.test(q);
  const focus = {
    planets: CLASSICAL.filter(name => relevant.has(name) || (allPlanets && !relevant.size)),
    houses: d1.houses.map(h => h.number).filter(n => selected.has(n) || (allHouses && !selected.size && !named.length)),
    named,
  };
  return {
    method: QUESTION_METHOD, d1, topics: topics.map(r => r.topic), houses, arudhas, karakas, focus,
    natalHouses: chart.planets.map(p => ({ name: p.name, house: transitHouse(p.sign, d1.rising) })),
    paka: paka ? d1.paka : null,
    exchanges: d1.exchanges.filter(({ a, b }) => allExchanges || selected.has(a.house) || selected.has(b.house)),
    links: d1.links.filter(({ from, to }) => allPairs || (rulers.has(from) && rulers.has(to))),
    allExchanges, allPairs,
    asksAshtottari: ashtottariName.test(q),
    asksChara: charaName.test(q),
    asksNavamsha: navamshaName.test(q),
    asksVarsha, sahamFocus, asksSaham:sahamName.test(q), asksMediation:mediationName.test(q),
    needsTiming: asksVarsha || navamshaName.test(q) || charaName.test(q) || ashtottariName.test(q) || /\b(?:when|now|timing|periods?|transit\w*|dasha\w*|next|in six months|six months later|20\d\d)\b|когда|сейчас|полгода|через шесть месяц|период|транзит|даш[аиу]/u.test(q)
      || /\b(?:(?:tara|chandra)[ -]?bala|nava[ -]?tara)|(?:тара|чандра)[ -]?бал|нава[ -]?тар/u.test(q),
  };
}
