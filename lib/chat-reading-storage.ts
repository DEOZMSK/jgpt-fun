import { createHash } from "node:crypto";
import { BlobNotFoundError, get, head, put } from "@vercel/blob";
import { ASTROLOGY_VERSION } from "./astrology/contracts";
import { readBoundedUtf8Stream } from "./bounded-request-body";
import type { ChatBirth } from "./chat-birth";
import type { calculateChatReadingFacts } from "./chat-reading-calculation";
import { privateRead } from "./lab-storage";
import type { ReadingPreviewAccess } from "./reading-preview-access";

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

/** A fixed, deployment-independent cap for the closed test. Failed calls also use a slot. */
export async function reserveReadingAttempt({ firstSlot, lastSlot }: ReadingPreviewAccess) {
  for (let slot = firstSlot; slot <= lastSlot; slot++) {
    const path = `reading-preview/v1/attempts/${slot}`;
    try {
      await put(path, "reserved", {
        access: "private", addRandomSuffix: false, allowOverwrite: false,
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
