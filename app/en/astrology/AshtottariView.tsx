"use client";

import { useMemo, useState } from "react";
import { SIGNS, type AstrologyCalculation } from "../../../lib/astrology/contracts";
import { ASHTOTTARI_YEAR_DAYS, ashtottari, ashtottariChildren, type Ashtottari, type AshtottariPeriod } from "../../../lib/astrology/ashtottari";
import { DASHA_LEVELS } from "../../../lib/astrology/dasha";
import { dashaOffsetLabel, formatDashaInstant } from "../../../lib/astrology/dasha-display";
import { astrologyName, type AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import styles from "./workspace.module.css";
import css from "./timing.module.css";

type Local = { locale: AstrologyLocale };

export function AshtottariSummary({ analysis, locale }: Local & { analysis: Ashtottari }) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const name = (s: string) => astrologyName(s, locale);
  const sign = (n: number) => name(SIGNS[n]);
  const title = t("Ashtottari", "Аштоттари");
  if (analysis.status === "invalid" || analysis.status === "requires-v6") {
    return <p role="status">{title} · {analysis.status === "requires-v6"
      ? t("Requires the v6 Moon. Recalculate this chart.", "Нужна Луна профиля v6. Пересчитай карту.")
      : t("Inconsistent chart data. Recalculate before using this method.", "Данные карты не согласуются. Пересчитай карту перед проверкой.")}</p>;
  }
  const { gate, light } = analysis;
  const reason = gate.reason === "in-lagna" ? t("Excluded · Rahu in Lagna", "Исключена · Раху в лагне")
    : gate.reason === "outside" ? t("Excluded · outside the allowed signs", "Исключена · вне допустимых позиций")
    : t("Applicable by the Rahu rule", "Применима по правилу Раху");
  return <section className={css.card} data-method={analysis.method}>
    <strong>{title} · {reason}</strong>
    <p>{t("Lagna", "Лагна")} · {sign(gate.rising)}. {t("Lord", "Управитель")} · {name(gate.lord)} ({sign(gate.lordSign)}).
      {" "}{name("Rahu")} · {sign(gate.rahu)} ({gate.nodes === "true" ? t("true node", "истинный узел") : t("mean node", "средний узел")}).</p>
    <div>{t("Rahu from Lagna", "Раху от лагны")} · {gate.fromLagna} / {t("From its lord", "От управителя лагны")} · {gate.fromLord}</div>
    <small>{t("Use positions 1, 4, 5, 7, 9 or 10 from the lord. Exclude Rahu in the rising sign.",
      "Берём 1, 4, 5, 7, 9 или 10 от управителя лагны. Раху в самой лагне исключает систему.")}</small>
    {analysis.status === "applicable" && <>
      <div>{t("Balance at birth", "Остаток при рождении")} · {name(analysis.seed.lord)} · {analysis.seed.remainingYears.toFixed(6)} {t("years", "лет")}</div>
      <small>{t("Levels 3 and 4 are experimental. The next lord opens each subdivision.",
        "Уровни 3 и 4 исследовательские. Деление каждого периода начинаем со следующего управителя.")}</small>
    </>}
    <details>
      <summary>{t("Method and alternative condition", "Метод и другое условие применимости")}</summary>
      <p>{t("D1 Lahiri, classical sign rulers. Rao, table 39. The eight lords span 108 years. The alternative below does not change the selected timeline.",
        "D1 Лахири, классические управители знаков. Рао, таблица 39. Цикл восьми управителей — 108 лет. Другой вариант ниже не меняет выбранную шкалу.")}</p>
      {analysis.status === "applicable" && <p>
        {t("Geometric Moon", "Геометрическая Луна")} · Swiss True Pushya · {analysis.basis.longitude.toFixed(8)}° · {name(analysis.basis.nakshatra)}.
        {" "}{t("Arc", "Дуга")} · {analysis.seed.startDegree.toFixed(6)}° → {analysis.seed.endDegree.toFixed(6)}°.
        {" "}{ASHTOTTARI_YEAR_DAYS} {t("days per year", "суток в году")}.
      </p>}
      <p>{t("Another school uses daytime birth with a waning Moon or night birth with a waxing Moon.",
        "Другой вариант допускает дневное рождение при убывающей Луне или ночное при растущей.")}</p>
      <p>{light ? [light.day ? t("Day","День") : t("Night","Ночь"), light.waxing ? t("waxing","растущая Луна") : t("waning","убывающая Луна"),
        light.matches ? t("passes this alternative","в этом варианте применима") : t("fails this alternative","в этом варианте исключена")].join(" · ")
        : t("Insufficient sunrise or sunset data.", "Недостаточно данных о восходе или закате.")}</p>
      <small>{analysis.method}</small>
    </details>
  </section>;
}

function Branch({ period, locale, offset }: Local & { period: AshtottariPeriod; offset: number }) {
  const [open, setOpen] = useState(false);
  const label = astrologyName(DASHA_LEVELS[period.level], locale) + " · " + astrologyName(period.lord, locale);
  const dates = <span className={styles.periodDates}>
    <time dateTime={period.start}>{formatDashaInstant(period.start, offset)}</time><br/>
    — <time dateTime={period.end}>{formatDashaInstant(period.end, offset)}</time>
  </span>;
  return <li className={styles.period}>
    {period.level === 3 ? <div className={styles.periodLeaf}><span>{label}</span>{dates}</div> :
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{open ? "▾ " : "▸ "}{label}</span>{dates}
      </button>}
    {open && <ul>{ashtottariChildren(period).map(p => <Branch key={p.ref} period={p} locale={locale} offset={offset} />)}</ul>}
  </li>;
}

export function AshtottariView({ result, locale }: Local & { result: AstrologyCalculation }) {
  const analysis = useMemo(() => ashtottari(result), [result]);
  const [utc, setUtc] = useState(false);
  const offset = utc ? 0 : result.birth.utcOffsetMinutes;
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  return <section className={css.results}>
    <h2>{t("Ashtottari Dasha", "Аштоттари-даша")}</h2>
    <AshtottariSummary analysis={analysis} locale={locale} />
    {analysis.status === "applicable" && <>
      <div className={styles.referenceTools}>
        <button type="button" aria-pressed={!utc} onClick={() => setUtc(false)}>
          {t("Fixed birth offset", "Смещение при рождении")} · {dashaOffsetLabel(result.birth.utcOffsetMinutes)}
        </button>
        <button type="button" aria-pressed={utc} onClick={() => setUtc(true)}>UTC</button>
      </div>
      <p>{t("Full first period including time before birth. End dates are exclusive. For local event times, open Compare dates under Position readings.",
        "Первый период показан целиком, включая время до рождения. Конец периода не включён. Для местного времени события открой «Сравнить сроки» в прочтении положений.")}</p>
      <ul className={styles.periods}>{analysis.periods.map(p => <Branch key={p.ref} period={p} locale={locale} offset={offset} />)}</ul>
    </>}
  </section>;
}
