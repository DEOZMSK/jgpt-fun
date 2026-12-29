import assert from "node:assert/strict";
import test from "node:test";
import { auditQuality, qualityCases, qualityCatalog, qualityPayload, reviewQuality, type Catalog } from "./reading-quality";
import type { Choice } from "./owner-scenarios";

const choice: Choice = { divisions: [], periods: [], transit: "none", reason: "Test" };
function draft(item: typeof qualityCases[number], catalog: Catalog) {
  const payload = JSON.parse(qualityPayload(item, catalog));
  const facts: Catalog["facts"] = JSON.parse(payload.input).facts;
  assert.deepEqual(payload.text.format.schema.properties.insights.items.properties.ids.items.enum, facts.map(f => f.id));
  return { premise: "absent", takeaway: "Discuss the tradeoff.", nextStep: "Ask for the terms in writing.",
    insights: [...new Set(facts.map(f => f.group))].map((group, i) => ({
      group, ids: [facts.find(f => f.group === group)!.id], meaning: "Consider " + "abcdefghijklm"[i] + ".",
    })) };
}

test("a matched question produces chart-specific evidence and requires every linked theme", () => {
  const [a, b] = qualityCases;
  assert.equal(a.question, b.question);
  const plan: Choice = { ...choice, divisions: ["D2", "D4", "D9", "D10"], periods: ["vimshottari"] };
  const first = qualityCatalog(a, plan), second = qualityCatalog(b, plan);
  assert.notDeepEqual(first.facts, second.facts);
  const raw = draft(a, first);
  assert.deepEqual(auditQuality(a, first, raw).issues, []);
  assert.equal(auditQuality(b, second, raw).covered, 0);
  assert.equal(auditQuality(a, first, draft(b, second)).covered, 0);
  assert.equal(auditQuality(b, first, raw).covered, 0);
  raw.insights[1].ids = raw.insights[0].ids;
  assert.ok(auditQuality(a, first, raw).issues.some(i => i.includes("D2")));
  raw.insights[1].ids = ["imaginary"];
  assert.equal(auditQuality(a, first, raw).insights[1].sources.length, 0);
  const partial = qualityCatalog(a, choice);
  assert.equal(auditQuality(a, partial, draft(a, partial)).issues.length, 5);
});

test("same IDs in a different calculation cannot substantiate a claim or inflate coverage", () => {
  const item = qualityCases[2];
  const catalog = qualityCatalog(item, choice);
  const raw = draft(item, catalog);
  for (const alternate of [{ asOf: "2027-10-14T00:00:00.000Z" }, { until: "2027-10-14T00:00:00.000Z" },
    { version: "other-method" }, { engine: "other-engine" }]) {
    const result = auditQuality(item, { ...catalog, ...alternate }, raw);
    assert.equal(result.covered, 0);
    assert.equal(result.insights[0].sources.length, 0);
  }
  raw.insights[0].ids.push("D1-Moon");
  assert.equal(auditQuality(item, catalog, raw).covered, 0);
});

test("stored aliases survive JSON roundtrip and legacy or altered citations stay unverified", () => {
  const item = qualityCases[0];
  const plan: Choice = { ...choice, divisions: ["D2", "D4", "D9", "D10"], periods: ["yogini"] };
  const catalog = qualityCatalog(item, plan);
  const saved = JSON.stringify(catalog);
  const audit = auditQuality(item, JSON.parse(saved), draft(item, catalog));
  assert.deepEqual(reviewQuality(item, plan, catalog, audit).issues, []);
  assert.ok(!qualityPayload(item, catalog).includes(audit.calculation));
  const legacy = JSON.parse(JSON.stringify(audit));
  delete legacy.calculation;
  for (const row of legacy.insights) row.sources = [catalog.facts.find(f => f.group === row.group)];
  const reviewed = reviewQuality(item, plan, catalog, legacy);
  assert.ok(reviewed.issues.some(i => i.includes("Архивный")));
  assert.deepEqual(legacy.issues, []);
  audit.insights[0].sources[0].text = "Different placement";
  assert.ok(reviewQuality(item, plan, catalog, audit).issues.length);
  assert.equal(JSON.stringify(catalog), saved);
});

test("aspect controls produce opposite facts and catch incorrect verdicts and technical inventions", () => {
  for (const item of qualityCases.slice(5)) {
    const c = qualityCatalog(item, choice);
    assert.equal(c.aspect, item.id === 6);
    const r = draft(item, c);
    assert.equal(auditQuality(item, c, r).issues.length, 1);
    r.premise = c.aspect ? "supported" : "contradicted";
    assert.deepEqual(auditQuality(item, c, r).issues, []);
    r.nextStep = "Mars in Leo will definitely move on May 5.";
    assert.ok(auditQuality(item, c, r).issues.length);
  }
});

test("period change and interval events need independent citations", () => {
  const item = qualityCases[4];
  const c = qualityCatalog(item, { ...choice, periods: ["vimshottari", "yogini"], transit: "30days" });
  assert.equal(c.facts.filter(f => f.group === "events").length, 29);
  const raw = draft(item, c);
  assert.deepEqual(auditQuality(item, c, raw).issues, []);
  raw.insights = raw.insights.filter(r => !r.group.includes("change") && r.group !== "events");
  assert.equal(auditQuality(item, c, raw).issues.length, 2);
});

test("review distinguishes negation from a guarantee without changing the stored receipt", () => {
  const item = qualityCases[6];
  const catalog = qualityCatalog(item, choice);
  const raw = { ...draft(item, catalog), premise: "contradicted",
    takeaway: "Even if it were, it would not mean you are destined to struggle with opening up." };
  const prior = { ...auditQuality(item, catalog, raw), issues: ["Проверить утверждение вне расчётной части"] };
  assert.deepEqual(reviewQuality(item, choice, catalog, prior).issues, []);
  assert.equal(prior.issues.length, 1);
  raw.takeaway += " You are destined to struggle.";
  assert.equal(auditQuality(item, catalog, raw).issues.length, 1);
  assert.ok(reviewQuality(item, choice, { ...catalog, engine: "other" }, prior).issues.length > 1);
});
