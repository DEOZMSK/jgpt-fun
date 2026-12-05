import { createHash } from "node:crypto";

export function accountStorageKey(projectId: string, accountId: string) {
  return createHash("sha256").update(`${projectId}:${accountId}`).digest("hex");
}

export function privateStorageConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

export const privateRead = { access: "private", useCache: false } as const;
