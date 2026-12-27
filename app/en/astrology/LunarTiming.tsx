"use client";

import { DateTime } from "luxon";
import { useState } from "react";
import { NAKSHATRAS, SIGNS } from "../../../lib/astrology/contracts";
import {
  activeAt, eventInstants, LUNAR_METHODS, lunarOverlap, type LunarComparison, type LunarSegment,
} from "../../../lib/astrology/lunar-bala";
import type { TimingWindow } from "../../../lib/astrology/timing-comparison";
import { signPath } from "./SignDashaView";
import { astrologyName, type AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import css from "./timing.module.css";

const taraNames = {
  en: ["Janma", "Sampat", "Vipat", "Kshema", "Pratyak", "Sadhana", "Naidhana", "Mitra", "Parama Mitra"],
  ru: ["Джанма", "Сампат", "Випат", "Кшема", "Пратьяк", "Садхана", "Найдхана", "Митра", "Парама-митра"],
};
type Local = { locale: AstrologyLocale; zone: string };
type Props = Local & { rows: LunarSegment[]; w: TimingWindow };

function copy(locale: AstrologyLocale) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const name = (n: string) => astrologyName(n, locale);
  const tara = (n: number) => taraNames[locale][n - 1];
  const duration = (ms: number) => {
    const minutes = Math.round(ms / 60000);
    return Math.floor(minutes / 60) + t(" h ", " ч ") + minutes % 60 + t(" min", " мин");
  };
  return { t, name, tara, duration };
}

function stamp(utc: string, zone: string, locale: AstrologyLocale) {
  const date = DateTime.fromISO(utc, { zone }).setLocale(locale);
  const format = (locale === "ru" ? "dd.MM.yyyy" : "dd LLL yyyy") + (date.millisecond ? " HH:mm:ss.SSS ZZ" : " HH:mm:ss ZZ");
  return <time dateTime={utc} title={utc}>{date.toFormat(format)}</time>;
}

export function LunarKey({ lunar, locale }: { lunar: LunarComparison; locale: AstrologyLocale }) {
  const { t, name, tara } = copy(locale);
  return <div>
    <strong>{t("Natal Moon", "Натальная Луна")} · {name(SIGNS[lunar.natal.sign])} · {name(NAKSHATRAS[lunar.natal.nakshatra])}</strong>
    <details>
      <summary>{t("Nava Tara · all 27 stars and the rules", "Нава-тара · все 27 накшатр и правила")}</summary>
      <p>{t("Count the birth star as 1. Each row shows the same Tara in three cycles. Tara Bala uses rows 2, 4, 6, 8 and 9.",
        "Родная накшатра считается первой. В каждой строке одна тара в трёх кругах. Для Тара-балы берём строки 2, 4, 6, 8 и 9.")}</p>
      <ol className={css.list}>{lunar.table.map(r => <li key={r.number}>
        <strong className={r.supported ? css.link : undefined}>{r.number} · {tara(r.number)}</strong>
        <span>{r.stars.map(n => name(NAKSHATRAS[n])).join(" · ")}</span>
      </li>)}</ol>
      <p>{t("Chandra Bala counts signs from the natal Moon, starting at 1. The base rule uses 1, 3, 6, 7, 10 and 11. A separate variant adds 2, 5, 9 while waxing or 4, 8, 12 while waning.",
        "Чандра-бала считает знаки от натальной Луны, начиная с единицы. Основа — 1, 3, 6, 7, 10 и 11. В отдельном варианте на растущей Луне добавляются 2, 5, 9, на убывающей — 4, 8, 12.")}</p>
      <small>{[lunar.method, ...Object.values(LUNAR_METHODS)].join(" · ")}</small>
    </details>
    <p>{t("Overlap is time matching both base rules. Phase-only time is separate. These related lunar checks do not rank moves or replace a full election.",
      "Совпадение — время, когда выполняются оба базовых правила. Время только по поправке указано отдельно. Эти лунные признаки связаны. По ним одним нельзя выбрать срок переезда.")}</p>
  </div>;
}

export function LunarReading({ row, locale }: { row: LunarSegment; locale: AstrologyLocale }) {
  const { t, name, tara } = copy(locale);
  const a = row.tara, b = row.chandra;
  return <>
    <strong>{name(NAKSHATRAS[row.star])} · {name(SIGNS[row.sign])}</strong>
    <small>{t("Tara Bala", "Тара-бала")} · {tara(a.number)} ({a.number}) · {a.supported ? t("yes", "да") : t("no", "нет")}</small>
    <small>{t("Star", "Накшатра")} {a.count}/27 · {t("cycle", "круг")} {a.cycle}/3</small>
    <small>{t("Chandra Bala", "Чандра-бала")} · {b.house} · {b.base ? t("base", "основа") :
      b.phaseOnly ? t("phase variant only", "только с поправкой") : t("no", "нет")}</small>
    <small>{row.paksha === 0 ? t("Shukla · waxing", "Шукла · растущая") : t("Krishna · waning", "Кришна · убывающая")}</small>
  </>;
}

export function Periods({ w, utc, locale }: { w: TimingWindow; utc: string; locale: AstrologyLocale }) {
  const { t, name } = copy(locale);
  const signs = activeAt(w.chara ?? [],utc);
  const d9 = activeAt(w.navamsha ?? [],utc);
  return <>{w.periods.map(p => <small key={p.system}>
    {p.system === "ashtottari" ? t("Ashtottari","Аштоттари") :
      p.system === "vimshottari" ? t("Vimshottari", "Вимшоттари") : t("Yogini", "Йогини")} · {" "}
    {activeAt(p.segments ?? [], utc)?.path.map(b => name(b.lord)).join(" / ") ?? t("unavailable", "нет данных")}
  </small>)}
    <small>{t("Chara Dasha","Чара-даша")} · {signs ? signPath(signs.path,locale) : t("unavailable","нет данных")}</small>
    <small>{t("Navamsha Dasha","Навамша-даша")} · {d9 ? signPath(d9.path,locale) : t("unavailable","нет данных")}</small>
  </>;
}

export function LunarMoment({ w, rows, zone, locale }: Props) {
  const { t, duration } = copy(locale);
  const first = DateTime.fromISO(w.start, { zone }).toISODate()!;
  const last = DateTime.fromISO(w.end, { zone }).minus(1).toISODate()!;
  const [day, setDay] = useState(first), [time, setTime] = useState("12:00");
  const candidates = eventInstants(day, time, zone).filter(utc => utc >= w.start && utc < w.end);
  const { coreMs, additionalMs } = lunarOverlap(rows);
  return <div className={css.moment}>
    <small>{t("Base overlap for the entire window", "Совпадение по основе за весь интервал")}</small>
    <strong>{duration(coreMs)}</strong>
    <small>{t("Phase variant only", "Только с поправкой")} · {duration(additionalMs)}</small>
    <h5>{t("Check a local moment", "Проверить местный момент")}</h5>
    <div className={css.controls}>
      <label>{t("Event date", "Дата события")}<input type="date" min={first} max={last} value={day} onChange={e => setDay(e.target.value)}/></label>
      <label>{t("Local time", "Местное время")}<input type="time" step="1" value={time} onChange={e => setTime(e.target.value)}/></label>
    </div>
    <div aria-live="polite">
      {!candidates.length && <p>{t("Check the dates and time. This moment is outside the window or does not exist locally.",
        "Проверь дату и время. Момент вне интервала или пропущен при переводе часов.")}</p>}
      {candidates.length > 1 && <p>{t("Clocks moved back. Both occurrences are shown.", "Часы перевели назад. Показаны оба момента.")}</p>}
      {candidates.map(utc => {
        const row = activeAt(rows, utc)!;
        return <div key={utc} className={css.instant}>
          <small>{stamp(utc, zone, locale)} · {utc.slice(0, 19).replace("T", " ")} UTC</small>
          <LunarReading row={row} locale={locale} />
          <small>{t("Within this window until", "В этом интервале до")} {stamp(row.end, zone, locale)}</small>
          <Periods w={w} utc={utc} locale={locale} />
        </div>;
      })}
    </div>
  </div>;
}

export function LunarTimeline({ rows, w, zone, locale }: Props) {
  const { t } = copy(locale);
  const [open, setOpen] = useState(false);
  const [baseOnly, setBaseOnly] = useState(false);
  const visible = baseOnly ? rows.filter(r => r.tara.supported && r.chandra.base) : rows;
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{t("Lunar intervals", "Лунные интервалы")} · {rows.length}</summary>
    {open && <>
      <label className={css.filter}><input type="checkbox" checked={baseOnly} onChange={e => setBaseOnly(e.target.checked)} />
        {t("Both base rules only", "Только совпадения по основе")}</label>
      <p>{t("Each row ends at a change of star, sign, phase or the window boundary. Times at the end are excluded.",
        "Строка заканчивается при смене накшатры, знака, фазы или на границе интервала. Конец не включён.")}</p>
      <ol className={css.list}>{visible.map(row => <li key={row.start}>
        <div>{stamp(row.start, zone, locale)}<br/>{t("until", "до")} {stamp(row.end, zone, locale)}</div>
        <div><LunarReading row={row} locale={locale} />
          <details><summary>{t("Periods at the start · UTC", "Даши на начало · UTC")}</summary>
            <Periods w={w} utc={row.start} locale={locale}/>
            <small>{row.start} — {row.end}</small>
          </details>
        </div>
      </li>)}</ol>
    </>}
  </details>;
}
