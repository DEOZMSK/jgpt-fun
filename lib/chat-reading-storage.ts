import { createHash } from "node:crypto";
import { BlobNotFoundError, get, head, list, put } from "@vercel/blob";
import { ASTROLOGY_VERSION } from "./astrology/contracts";
import { readBoundedUtf8Stream } from "./bounded-request-body";
import type { ChatBirth } from "./chat-birth";
import type { calculateChatReadingFacts } from "./chat-reading-calculation";
import { privateRead } from "./lab-storage";
import type { ReadingAccess } from "./reading-access";

export function chatReadingFingerprint(birth: ChatBirth) {
  const input = [ASTROLOGY_VERSION, birth.utc, birth.latitude, birth.longitude, birth.nodes];
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function readingPath(accountKey: string, chartKey: string, format: 1 | 2) {
  if (!/^[a-f0-9]{64}$/.test(accountKey) || !/^[a-f0-9]{64}$/.test(chartKey)) throw new Error("Invalid storage key");
  return `reading-facts/v${format}/${accountKey}/${chartKey}.json`;
}

export async function hasChatReading(accountKey: string, birth: ChatBirth, format: 1 | 2 = 1) {
  try {
    await head(readingPath(accountKey, chatReadingFingerprint(birth), format));
    return true;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return false;
    throw error;
  }
}

export async function readChatReading(accountKey: string, chartKey: string, format: 1 | 2 = 1) {
  const result = await get(readingPath(accountKey, chartKey, format), privateRead);
  if (result?.statusCode !== 200) return null;
  const body = await readBoundedUtf8Stream(result.stream, 128 * 1024);
  return { facts: JSON.parse(body) as unknown, digest: createHash("sha256").update(body).digest("hex") };
}

export function reservationPrefix(access: ReadingAccess) {
  if (access.kind === "pilot") return "reading-preview/v1/attempts/";
  const group = access.kind === "owner-monthly" ? "reading-owner" : "reading-invited";
  return `${group}/v1/${access.accountKey}/${access.month}/`;
}

async function takenSlots(prefix: string) {
  const reservations = await list({ prefix, limit: 100 });
  if (reservations.hasMore) throw new Error("Unexpected reading reservation count");
  return new Set(reservations.blobs.map(blob => blob.pathname));
}

export async function remainingAttempts(access: ReadingAccess) {
  const prefix = reservationPrefix(access);
  const taken = await takenSlots(prefix);
  let remaining = 0;
  for (let slot = access.firstSlot; slot <= access.lastSlot; slot++) {
    if (!taken.has(prefix + slot)) remaining++;
  }
  return remaining;
}

/** Atomic, shared across deployments. A failed provider call still uses its reservation. */
export async function reserveReadingAttempt(access: ReadingAccess) {
  const prefix = reservationPrefix(access);
  const taken = await takenSlots(prefix);
  for (let slot = access.firstSlot; slot <= access.lastSlot; slot++) {
    const path = `${prefix}${slot}`;
    if (taken.has(path)) continue;
    try {
      await put(path, "reserved", {
        access: "private", addRandomSuffix: false, allowOverwrite: false,
        ...(access.kind !== "pilot" ? { ttlDays: 40 } : {}),
      });
      return true;
    } catch (error) {
      try {
        await head(path);
      } catch {
        throw error;
      }
    }
  }
  return false;
}

export async function saveChatReading(accountKey: string, birth: ChatBirth, facts: ReturnType<typeof calculateChatReadingFacts>) {
  try {
    await put(readingPath(accountKey, chatReadingFingerprint(birth), 2), JSON.stringify(facts), {
      access: "private", contentType: "application/json", addRandomSuffix: false, allowOverwrite: false,
    });
  } catch (error) {
    if (!await hasChatReading(accountKey, birth, 2)) throw error;
  }
}
