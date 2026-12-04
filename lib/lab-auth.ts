import descope from "@descope/node-sdk";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

export function authProjectId() {
  return process.env.NEXT_PUBLIC_DESCOPE_PROJECT_ID?.trim() || "";
}

export async function currentLabUser() {
  return validateLabSession((await cookies()).get(descope.SessionTokenCookieName)?.value);
}

export async function validateLabSession(token: string | undefined) {
  const projectId = authProjectId();
  if (!projectId || !token || token.length > 4096) return null;

  try {
    const validated = await descope({ projectId }).validateSession(token, { audience: projectId });
    const id = validated.token.sub;
    if (typeof id !== "string" || !id) return null;
    return { id, owner: id === process.env.JGPT_FUN_OWNER_USER_ID };
  } catch {
    return null;
  }
}

export async function requireLabUser() {
  const user = await currentLabUser();
  if (!user) redirect("/auth");
  return user;
}

export async function requireLabOwner() {
  const user = await currentLabUser();
  if (!user?.owner) notFound();
  return user;
}
