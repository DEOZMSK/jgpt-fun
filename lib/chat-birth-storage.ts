import { get, put } from "@vercel/blob";
import type { ChatBirth } from "./chat-birth";
import { privateRead } from "./lab-storage";

function profilePath(accountKey: string) {
  if (!/^[a-f0-9]{64}$/.test(accountKey)) throw new Error("Invalid storage key");
  return `birth-profiles/v1/${accountKey}.json`;
}

export async function readChatBirth(accountKey: string): Promise<ChatBirth | null> {
  const result = await get(profilePath(accountKey), privateRead);
  if (result?.statusCode !== 200) return null;
  return await new Response(result.stream).json() as ChatBirth;
}

export async function saveChatBirth(accountKey: string, birth: ChatBirth): Promise<"saved" | "already_exists"> {
  const body = JSON.stringify(birth);
  const matches = (existing: ChatBirth) => JSON.stringify(existing) === body;
  const existing = await readChatBirth(accountKey);
  if (existing) return matches(existing) ? "saved" : "already_exists";

  try {
    await put(profilePath(accountKey), body, { access: "private", contentType: "application/json", allowOverwrite: false });
    return "saved";
  } catch (error) {
    // Handle a concurrent first save or a committed write whose response was lost.
    const committed = await readChatBirth(accountKey);
    if (committed) return matches(committed) ? "saved" : "already_exists";
    throw error;
  }
}
