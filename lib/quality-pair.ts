import type { ScenarioView } from "./owner-scenario-storage";

type Step = ScenarioView["steps"][number];
type Audit = NonNullable<Step["audit"]>;

// Use only the two synthetic relocation cases from a server-reviewed series.
// The server validates the archived, chart-specific citation IDs on review.
function checked(selection: Step, answer: Step, id: number, profile: string) {
  const { catalog } = selection;
  const { audit } = answer;
  if (!catalog || !audit || [selection, answer].some(s => s.state !== "ready" ||
      s.id !== id || s.profile !== profile || s.question !== selection.question) ||
      !/^[a-f0-9]{64}$/.test(audit.calculation) || audit.issues.length ||
      !audit.insights.length || audit.covered !== audit.insights.length ||
      audit.insights.some(line => !line.sources.length || line.sources.some(source =>
        source.group !== line.group || !catalog.facts.some(f => f.group === source.group && f.text === source.text))))
    return null;
  return { catalog, audit };
}

function passages(audit: Audit) {
  return [
    { group: "takeaway", text: audit.takeaway },
    ...audit.insights.map(line => ({ group: line.group, text: line.meaning })),
    { group: "nextStep", text: audit.nextStep },
  ];
}

function words(text: string) {
  return text.normalize("NFKC").toLowerCase().replaceAll("’", "'").match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) ?? [];
}

// Compare prose only. Ignore shared eight-word runs copied from the question.
// Exact short passages also count. Keep at most one match per Delhi passage.
function overlaps(a: Audit, b: Audit, question: string) {
  const index = new Map<string, string>();
  const prompt = " " + words(question).join(" ") + " ";
  function keys(text: string) {
    const tokens = words(text);
    const matches: string[] = [];
    if (!tokens.length) return matches;
    const width = Math.min(8, tokens.length);
    for (let i = 0; i + width <= tokens.length; i++) {
      const part = tokens.slice(i, i + width).join(" ");
      if (!prompt.includes(" " + part + " ")) matches.push(part);
    }
    return matches;
  }
  for (const line of passages(a)) for (const key of keys(line.text)) index.set(key, line.group);
  return passages(b).flatMap(line => {
    const text = keys(line.text).find(key => index.has(key));
    return text ? [{ sydney: index.get(text)!, delhi: line.group, text }] : [];
  });
}

export function compareQualityPair(steps: ScenarioView["steps"]) {
  const [first, firstAnswer, second, secondAnswer] = steps;
  if (!first?.catalog || !firstAnswer?.audit || !second?.catalog || !secondAnswer?.audit)
    return { state: "missing" } as const;
  const a = checked(first, firstAnswer, 1, "Sydney");
  const b = checked(second, secondAnswer, 2, "Delhi");
  if (!a || !b || !first.question.trim() || first.question !== second.question ||
      a.audit.calculation === b.audit.calculation || a.catalog.version !== b.catalog.version ||
      a.catalog.engine !== b.catalog.engine || a.catalog.asOf !== b.catalog.asOf || a.catalog.until !== b.catalog.until)
    return { state: "unverified" } as const;

  // Scoped IDs differ by design. Compare cited fact labels without regard to order.
  const groups = new Set([...a.audit.insights, ...b.audit.insights].map(line => line.group));
  const rows = [...groups].map(group => {
    const sources = (audit: Audit) => {
      const line = audit.insights.find(l => l.group === group);
      return line && { facts: line.sources.map(s => s.text).sort(), meaning: line.meaning };
    };
    const sydney = sources(a.audit), delhi = sources(b.audit);
    const comparison = !sydney || !delhi ? "single" : JSON.stringify(sydney.facts) === JSON.stringify(delhi.facts) ? "same" : "different";
    return { group, sydney, delhi, comparison };
  });
  return { state: "compared", rows, repeats: overlaps(a.audit, b.audit, first.question) } as const;
}
