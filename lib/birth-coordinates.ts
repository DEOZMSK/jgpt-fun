export type BirthCoordinates = { latitude: number; longitude: number };

const decimalPair = /^([+-]?\d+(?:\.\d+)?)\s*(?:,|;|\s)\s*([+-]?\d+(?:\.\d+)?)$/;
const dmsPair = /^(\d{1,2})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]\s*([NS])\s*,?\s*(\d{1,3})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*["″]\s*([EW])$/i;

function validPoint(latitude: number, longitude: number): BirthCoordinates | null {
  return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 89 && Math.abs(longitude) <= 180
    ? { latitude, longitude } : null;
}

function parsePair(text: string): BirthCoordinates | null {
  const decimal = decimalPair.exec(text);
  if (decimal) return validPoint(Number(decimal[1]), Number(decimal[2]));
  const dms = dmsPair.exec(text);
  if (!dms || [dms[2], dms[3], dms[6], dms[7]].some((piece) => Number(piece) >= 60)) return null;
  const latitude = Number(dms[1]) + Number(dms[2]) / 60 + Number(dms[3]) / 3600;
  const longitude = Number(dms[5]) + Number(dms[6]) / 60 + Number(dms[7]) / 3600;
  return validPoint(dms[4].toUpperCase() === "S" ? -latitude : latitude, dms[8].toUpperCase() === "W" ? -longitude : longitude);
}

export function parseBirthCoordinates(value: unknown): BirthCoordinates | null {
  if (typeof value !== "string" || value.length > 160) return null;
  const text = value.trim().replaceAll("−", "-");
  const combined = /^([^()]+)\(([^()]+)\)$/.exec(text);
  if (!combined) return parsePair(text);
  const first = parsePair(combined[1].trim());
  const second = parsePair(combined[2].trim());
  if (!first || !second || Math.abs(first.latitude - second.latitude) > 0.0002 || Math.abs(first.longitude - second.longitude) > 0.0002) return null;
  return first;
}

export function parseHistoricalOffset(value: string): number | null {
  const match = /^(?:UTC\s*)?([+-])(0\d|1[0-4]):([0-5]\d)(?::([0-5]\d))?$/i.exec(value.trim().replaceAll("−", "-"));
  if (!match) return null;
  const seconds = Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4] ?? 0);
  return seconds <= 50_400 ? (match[1] === "-" ? -seconds : seconds) / 60 : null;
}

export function formatHistoricalOffset(minutes: number): string {
  const seconds = Math.round(Math.abs(minutes) * 60);
  const hour = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const minute = String(Math.floor(seconds / 60) % 60).padStart(2, "0");
  const second = seconds % 60;
  return `UTC${minutes < 0 ? "-" : "+"}${hour}:${minute}${second ? `:${String(second).padStart(2, "0")}` : ""}`;
}
