export type ReadingAccess = Readonly<
  | { kind: "pilot"; firstSlot: 1 | 7; lastSlot: 6 | 8 }
  | { kind: "owner-monthly" | "invited-monthly"; firstSlot: 1; lastSlot: number; accountKey: string; month: string; renewsOn: string }
>;
type DeploymentEnvironment = Readonly<Record<string, string | undefined>>;
const storageKey = /^[a-f0-9]{64}$/;

export function readingDeploymentAllowed(env: DeploymentEnvironment = process.env) {
  return env.VERCEL !== "1" || env.VERCEL_ENV === "preview" ||
    (env.VERCEL_ENV === "production" && env.JGPT_FUN_ENABLE_PRODUCTION_READINGS === "true");
}

export function readingAccessForAccount(
  owner: boolean,
  accountKey: string,
  env: DeploymentEnvironment = process.env,
  now = new Date(),
): ReadingAccess | null {
  if (!readingDeploymentAllowed(env) || !storageKey.test(accountKey)) return null;
  const monthlyLimit = env.JGPT_FUN_OWNER_MONTHLY_READING_LIMIT?.trim() ?? "";
  const production = env.VERCEL === "1" && env.VERCEL_ENV === "production";
  const ownerMonthly = owner && /^(?:[1-9]|[1-5]\d|60)$/.test(monthlyLimit);
  const invitedMonthly = !owner && accountKey === env.JGPT_FUN_MONTHLY_INVITEE_KEY?.trim();
  if (production && (ownerMonthly || invitedMonthly)) {
    const month = now.toISOString().slice(0, 7);
    const renewsOn = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
    return {
      kind: owner ? "owner-monthly" : "invited-monthly",
      firstSlot: 1, lastSlot: owner ? Number(monthlyLimit) : 5, accountKey, month, renewsOn,
    };
  }
  const configured = env.JGPT_FUN_PILOT_ACCOUNT_KEY?.trim() || "";
  const pilot = storageKey.test(configured) ? configured : null;

  // Keep the same eight private markers and reserve the last two for the
  // single invited account. Old deployments share these markers.
  if (owner) return { kind: "pilot", firstSlot: 1, lastSlot: pilot ? 6 : 8 };
  return pilot && accountKey === pilot ? { kind: "pilot", firstSlot: 7, lastSlot: 8 } : null;
}
