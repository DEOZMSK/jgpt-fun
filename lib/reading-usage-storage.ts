import { randomUUID } from "node:crypto";
import { get, list, put } from "@vercel/blob";
import { readBoundedUtf8Stream } from "./bounded-request-body";
import { HISTORY_DAYS } from "./chat-thread";
import { privateRead } from "./lab-storage";
import { parseUsageEntry, type UsageEntry } from "./reading-usage";

function usageRoot(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("Invalid month");
  const scope = process.env.VERCEL_ENV === "production" ? "production" : "test";
  return `reading-usage/v1/${scope}/${month}/`;
}

export async function saveUsage(entry: UsageEntry) {
  const month = entry.at.slice(0, 7);
  const record = parseUsageEntry(entry, month);
  await put(usageRoot(month) + randomUUID() + ".json", JSON.stringify(record), {
    access: "private", contentType: "application/json", addRandomSuffix: false,
    allowOverwrite: false, ttlDays: HISTORY_DAYS,
  });
}

export async function readUsageMonth(month: string) {
  // Current access limits allow at most 60 owner, 5 invited and 8 legacy attempts.
  const prefix = usageRoot(month);
  const { blobs, hasMore } = await list({ prefix, limit: 100 });
  if (hasMore) throw new Error("Usage reporting limit exceeded");
  const entries: UsageEntry[] = [];
  for (let i = 0; i < blobs.length; i += 10) {
    entries.push(...await Promise.all(blobs.slice(i, i + 10).map(async ({ pathname }) => {
      if (!pathname.startsWith(prefix)) throw new Error("Invalid usage path");
      const blob = await get(pathname, privateRead);
      if (blob?.statusCode !== 200) throw new Error("Missing usage record");
      return parseUsageEntry(JSON.parse(await readBoundedUtf8Stream(blob.stream, 2048)), month);
    })));
  }
  return entries.sort((a, b) => b.at.localeCompare(a.at));
}
