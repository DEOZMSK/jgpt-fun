import assert from "node:assert/strict";
import test from "node:test";
import { selectHistoryPage } from "./chat-history-storage";

test("history pages return recent entries without gaps or duplicates when a new answer arrives", () => {
  const prefix = "chat-history/v1/synthetic/turns/";
  const now = Date.parse("2026-12-13T12:00:00Z");
  const id = (n: number) => `22222222-1111-4444-8888-${String(n).padStart(12, "0")}`;
  const blob = (n: number, uploadedAt: Date) => ({ pathname: `${prefix}${id(n)}.json`, uploadedAt });
  const entries = Array.from({ length: 43 }, (_, i) => blob(i, new Date(now - 60_000 + Math.floor(i / 2) * 1000)));
  const expired = blob(900, new Date(now - 365 * 86_400_000));
  const newer = blob(901, new Date(now));
  const recent = selectHistoryPage([expired, ...entries], prefix, now);
  assert.equal(recent.ids.length, 20);
  assert.ok(recent.olderThan);
  const middle = selectHistoryPage([newer, expired, ...entries], prefix, now, recent.olderThan);
  assert.ok(middle.olderThan);
  const oldest = selectHistoryPage([newer, expired, ...entries], prefix, now, middle.olderThan);
  assert.equal(oldest.olderThan, null);
  assert.deepEqual([...oldest.ids, ...middle.ids, ...recent.ids], entries.map((_, i) => id(i)));
  assert.throws(() => selectHistoryPage(entries, prefix, now, "../../another-account"), /Invalid history cursor/);
  assert.throws(() => selectHistoryPage(entries, "another-account/", now), /Unexpected history entry/);
});
