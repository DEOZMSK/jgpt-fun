"use client";

import { useMemo, useState } from "react";
import { SIGNS, type AstrologyCalculation } from "../../../lib/astrology/contracts";
import { CHARA_YEAR_DAYS, charaChildren, charaDasha, type CharaDasha, type CharaPeriod } from "../../../lib/astrology/chara-dasha";
import { dashaOffsetLabel, formatDashaInstant } from "../../../lib/astrology/dasha-display";
import { charaLinks, type TimingQuestion } from "../../../lib/astrology/timing-comparison";
import { astrologyName, type AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import styles from "./workspace.module.css";
import css from "./timing.module.css";

type Local = { locale: AstrologyLocale };

function labels(locale: AstrologyLocale) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const name = (s: string) => astrologyName(s, locale);
  const sign = (n: number) => name(SIGNS[n]);
  const order = (n: number) => n === 1 ? t("forward", "вперёд") : t("backward", "назад");
  return { t, name, sign, order };
}

export function charaPath(path: CharaPeriod[], locale: AstrologyLocale) {
  const { sign } = labels(locale);
  return path.map(p => sign(p.sign)).join(" / ");
}

export function CharaSummary({ analysis: a, locale }: Local & { analysis: CharaDasha }) {
  const { t, name, sign, order } = labels(locale);
  const title = t("Chara Dasha", "Чара-даша");
  if (a.status === "invalid" || a.status === "requires-v6") return <p role="status">{title} · {a.status === "invalid"
    ? t("Inconsistent chart. Recalculate before comparing.", "Данные расходятся. Пересчитай карту перед сравнением.")
    : t("Recalculate with v6.", "Пересчитай карту с профилем v6.")}</p>;
  const reasons = {
    single: t("Single ruler", "Один управитель"),
    together: t("Both in the same sign", "Оба в одном знаке"),
    away: t("Use the ruler outside the sign", "Берём управителя вне своего знака"),
    companions: t("More companions", "Больше планет в том же знаке"),
    degrees: t("Higher degree within the sign", "Больше градусов внутри знака"),
    tie: t("Unresolved tie", "Равенство без разрешения"),
  };
  return <section className={css.card} data-method={a.method}>
    <strong>{title} · {sign(a.rising)} · {order(a.direction)}</strong>
    {a.status === "tie" ? <p role="status">{t("Co-lords tied in different signs. Timeline unavailable.",
      "Соправители в разных знаках равны по силе. Шкала недоступна.")}</p> :
      <small>{t("Years per cycle", "Лет в цикле")} · {a.cycleYears} · {t("Major and subperiod signs", "Знаки махадаши и антардаши")}</small>}
    <details>
      <summary>{t("How signs and years were chosen", "Как выбраны знаки и годы")}</summary>
      <p>{t("K. N. Rao research profile. Start from the rising sign. The ninth sign sets the order. Each sign counts years to its own ruler. The first subperiod is the adjacent sign in the new order.",
        "Исследовательский профиль К. Н. Рао. Начинаем с лагны. Порядок задаёт девятый знак от неё. Для длительности считаем от каждого знака до его управителя. Первый подпериод начинает соседний знак по направлению махадаши.")}</p>
      <small>D1 · Lahiri · {a.nodes === "mean" ? t("mean node","средний узел") : t("true node","истинный узел")}
        {" · "}{CHARA_YEAR_DAYS} {t("days per year", "суток в году")}</small>
      <ol className={css.list}>{a.rows.map(r => <li key={r.sign}>
        <div><b>{sign(r.sign)} · {r.years ?? "—"} {t("y", "г.")}</b>
          <small>{t("Counting", "Счёт")} · {order(r.count)}{r.target !== null && " → " + sign(r.target)}</small>
        </div>
        <div>{r.candidates.map(p => <div key={p.name}>
          <span className={r.target === p.sign ? css.link : undefined}>{name(p.name)} · {sign(p.sign)}</span>
          {r.candidates.length > 1 && <small>{p.degree.toFixed(8)}° · {t("With", "Рядом")} · {p.companions.map(name).join(", ") || "—"}</small>}
        </div>)}
          {r.candidates.length > 1 && <small>{reasons[r.rule]}{r.target !== null &&
            " → " + r.candidates.filter(p => p.sign === r.target).map(p => name(p.name)).join(" / ")}</small>}
        </div>
      </li>)}</ol>
      <small>{a.method}</small>
    </details>
  </section>;
}

export function CharaContacts({ path, question, locale }: Local & { path: CharaPeriod[]; question: TimingQuestion }) {
  const { t, sign, name } = labels(locale);
  const ambiguous = question.arudhas.some(a => a.sign === null) || question.karakas.some(k => k.status !== "assigned");
  return <details>
    <summary>{t("Signs and links to the question", "Знаки и связи с вопросом")}</summary>
    {charaLinks(path,question).map(p => <div key={p.sign}>
      <b>{sign(p.sign)} · {t("house", "дом")} {p.house} · {p.levels.map(i => i === 1 ? t("major","махадаша") : t("sub","антардаша")).join(" / ")}</b>
      {p.contacts.map(c => <small key={c.target}>
        {c.target === p.sign ? t("In this sign", "В знаке") : t("Rashi drishti", "Раши-дришти") + " → " + sign(c.target)}
        {" · "}{[c.house && t("house ", "дом ") + c.house, ...c.arudhas,
          ...c.karakas.map(k => k.role + " (" + name(k.name) + ")")].filter(Boolean).join(", ") || "—"}
      </small>)}
    </div>)}
    <small>{t("Only selected D1 factors. Repeated links carry no extra weight.",
      "Показаны выбранные по вопросу факторы D1. Повторы не усиливают вывод.")}</small>
    {ambiguous && <small>{t("Unresolved arudhas or karakas omitted.", "Неоднозначные арудхи или караки пропущены.")}</small>}
  </details>;
}

export function CharaDashaView({ result, locale }: Local & { result: AstrologyCalculation }) {
  const a = useMemo(() => charaDasha(result), [result]);
  const [utc, setUtc] = useState(false);
  const { t, sign } = labels(locale);
  const stamp = (s: string) => <time dateTime={s} title={s}>{formatDashaInstant(s, utc ? 0 : result.birth.utcOffsetMinutes)}</time>;
  return <section className={css.results}>
    <h2>{t("Sign periods", "Периоды знаков")}</h2>
    <CharaSummary analysis={a} locale={locale} />
    {a.status === "available" && <>
      <div className={styles.referenceTools}>
        <button type="button" aria-pressed={!utc} onClick={() => setUtc(false)}>
          {t("Fixed birth offset", "Смещение при рождении")} · {dashaOffsetLabel(result.birth.utcOffsetMinutes)}
        </button>
        <button type="button" aria-pressed={utc} onClick={() => setUtc(true)}>UTC</button>
      </div>
      <p>{t("Two cycles from birth. Open a major period to see its twelve subperiods. End instants are excluded.",
        "Два цикла от момента рождения. Раскрой махадашу, чтобы увидеть 12 антардаш. Конец периода не включён.")}</p>
      {[0,1].map(i => <section key={i}>
        <h3>{t("Cycle", "Цикл")} {i+1}</h3>
        {a.periods.slice(12*i,12*(i+1)).map(p => <details className={css.section} key={p.ref}>
          <summary>{sign(p.sign)} · {stamp(p.start)} — {stamp(p.end)}</summary>
          <ol className={css.list}>{charaChildren(p).map(child => <li key={child.ref}>
            <b>{sign(child.sign)}</b><div>{stamp(child.start)} — {stamp(child.end)}</div>
          </li>)}</ol>
        </details>)}
      </section>)}
    </>}
  </section>;
}
