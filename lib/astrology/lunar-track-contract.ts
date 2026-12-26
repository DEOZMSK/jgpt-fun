import { AstrologyInputError } from "./contracts";

export const LUNAR_TRACK_METHOD = "lahiri-geocentric-lunar-track-v1";
export type LunarTrackInput = { start: string; end: string };
export type LunarStep = LunarTrackInput & { index: number };
export type LunarTrack = {
  method: typeof LUNAR_TRACK_METHOD;
  engineVersion: string;
  input: LunarTrackInput;
  nakshatra: LunarStep[]; // 0 = Ashwini
  paksha: LunarStep[]; // 0 = Shukla, 1 = Krishna
};

const DAY = 86_400_000;
function fields(raw: unknown, names: string[]): raw is Record<string, unknown> {
  return !!raw && typeof raw === "object" && !Array.isArray(raw) &&
    Object.keys(raw).length === names.length && names.every(name => Object.hasOwn(raw, name));
}
function utc(value: unknown): value is string {
  return typeof value === "string" && value.length === 24 && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
}

export function normalizeLunarTrackInput(raw: unknown): LunarTrackInput {
  if (!fields(raw, ["start", "end"]) || !utc(raw.start) || !utc(raw.end) ||
      raw.start < "1900-01-01T00:00:00.000Z" || raw.end > "2101-01-01T00:00:00.000Z" ||
      raw.start >= raw.end || Date.parse(raw.end) - Date.parse(raw.start) > 216 * DAY) {
    throw new AstrologyInputError("invalid_lunar_track", "Choose a valid UTC range of up to 216 days.");
  }
  return { start: raw.start, end: raw.end };
}

function validSteps(steps: unknown, input: LunarTrackInput, count: 27 | 2): boolean {
  // Very loose duration bounds. Only the first and last members may be clipped.
  const [min, max] = count === 27 ? [0.5, 2] : [10, 20];
  if (!Array.isArray(steps) || !steps.length || steps.length > 2 + Math.floor(216 / min)) return false;
  let cursor = input.start, expected: number | undefined;
  for (const step of steps) {
    if (!fields(step, ["start", "end", "index"]) || step.start !== cursor || !utc(step.end) ||
        step.end <= cursor || step.end > input.end || typeof step.index !== "number" ||
        !Number.isInteger(step.index) || step.index < 0 || step.index >= count ||
        (expected !== undefined && step.index !== expected)) return false;
    const duration = Date.parse(step.end) - Date.parse(cursor);
    if (duration > max * DAY || (cursor !== input.start && step.end !== input.end && duration < min * DAY)) return false;
    cursor = step.end;
    expected = (step.index + 1) % count;
  }
  return cursor === input.end;
}

/** Validate the wire shape and continuity without loading the Swiss runtime in the browser. */
export function validLunarTrack(raw: unknown): raw is LunarTrack {
  if (!fields(raw, ["method", "engineVersion", "input", "nakshatra", "paksha"]) ||
      raw.method !== LUNAR_TRACK_METHOD || typeof raw.engineVersion !== "string" ||
      !raw.engineVersion || raw.engineVersion.length > 80 || /[\u0000-\u001f\u007f]/.test(raw.engineVersion)) return false;
  let input;
  try { input = normalizeLunarTrackInput(raw.input); } catch { return false; }
  return validSteps(raw.nakshatra, input, 27) && validSteps(raw.paksha, input, 2);
}
