"use client";

import { DateTime } from "luxon";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SIGNS, type AstrologyCalculation, type DashaSystem } from "../../../lib/astrology/contracts";
import { DASHA_LEVELS } from "../../../lib/astrology/dasha";
import { changeCounts, eventLinks, loadTiming, TimingError, type TimingComparison, type TimingQuestion, type TimingWindow } from "../../../lib/astrology/timing-comparison";
import { astrologyName, type AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import { localYearTransitTransport } from "../../../lib/local-workspace/controller";
import css from "./timing.module.css";

type Props = { locale: AstrologyLocale; question: TimingQuestion };
type View = Props & { report: TimingComparison };
const unavailable = { ashtottari: ["Ashtottari", "Аштоттари"], chara: ["Chara", "Чара"], navamsha: ["Navamsha", "Навамша"] };

function labels(locale: AstrologyLocale, zone: string) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const name = (n: string) => astrologyName(n, locale);
  const system = (s: DashaSystem) => s === "vimshottari" ? t("Vimshottari", "Вимшоттари") : t("Yogini", "Йогини");
  const local = (utc: string) => DateTime.fromISO(utc, { zone });
  const stamp = (utc: string) => <time dateTime={utc} title={utc}>{local(utc).toFormat(t("dd LLL yyyy HH:mm:ss ZZ", "dd.MM.yyyy HH:mm:ss ZZ"))}</time>;
  const range = (w: TimingWindow) => [local(w.start), local(w.end).minus({ days: 1 })]
    .map(d => d.toFormat(t("dd LLL yyyy", "dd.MM.yyyy"))).join(" – ");
  const path = (lords: readonly { lord: string }[]) => lords.map(p => name(p.lord)).join(" / ");
  return { t, name, system, stamp, range, path };
}

function WindowSummary({ w, title, locale, zone }: { w: TimingWindow; title: string; locale: AstrologyLocale; zone: string }) {
  const { t, system, range, path } = labels(locale, zone);
  const stations = w.transits.filter(e => e.kind === "station").length;
  return <section className={css.card}>
    <h4>{title}</h4>
    <strong>{range(w)}</strong>
    {w.periods.map(({ system: key, segments }) => <div key={key}>
      <small>{system(key)}</small>
      {segments ? <>
        <b>{path(segments[0].path.slice(0, 2))}</b>
        <span>{t("Changes", "Смены")} · {changeCounts(segments).join(" / ")}</span>
      </> : <span>{t("Incomplete timeline", "Шкала не покрывает период")}</span>}
    </div>)}
    <div><small>{t("Ingresses / stations", "Смены знака / развороты")}</small>
      <b>{w.transits.length - stations} / {stations}</b>
    </div>
  </section>;
}

function WindowDetails({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details className={css.section} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{title}</summary>
    {open && children}
  </details>;
}

export function TimingBreakdown({ w, locale, zone, question }: Props & { w: TimingWindow; zone: string }) {
  const { t, system, path, name, stamp } = labels(locale, zone);
  const dir = (d: string) => d === "direct" ? t("direct", "прямое") : t("retrograde", "ретроградное");
  const sign = (n: number) => name(SIGNS[n]);
  const rows = w.transits.map(event => ({ event, links: eventLinks(event, question) }));
  const linked = rows.filter(({ links }) => links.relevant).length;
  const [onlyLinked, setOnlyLinked] = useState(false);
  return <>
    <details>
      <summary>{t("At the start · houses from Lagna / Moon", "На начало · дома от лагны / Луны")}</summary>
      <ul className={css.opening}>{w.opening.map(p => <li key={p.planet}>
        <strong>{name(p.planet)}</strong> · {sign(p.sign)} · {p.fromLagna} / {p.fromMoon} · {dir(p.direction)}
      </li>)}</ul>
    </details>
    {w.periods.map(({ system: key, segments, method }) => <details key={key}>
      <summary>{system(key)} · {segments ? changeCounts(segments).join(" / ") : "—"}</summary>
      {segments ? <>
        <small>{method}</small>
        <ol className={css.list}>{segments.map(s => <li key={s.start}>
          <div>{stamp(s.start)}<br/>{t("until", "до")} {stamp(s.end)}</div>
          <div><strong>{path(s.path)}</strong>
            <small>{s.changed.length ? s.changed.map(i => name(DASHA_LEVELS[i])).join(" · ") : t("Opening period", "На начало интервала")}</small>
            <details><summary>{t("Original periods", "Исходные периоды")}</summary>
              {s.path.map(p => <p key={p.ref}><b>{name(p.lord)}</b> · {stamp(p.start)} – {stamp(p.end)}<small>{p.ref}</small></p>)}
            </details>
          </div>
        </li>)}</ol>
      </> : <p>{t("Missing or inconsistent periods. Check the saved chart and dates.", "Данных на весь срок нет. Проверь даты и сохранённую карту.")}</p>}
    </details>)}
    <details>
      <summary>{t("Transit events", "Транзитные события")} · {rows.length}</summary>
      <p>{t("A link marks a selected house, its ruler, a named planet or an assigned karaka. One event can have several links.",
        "Отмечены выбранные дома, их управители, указанные планеты и назначенные караки. У одного события может быть несколько связей.")}</p>
      {linked > 0 && <label className={css.filter}><input type="checkbox" checked={onlyLinked} onChange={e => setOnlyLinked(e.target.checked)} />
        {t("Only links to the question", "Только связи с вопросом")} ({linked})</label>}
      <ol className={css.list}>{rows.filter(r => !linked || !onlyLinked || r.links.relevant).map(({ event: e, links }) =>
        <li key={e.ref}>
          <div>{stamp(e.at.utc)}<small>{name(e.planet)} · {dir(e.direction)}</small></div>
          <div><strong>{e.kind === "station" ? t("Station", "Разворот") : sign(e.fromSign) + " →"} {sign(e.toSign)}</strong>
            <div>{t("From Lagna", "От лагны")} {e.kind === "ingress" && e.previousHouse + " → "}{e.fromLagna} · {t("from Moon", "от Луны")} {e.fromMoon}</div>
            {links.relevant && <span className={css.link}>{[
              links.touched.length ? t("Houses ", "Дома ") + links.touched.join(", ") : "",
              links.rules.length ? t("Rules ", "Управляет ") + links.rules.join(", ") : "",
              ...links.roles, links.named ? t("Named planet", "Указана в вопросе") : "",
            ].filter(Boolean).join(" · ")}</span>}
            <details><summary>{t("Periods at this instant", "Даши в этот момент")}</summary>
              {w.periods.map(p => <p key={p.system}>{system(p.system)} · {path(p.segments?.find(s =>
                s.start <= e.at.utc && e.at.utc < s.end)?.path ?? []) || "—"}</p>)}
              <small>{e.at.utc} · {e.ref}</small>
            </details>
          </div>
        </li>)}</ol>
    </details>
  </>;
}

export function TimingResults({ report, locale, question }: View) {
  const { t, name, range } = labels(locale, report.zone);
  const titles = [t("First 30 days", "Первые 30 дней"), t("Between the two windows", "Между интервалами"), t("Six months later", "Через полгода")];
  return <div className={css.results} data-method={report.method}>
    <p>{report.zone} · {t("Start dates included. Each range ends after the last date shown.", "Указаны местные даты включительно.")}
      {" "}{t("Opening major / subperiod. Changes by level", "В начале указаны махадаша и антардаша. Смены по уровням")} · {DASHA_LEVELS.map(name).join(" / ")}.</p>
    <div className={css.cards}>{[0,2].map(i => <WindowSummary key={i} title={titles[i]} w={report.windows[i]} locale={locale} zone={report.zone} />)}</div>
    <p>{t("A simultaneous change is one boundary. The counts do not measure how favorable a date is.",
      "Одновременные смены образуют одну границу. Количество смен не оценивает благоприятность даты.")}</p>
    {report.windows.map((w,i) => <WindowDetails key={w.start} title={titles[i] + " · " + range(w)}>
      <TimingBreakdown w={w} locale={locale} zone={report.zone} question={question} />
    </WindowDetails>)}
    <small>{t("Nodes", "Узлы")} · {report.nodes === "true" ? t("true", "истинные") : t("mean", "средние")} · {report.version} · {report.engine} · {report.transitMethod}</small>
  </div>;
}

export function TimingPanel({ result, locale, question }: Props & { result: AstrologyCalculation }) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0,10));
  const [zone, setZone] = useState("Etc/UTC");
  const [report, setReport] = useState<TimingComparison | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const { t } = labels(locale, zone);
  const messages = {
    zone: t("Enter an IANA time zone for the event.", "Укажи часовой пояс события в формате IANA."),
    date: t("Choose a valid start date.", "Выбери корректную дату начала."),
    boundary: t("A local midnight is missing or ambiguous. Check the date and time zone.",
      "Местная полночь пропущена или встречается дважды. Проверь дату и часовой пояс."),
    years: t("Both windows must fit within 1900–2100 UTC.", "Оба интервала должны быть в пределах 1900–2100 годов UTC."),
    chart: t("Check the natal data.", "Проверь данные карты рождения."),
    coverage: t("Incomplete transit timeline. Retry the calculation.", "Шкала транзитов неполная. Повтори расчёт."),
  };
  function clear() {
    pending.current?.abort();
    setReport(null); setError(""); setBusy(false);
  }
  async function run() {
    clear();
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    try {
      const data = await loadTiming(result, date, zone.trim(), localYearTransitTransport, request.signal);
      if (!request.signal.aborted) setReport(data);
    } catch (e) {
      if (!request.signal.aborted) setError(e instanceof TimingError ? messages[e.code] :
        t("Could not load transit years. Check your owner session and retry.", "Не удалось загрузить транзиты. Проверь вход владельца и повтори."));
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }
  return <section className={css.panel}>
    {question.pending.length > 0 && <p role="status">{question.pending.map(s => unavailable[s][locale === "ru" ? 1 : 0]).join(", ")}
      {" · "}{t("Planned. No periods have been calculated for these methods.", "В плане. Периоды этих систем пока не рассчитываются.")}</p>}
    <details>
      <summary>{t("Compare dates · now and six months later", "Сравнить сроки · сейчас и через полгода")}</summary>
      <p>{t("Vimshottari and Yogini, four levels each. Geocentric sign changes and stations for nine bodies. UTC is a reference. For local dates, use the time zone of the event. This does not elect an exact day.",
        "Вимшоттари и Йогини по четырём уровням. Геоцентрические смены знаков и развороты девяти объектов. Для местных дат укажи часовой пояс события. UTC служит ориентиром. Точный день здесь не подбирается.")}</p>
      <div className={css.controls}>
        <label>{t("First date", "Первая дата")}<input type="date" value={date} onChange={e => {clear(); setDate(e.target.value);}} /></label>
        <label>{t("Event time zone", "Часовой пояс события")}<input type="text" maxLength={80} value={zone} placeholder="Asia/Bishkek" onChange={e => {clear(); setZone(e.target.value);}} /></label>
        <button type="button" disabled={busy} onClick={run}>{busy ? t("Calculating…","Считаю…") : t("Compare", "Сравнить")}</button>
        {busy && <button type="button" onClick={clear}>{t("Cancel","Отмена")}</button>}
      </div>
      {error && <p role="alert">{error}</p>}
      {report && <TimingResults report={report} question={question} locale={locale} />}
    </details>
    <details>
      <summary>{t("Available and planned methods", "Какие методы работают и что в плане")}</summary>
      <p>{t("Available here · Vimshottari and Yogini, sign changes and stations. The Arudhas and Karakas panels show house and planetary arudhas and eight chara karakas.",
        "В сравнении работают Вимшоттари, Йогини, смены знаков и развороты. В «Анализе арудх» есть арудхи домов и планет. В «Анализе карак» — восемь чара-карак.")}</p>
      <p>{t("Planned separately · Ashtottari, Chara Dasha and Navamsha Dasha. The D9 chart and chara karakas are separate tools.",
        "В очереди на отдельную проверку — Аштоттари, Чара-даша и Навамша-даша. Карта D9 и чара-караки рассчитываются отдельно.")}</p>
      <p>{t("This comparison is for owner review only. It does not send a question to the chat.",
        "Сравнение предназначено для проверки владельцем. Вопрос и результаты не отправляются в чат.")}</p>
    </details>
  </section>;
}
