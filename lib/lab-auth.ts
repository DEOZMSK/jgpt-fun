import descope from "@descope/node-sdk";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

export function authProjectId() {
  return process.env.NEXT_PUBLIC_DESCOPE_PROJECT_ID?.trim() || "";
}

export async function currentLabUser() {
  return validateLabSession((await cookies()).get(descope.SessionTokenCookieName)?.value);
}

type OwnerSurface = "page" | "places" | "calculation";

export async function validateLabSession(token: string | undefined, surface?: OwnerSurface) {
  // Only fixed categories reach server diagnostics. Never attach request data,
  // SDK exceptions, tokens, user IDs or paths (which can contain a turn ID).
  function denied(reason: "configuration" | "missing" | "invalid" | "unverified" | "role") {
    if (surface) console.warn("workshop_access_denied", { surface, reason });
    return null;
  }
  const projectId = authProjectId();
  if (!projectId) return denied("configuration");
  if (!token) return denied("missing");
  if (token.length > 4096) return denied("invalid");

  try {
    const validated = await descope({ projectId }).validateSession(token, { audience: projectId });
    const id = validated.token.sub;
    if (typeof id !== "string" || !id) return denied("invalid");
    const owner = id === process.env.JGPT_FUN_OWNER_USER_ID;
    if (surface && !owner) return denied(process.env.JGPT_FUN_OWNER_USER_ID ? "role" : "configuration");
    return { id, owner };
  } catch {
    return denied("unverified");
  }
}

export async function requireLabUser() {
  const user = await currentLabUser();
  if (!user) redirect("/auth");
  return user;
}

export async function requireLabOwner() {
  const user = await validateLabSession((await cookies()).get(descope.SessionTokenCookieName)?.value, "page");
  if (!user?.owner) notFound();
  return user;
}
