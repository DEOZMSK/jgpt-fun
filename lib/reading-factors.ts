import { DASHA_LEVELS } from "./astrology/dasha";
import { CLASSICAL } from "./astrology/d1-links";
import { signDignity } from "./astrology/planet-condition";
import type { archivedReading } from "./chat-reading-source";
import { topicCharts } from "./owner-selection";
import type { ReadingClaim } from "./reading-claims";

type Archive = NonNullable<ReturnType<typeof archivedReading>>;
const body = (name: string) => name === "Rahu" || name === "Ketu" ? "nodes" : name;

// Keys live for one archive only. Equal groups are dependent. Distinct groups
// imply neither independence nor a score. Only opaque group labels leave the server.
export function factorGroups(archive: Archive) {
  const keys = new Map<string, string>(), groups = new Map<string, string>();
  function add(id: string, key: string) {
    if (groups.has(id)) throw new Error("Duplicate source row");
    if (!keys.has(key)) keys.set(key, "F" + (keys.size + 1));
    groups.set(id, keys.get(key)!);
  }
  for (const { varga, rows } of archive.charts)
    for (const { name } of rows) add(`${varga}-${name}`, "natal/" + body(name));
  // Two clocks use the same birth Moon. Subperiods are nested in a parent.
  for (const { system, at, periods } of archive.dashas)
    for (const { level } of periods) add(`${system}-${DASHA_LEVELS[level]}`, "periods/" + at);
  const t = archive.transit;
  if (t?.kind === "moment") {
    for (const { planet } of t.positions) add("transit-" + planet, "transit/" + body(planet));
  } else if (t?.kind === "year") {
    t.events.forEach((event, index) => add("transit-event-" + (index + 1),
      [event.at, event.kind, body(event.planet)].join("/")));
  } else if (t?.kind === "sade-sati") {
    t.intervals.forEach((interval, index) => add("sade-sati-" + (index + 1), interval.start + "/" + interval.end));
  }
  return groups;
}

function reviewPeriods(dashas: Archive["dashas"]) {
  const vim = dashas.find(d => d.system === "vimshottari");
  const yog = dashas.find(d => d.system === "yogini");
  if (!vim || !yog || vim.at !== yog.at) return [];
  return vim.periods.flatMap(p => {
    const other = yog.periods.find(r => r.level === p.level);
    if (!other) return [];
    const level = DASHA_LEVELS[p.level];
    return [{
      level, same: p.lord === other.lord,
      vim: { id: "vimshottari-" + level, lord: p.lord },
      yog: { id: "yogini-" + level, lord: other.lord },
    }];
  });
}

// Owner-only comparison of archived facts. Never re-run the chart, use today's
// question selector, or count an unassigned role or neutral sign as opposition.
export function reviewFactors(archive: Archive, claims: ReadingClaim[]) {
  const groups = factorGroups(archive);
  const related = new Map<string, Map<string, { label: string; claims: number[] }>>();
  claims.forEach(({ sources }, index) => {
    for (const { id, label } of sources) {
      const key = groups.get(id);
      if (!key) throw new Error("Unknown calculation row");
      const rows = related.get(key) ?? new Map<string, { label: string; claims: number[] }>();
      const row = rows.get(id) ?? { label, claims: [] };
      row.claims.push(index + 1);
      rows.set(id, row);
      related.set(key, rows);
    }
  });
  const repeated = [...related.values()].flatMap(rows => {
    if (rows.size === 1 && [...rows.values()][0].claims.length === 1) return [];
    return [[...rows].map(([id, row]) => ({ id, ...row }))];
  });
  const pick = archive.selection;
  const roles = archive.charts[0].rows.flatMap(({ name }) => {
    const houses = pick?.houses.filter(h => h.lord === name).map(h => h.house) ?? [];
    const karakas = pick?.roles.filter(r => r.planet === name).map(r => r.role) ?? [];
    return houses.length + karakas.length > 1 ? [{ id: "D1-" + name, name, houses, karakas }] : [];
  });
  const dignities = CLASSICAL.flatMap(name => {
    const rows = archive.charts.flatMap(({ varga, rows }) => {
      const position = rows.find(r => r.name === name);
      if (!position) return [];
      const { sign } = position;
      const { own, exalted, debilitated } = signDignity(name, sign);
      // E.g. Mercury in Virgo occupies one row even though both flags apply.
      return own || exalted || debilitated
        ? [{ id: varga + "-" + name, varga, sign, own, exalted, debilitated }] : [];
    });
    if (rows.length < 2) return [];
    const mixed = rows.some(r => r.debilitated) && rows.some(r => !r.debilitated);
    return [{ name, mixed, rows }];
  });
  return { repeated, roles, dignities, periods: reviewPeriods(archive.dashas) };
}

// Compare references, never infer the meaning of the prose from a citation.
// A focused claim may reasonably use only one side. A reader can follow up.
export function reviewCoverage(archive: Archive, claims: ReadingClaim[]) {
  const pick = archive.selection;
  if (!pick?.factorMethod || !claims.length) return null;
  const factors = reviewFactors(archive, claims);
  const refs = claims.map(c => new Set(c.sources.map(s => s.id)));
  const cited = [...new Set(refs.flatMap(ids => [...ids]))];
  const subjects = archive.charts.filter(({ varga }) =>
    pick.topics.some(topic => topicCharts[topic] === varga));
  const uncited = subjects.filter(c => !cited.some(id => id.startsWith(c.varga + "-"))).map(c => c.varga);
  const dated = pick.timing !== "none";
  const missingTime = dated && !cited.some(id => /^(?:vimshottari|yogini|transit|sade-sati)-/u.test(id));
  const contrasts = factors.dignities.filter(d => d.mixed).map(({ name, rows }) => {
    const points = refs.flatMap((ids, index) => {
      const used = rows.filter(r => ids.has(r.id));
      if (!used.length) return [];
      const opposite = rows.filter(r => r.debilitated !== used[0].debilitated);
      const together = opposite.some(r => ids.has(r.id));
      const elsewhere = together ? [] : refs.flatMap((other, i) =>
        opposite.some(r => other.has(r.id)) ? [i + 1] : []);
      return [{ number: index + 1, together, elsewhere, missing: together || elsewhere.length ? [] : opposite }];
    });
    return { name, points };
  });
  return { ...factors, contrasts, uncited, missingTime, needsMoreThanFour: subjects.length + Number(dated) > 4 };
}
