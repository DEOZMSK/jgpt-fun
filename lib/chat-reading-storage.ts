import { createHash } from "node:crypto";
import { BlobNotFoundError, head, put } from "@vercel/blob";
import { ASTROLOGY_VERSION } from "./astrology/contracts";
import type { ChatBirth } from "./chat-birth";
import type { calculateChatReadingFacts } from "./chat-reading-calculation";

function readingPath(accountKey: string, birth: ChatBirth) {
  if (!/^[a-f0-9]{64}$/.test(accountKey)) throw new Error("Invalid storage key");
  const input = [ASTROLOGY_VERSION, birth.utc, birth.latitude, birth.longitude, birth.nodes];
  const fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  return `reading-facts/v1/${accountKey}/${fingerprint}.json`;
}

export async function hasChatReading(accountKey: string, birth: ChatBirth) {
  try {
    await head(readingPath(accountKey, birth));
    return true;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return false;
    throw error;
  }
}

export async function saveChatReading(accountKey: string, birth: ChatBirth, facts: ReturnType<typeof calculateChatReadingFacts>) {
  try {
    await put(readingPath(accountKey, birth), JSON.stringify(facts), {
      access: "private", contentType: "application/json", allowOverwrite: false,
    });
  } catch (error) {
    if (!await hasChatReading(accountKey, birth)) throw error;
  }
}
