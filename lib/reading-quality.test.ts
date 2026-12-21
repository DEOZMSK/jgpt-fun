import assert from "node:assert/strict";
import test from "node:test";
import { auditQuality, qualityCases, qualityCatalog, reviewQuality, type Catalog } from "./reading-quality";
import type { Choice } from "./owner-scenarios";

const choice: Choice = { divisions: [], periods: [], transit: "none", reason: "Test" };
function draft(catalog: Catalog) {
  return { premise: "absent", takeaway: "Discuss the tradeoff.", nextStep: "Ask for the terms in writing.",
    insights: [...new Set(catalog.facts.map(f => f.group))].map((group, i) => ({
      group, ids: [catalog.facts.find(f => f.group === group)!.id], meaning: "Consider " + "abcdefghijklm"[i] + ".",
    })) };
}

test("a matched question produces chart-specific evidence and requires every linked theme", () => {
  const [a, b] = qualityCases;
  assert.equal(a.question, b.question);
  const plan: Choice = { ...choice, divisions: ["D2", "D4", "D9", "D10"], periods: ["vimshottari"] };
  const first = qualityCatalog(a, plan), second = qualityCatalog(b, plan);
  assert.notDeepEqual(first.facts, second.facts);
  const raw = draft(first);
  assert.deepEqual(auditQuality(a, first, raw).issues, []);
  raw.insights[1].ids = ["D1-Moon"];
  assert.ok(auditQuality(a, first, raw).issues.some(i => i.includes("D2")));
  raw.insights[1].ids = ["imaginary"];
  assert.equal(auditQuality(a, first, raw).insights[1].sources.length, 0);
  const partial = qualityCatalog(a, choice);
  assert.equal(auditQuality(a, partial, draft(partial)).issues.length, 5);
});

test("aspect controls produce opposite facts and catch incorrect verdicts and technical inventions", () => {
  for (const item of qualityCases.slice(5)) {
    const c = qualityCatalog(item, choice);
    assert.equal(c.aspect, item.id === 6);
    const r = draft(c);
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
  const raw = draft(c);
  assert.deepEqual(auditQuality(item, c, raw).issues, []);
  raw.insights = raw.insights.filter(r => !r.group.includes("change") && r.group !== "events");
  assert.equal(auditQuality(item, c, raw).issues.length, 2);
});

test("review distinguishes negation from a guarantee without changing the stored receipt", () => {
  const item = qualityCases[6];
  const catalog = qualityCatalog(item, choice);
  const raw = { ...draft(catalog), premise: "contradicted",
    takeaway: "Even if it were, it would not mean you are destined to struggle with opening up." };
  const prior = { ...auditQuality(item, catalog, raw), issues: ["Проверить утверждение вне расчётной части"] };
  assert.deepEqual(reviewQuality(item, choice, catalog, prior).issues, []);
  assert.equal(prior.issues.length, 1);
  raw.takeaway += " You are destined to struggle.";
  assert.equal(auditQuality(item, catalog, raw).issues.length, 1);
  assert.ok(reviewQuality(item, choice, { ...catalog, engine: "other" }, prior).issues.length > 1);
});
