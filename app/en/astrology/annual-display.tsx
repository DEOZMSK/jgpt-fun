import { DateTime } from "luxon";
import type { AnnualPart } from "../../../lib/astrology/annual-dasha";
import { SIGNS } from "../../../lib/astrology/contracts";
import { eventInstants } from "../../../lib/astrology/lunar-bala";
import { astrologyName, type AstrologyLocale } from "../../../lib/astrology/workspace-copy";

export function localNoon(start: string, zone: string) {
  const date = DateTime.fromISO(start,{zone}).toISODate();
  const times = date ? eventInstants(date,"12:00",zone) : [];
  return times.length===1 ? times[0] : null;
}

export function labels(locale: AstrologyLocale) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const name = (n: string) => n === "Lagna" ? t("Lagna","Лагна") : astrologyName(n,locale);
  const pair = (p: AnnualPart) => name(p.major)+" / "+name(p.sub);
  const sign = (s: number) => name(SIGNS[s]);
  const stamp = (utc: string, zone: string) => <time dateTime={utc} title={utc}>
    {DateTime.fromISO(utc,{zone}).toFormat(t("yyyy-MM-dd HH:mm:ss.SSS ZZ","dd.MM.yyyy HH:mm:ss.SSS ZZ"))}
  </time>;
  const windows = [t("First 30 days","Первые 30 дней"), t("Between windows","Между интервалами"), t("Six months later","Через полгода")];
  return { t, name, pair, sign, stamp, windows };
}
