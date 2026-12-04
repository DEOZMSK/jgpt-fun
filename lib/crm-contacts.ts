import descope from "@descope/node-sdk";
import { get, list, put } from "@vercel/blob";
import { accountStorageKey, privateRead, privateStorageConfigured } from "./lab-storage";

const contactPrefix = "verified-contacts/v1/";
const contactLimit = 100;

function emailAddress(value: unknown) {
  if (typeof value !== "string") return null;
  const email = value.trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
}

export function verifiedContactEmail(accountId: string, profile: {
  userId?: string;
  email?: string;
  verifiedEmail?: boolean;
}) {
  if (!accountId || profile.userId !== accountId || profile.verifiedEmail !== true) return null;
  return emailAddress(profile.email);
}

export async function syncVerifiedContact(projectId: string, accountId: string, refreshToken: string) {
  try {
    const response = await descope({ projectId }).me(refreshToken);
    const email = response.ok && response.data ? verifiedContactEmail(accountId, response.data) : null;
    if (!email) return;

    const pathname = `${contactPrefix}${accountStorageKey(projectId, accountId)}.json`;
    const serialized = JSON.stringify({ email });
    const existing = await get(pathname, privateRead);
    if (existing?.statusCode === 200 && await new Response(existing.stream).text() === serialized) return;

    await put(pathname, serialized, {
      access: "private",
      contentType: "application/json",
      ...(existing?.statusCode === 200 ? { ifMatch: existing.blob.etag } : {}),
    });
  } catch {
    // Keep sign-in available and retry next time the account opens the chat.
    console.warn("CRM contact sync unavailable");
  }
}

export async function listVerifiedContacts() {
  if (!privateStorageConfigured()) return null;
  try {
    const { blobs, hasMore } = await list({ prefix: contactPrefix, limit: contactLimit });
    const contacts: { key: string; email: string }[] = [];

    for (let offset = 0; offset < blobs.length; offset += 10) {
      const batch = await Promise.all(blobs.slice(offset, offset + 10).map(async ({ pathname }) => {
        const key = pathname.slice(contactPrefix.length, -5);
        if (!/^[a-f0-9]{64}$/.test(key) || !pathname.endsWith(".json")) return null;
        const result = await get(pathname, privateRead);
        if (result?.statusCode !== 200) return null;
        const data = await new Response(result.stream).json();
        const email = emailAddress(data?.email);
        return email ? { key, email } : null;
      }));
      for (const contact of batch) if (contact) contacts.push(contact);
    }

    contacts.sort((first, second) => first.email.localeCompare(second.email));
    return { contacts, hasMore };
  } catch {
    return null;
  }
}
