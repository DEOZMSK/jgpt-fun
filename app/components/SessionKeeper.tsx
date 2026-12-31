"use client";

import { useSession } from "@descope/nextjs-sdk/client";

// A full navigation after login creates a fresh SDK instance. Start its renewal
// cycle again. Only the server may decide who can open a page or run a calculation.
export function SessionKeeper() {
  useSession();
  return null;
}
