export type ReadingPreviewAccess = Readonly<{ firstSlot: 1 | 7; lastSlot: 6 | 8 }>;
type DeploymentEnvironment = Readonly<Record<string, string | undefined>>;

export function readingDeploymentAllowed(env: DeploymentEnvironment = process.env) {
  return env.VERCEL !== "1" || env.VERCEL_ENV === "preview" ||
    (env.VERCEL_ENV === "production" && env.JGPT_FUN_ENABLE_PRODUCTION_READINGS === "true");
}

export function readingPreviewAccess(
  owner: boolean,
  accountKey: string,
  env: DeploymentEnvironment = process.env,
): ReadingPreviewAccess | null {
  if (!readingDeploymentAllowed(env)) return null;
  const configured = env.JGPT_FUN_PILOT_ACCOUNT_KEY?.trim() || "";
  const pilot = /^[a-f0-9]{64}$/.test(configured) ? configured : null;

  // Keep the same eight private markers and reserve the last two for the
  // single invited account. Old deployments share these markers.
  if (owner) return { firstSlot: 1, lastSlot: pilot ? 6 : 8 };
  return pilot && accountKey === pilot ? { firstSlot: 7, lastSlot: 8 } : null;
}
