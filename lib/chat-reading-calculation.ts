import { DateTime } from "luxon";
import { calculateResolvedAstrology } from "./astrology/engine-core";
import type { ChatBirth } from "./chat-birth";

export function calculateChatReadingFacts(birth: ChatBirth) {
  const instant = DateTime.fromISO(birth.utc, { zone: "UTC" });
  if (!instant.isValid) throw new Error("The stored birth instant is invalid");

  // A manually verified offset can differ from IANA. Use the saved instant in
  // that case and project only facts independent of the local civil calendar.
  const input = birth.offsetSource === "manual" ? {
    ...birth, date: instant.toISODate()!, time: instant.toFormat("HH:mm:ss"), timezone: "Etc/UTC", utcOffsetMinutes: 0,
  } : birth;
  const result = calculateResolvedAstrology(input, true);
  return {
    version: result.version,
    engineVersion: result.engineVersion,
    methods: result.profile.methods,
    natal: result.facts.natal,
    navamsha: result.facts.vargas.D9,
    vimshottari: result.dashas.vimshottari,
  };
}
