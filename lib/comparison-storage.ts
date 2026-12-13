import { get, list, put } from "@vercel/blob";
import { readBoundedUtf8Stream } from "./bounded-request-body";
import { isReadingTurnId, isRecord } from "./chat-thread";
import { privateRead } from "./lab-storage";
import { COMPARISONS_PER_MONTH, type Comparison } from "./model-comparison";
import { parseUsageEntry } from "./reading-usage";

function prefix(key: string, month: string) {
  if (!/^[a-f0-9]{64}$/.test(key) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("Invalid scope");
  const stage = process.env.VERCEL_ENV === "production" ? "production" : "test";
  return `model-comparisons/v1/${stage}/${key}/${month}/`;
}

const strings = (items: unknown) => Array.isArray(items) && items.every(item => typeof item === "string");

export async function readComparisons(key: string, month: string): Promise<Comparison[]> {
  const root = prefix(key, month);
  const page = await list({ prefix: root, limit: COMPARISONS_PER_MONTH });
  if (page.hasMore) throw new Error("Unexpected comparison count");
  const rows = await Promise.all(page.blobs.map(async ({ pathname }) => {
    if (!pathname.startsWith(root)) throw new Error("Invalid comparison scope");
    const blob = await get(pathname, privateRead);
    if (blob?.statusCode !== 200) throw new Error("Comparison unavailable");
    const r = JSON.parse(await readBoundedUtf8Stream(blob.stream, 64 * 1024));
    if (!isRecord(r) || typeof r.at !== "string" || !r.at.startsWith(month + "-") ||
        typeof r.question !== "string" || typeof r.asOf !== "string" ||
        !(r.turnId === null || isReadingTurnId(r.turnId)) || !strings(r.sections) || !strings(r.notices) ||
        !Array.isArray(r.results) || ![0, 2].includes(r.results.length)) throw new Error("Invalid comparison");
    for (const row of r.results) {
      if (!isRecord(row) || typeof row.requested !== "string" || typeof row.elapsedMs !== "number" ||
          !(row.answer === null || typeof row.answer === "string") || !strings(row.basis) ||
          !(row.error === null || typeof row.error === "string") || !isRecord(row.usage) ||
          typeof row.usage.at !== "string") throw new Error("Invalid comparison row");
      row.usage = parseUsageEntry(row.usage, row.usage.at.slice(0, 7));
    }
    return r as Comparison;
  }));
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

export async function claimComparison(key: string, run: Comparison, used: number) {
  if (!Number.isInteger(used) || used < 0 || used >= COMPARISONS_PER_MONTH) throw new Error("Comparison limit");
  const path = prefix(key, run.at.slice(0, 7)) + (used + 1) + ".json";
  const options = { access: "private", contentType: "application/json", ttlDays: 40, addRandomSuffix: false } as const;
  // Claim a numbered slot before inference. Stale listings cannot overwrite it.
  const claim = await put(path, JSON.stringify(run), { ...options, allowOverwrite: false });
  return () => put(path, JSON.stringify(run), { ...options, ifMatch: claim.etag });
}
