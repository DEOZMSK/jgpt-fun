import { BlobPreconditionFailedError, del, get, head, list, put } from "@vercel/blob";
import { readBoundedUtf8Stream } from "./bounded-request-body";
import { HISTORY_DAYS, isHistoryCursor, isReadingTurn, isReadingTurnId, withinHistoryWindow, type StoredReadingTurn } from "./chat-thread";
import { privateRead } from "./lab-storage";

function historyRoot(accountKey: string) {
  if (!/^[a-f0-9]{64}$/.test(accountKey)) throw new Error("Invalid storage key");
  return `chat-history/v1/${accountKey}/`;
}

export async function readChatTurn(accountKey: string, id: string, now = Date.now()): Promise<StoredReadingTurn | null> {
  if (!isReadingTurnId(id)) return null;
  const blob = await get(`${historyRoot(accountKey)}turns/${id}.json`, privateRead);
  if (blob === null) return null;
  if (blob.statusCode !== 200) throw new Error("Unexpected history response");
  const value: unknown = JSON.parse(await readBoundedUtf8Stream(blob.stream, 32 * 1024));
  if (!isReadingTurn(value) || value.id !== id || !("chartKey" in value) ||
      typeof value.chartKey !== "string" || !/^[a-f0-9]{64}$/.test(value.chartKey)) {
    throw new Error("Invalid history entry");
  }
  return withinHistoryWindow(value.at, now) ? value as StoredReadingTurn : null;
}

export function selectHistoryPage(blobs: ReadonlyArray<{ pathname: string; uploadedAt: Date }>, prefix: string, now: number, before?: string) {
  if (before !== undefined && !isHistoryCursor(before)) throw new Error("Invalid history cursor");
  const entries = blobs.map(({ pathname, uploadedAt }) => {
    const id = pathname.slice(prefix.length, -5);
    if (pathname !== `${prefix}${id}.json` || !isReadingTurnId(id)) throw new Error("Unexpected history entry");
    const at = uploadedAt.toISOString();
    return { id, at, cursor: `${at}/${id}` };
  }).filter(entry => withinHistoryWindow(entry.at, now) && (before === undefined || entry.cursor < before))
    .sort((a, b) => b.cursor.localeCompare(a.cursor));
  const page = entries.slice(0, 20);
  return { ids: page.map(entry => entry.id).reverse(), olderThan: entries.length > page.length ? page.at(-1)!.cursor : null };
}

export async function readChatHistory(accountKey: string, before?: string) {
  const prefix = `${historyRoot(accountKey)}turns/`;
  const now = Date.now();
  // A rolling year spans at most 13 calendar months. The maximum configured
  // owner allowance is 60/month, in addition to any original pilot turns.
  const entries = await list({ prefix, limit: 1000 });
  if (entries.hasMore) throw new Error("History page limit exceeded");
  const { ids, olderThan } = selectHistoryPage(entries.blobs, prefix, now, before);
  const turns = await Promise.all(ids.map(id => readChatTurn(accountKey, id, now)));
  return { turns: turns.filter(turn => turn !== null), olderThan };
}

export async function saveReadingTurn(accountKey: string, turn: StoredReadingTurn) {
  if (!isReadingTurnId(turn.id)) throw new Error("Invalid turn ID");
  await put(`${historyRoot(accountKey)}turns/${turn.id}.json`, JSON.stringify(turn), {
    access: "private", contentType: "application/json", addRandomSuffix: false, allowOverwrite: false, ttlDays: HISTORY_DAYS,
  });
}

/** Claim a single writer across devices. The lease outlasts the route's maxDuration. */
export async function acquireChatThread(accountKey: string) {
  const path = `${historyRoot(accountKey)}lease.json`;
  const existing = await get(path, privateRead);
  if (existing && existing.statusCode !== 200) throw new Error("Unexpected lease response");
  if (existing) {
    const until: unknown = JSON.parse(await readBoundedUtf8Stream(existing.stream, 64));
    if (typeof until !== "number" || !Number.isSafeInteger(until)) throw new Error("Invalid lease");
    if (until > Date.now()) return null;
  }

  let etag: string;
  try {
    ({ etag } = await put(path, JSON.stringify(Date.now() + 90_000), {
      access: "private", contentType: "application/json", addRandomSuffix: false, ttlDays: 1,
      ...(existing ? { ifMatch: existing.blob.etag } : { allowOverwrite: false }),
    }));
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError || (!existing && await head(path).catch(() => null))) return null;
    throw error;
  }
  return () => del(path, { ifMatch: etag }).catch(() => {
    // An interrupted cleanup leaves the lease reclaimable after 90 seconds.
  });
}
