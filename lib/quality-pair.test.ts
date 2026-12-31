import test from "node:test";
import assert from "node:assert/strict";
import type { Choice } from "./owner-scenarios";
import { ownerQuality, type ScenarioView } from "./owner-scenario-storage";
import { compareQualityPair } from "./quality-pair";
import { qualityCases, qualityCatalog, qualityPayload, auditQuality, reviewQuality, type Catalog } from "./reading-quality";

function samples(): ScenarioView["steps"] {
  return qualityCases.slice(0, 2).flatMap(item => {
    const choice: Choice = { divisions: ["D2", "D4", "D9", "D10"],
      periods: item.id === 1 ? ["vimshottari"] : ["yogini"], transit: "none", reason: "Test" };
    const catalog = qualityCatalog(item, choice);
    const facts: Catalog["facts"] = JSON.parse(JSON.parse(qualityPayload(item, catalog)).input).facts;
    const draft = {
      premise: "absent",
      takeaway: item.id === 1 ? "Review the offer." : "REVIEW the offer!",
      nextStep: item.id === 1 ? "Agree on a date to discuss the rent and travel costs together." : "Ask for written terms.",
      insights: [...new Set(facts.map(f => f.group))].map((group, i) => ({
        group, ids: [facts.find(f => f.group === group)!.id],
        meaning: item.id === 2 && i === 1 ? "Make time to discuss the rent and travel costs together." :
          item.profile + " option " + "abcdef"[i],
      })),
    };
    const audit = reviewQuality(item, choice, catalog, auditQuality(item, catalog, draft));
    assert.deepEqual(audit.issues, []);
    const step = { id: item.id, profile: item.profile, question: item.question, state: "ready" as const, reserved: 1 };
    return [{ ...step, catalog, choice }, { ...step, audit }];
  });
}

test("free review rechecks the saved pair without writes or provider access", async () => {
  const steps = samples();
  const io = {
    read: async (index: number) => structuredClone(steps[index] ?? null),
    put: async () => assert.fail("unexpected write"),
    saveUsage: async () => assert.fail("unexpected charge"),
    send: async () => assert.fail("unexpected model call"),
  };
  const run = async () => compareQualityPair((await ownerQuality("review", "", io)).steps);
  assert.equal((await run()).state, "compared");
  steps[3].audit!.insights[0].sources[0].id = steps[1].audit!.insights[0].sources[0].id;
  assert.equal((await run()).state, "unverified");
});

test("reviewed relocation examples compare cited facts, distinguish unmatched groups and spot moved phrases", () => {
  const steps = samples();
  const before = structuredClone(steps);
  const pair = compareQualityPair(steps);
  assert.equal(pair.state, "compared");
  assert.deepEqual(pair.rows.filter(row => row.comparison === "single").map(r => r.group), ["vimshottari", "yogini"]);
  assert.ok(pair.rows.some(row => row.comparison === "different" && row.sydney?.facts.length && row.delhi?.facts.length));
  assert.equal(pair.rows.find(r => r.group === "D2")?.delhi?.meaning, steps[3].audit!.insights[1].meaning);
  assert.deepEqual(pair.repeats, [
    { sydney: "takeaway", delhi: "takeaway", text: "review the offer" },
    { sydney: "nextStep", delhi: "D2", text: "to discuss the rent and travel costs together" },
  ]);
  assert.deepEqual(steps, before);
});

test("different scoped IDs for the same cited labels in reverse order do not inflate differences", () => {
  const steps = samples();
  const [first, a, second, b] = steps;
  const facts = first.catalog!.facts.filter(f => f.group === "D1").slice(0, 2);
  second.catalog!.facts = [...facts, ...second.catalog!.facts.filter(f => f.group !== "D1")];
  a.audit!.insights[0].sources = facts;
  b.audit!.insights[0].sources = facts.map(f => ({ ...f, id: "other-" + f.id })).reverse();
  const pair = compareQualityPair(steps);
  assert.equal(pair.state, "compared");
  assert.equal(pair.rows.find(r => r.group === "D1")?.comparison, "same");
});

test("quoted prompt, shared seven-word fragments and later scenarios add no false matches", () => {
  const steps = samples();
  const a = steps[1].audit!, b = steps[3].audit!;
  a.takeaway = b.takeaway = steps[0].question;
  a.nextStep = "Plan to discuss the rent and travel costs.";
  b.insights[1].meaning = "Remember to discuss the rent and travel costs.";
  const pair = compareQualityPair([...steps, ...steps]);
  assert.equal(pair.state, "compared");
  assert.deepEqual(pair.repeats, []);
  assert.deepEqual(pair, compareQualityPair(steps));
});

test("a missing result is distinct from an unverifiable, unrelated or stale pair", () => {
  const steps = samples();
  assert.deepEqual(compareQualityPair(steps.slice(0, 3)), { state: "missing" });
  for (const change of [
    () => { steps[3].state = "failed"; },
    () => { steps[3].profile = "Other"; },
    () => { steps[2].question = steps[3].question = "Different question"; },
    () => { steps[2].catalog!.asOf = "another date"; },
    () => { steps[3].audit!.issues.push("Stale evidence"); },
    () => { steps[3].audit!.calculation = steps[1].audit!.calculation; },
    () => { steps[3].audit!.insights[0].sources[0].text = "Not in this selection"; },
  ]) {
    const original = structuredClone(steps);
    change();
    assert.deepEqual(compareQualityPair(steps), { state: "unverified" });
    steps.splice(0, steps.length, ...original);
  }
});
