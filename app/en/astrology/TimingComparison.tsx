"use client";

import { DateTime } from "luxon";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SIGNS, type AstrologyCalculation } from "../../../lib/astrology/contracts";
import { ashtottari } from "../../../lib/astrology/ashtottari";
import { AshtottariSummary } from "./AshtottariView";
import { charaDasha, CHARA_METHOD } from "../../../lib/astrology/chara-dasha";
import { navamshaDasha, NAVAMSHA_METHOD, type NavamshaDasha } from "../../../lib/astrology/navamsha-dasha";
import { SignContacts, signPath, SignSummary } from "./SignDashaView";
import { DASHA_LEVELS } from "../../../lib/astrology/dasha";
import { changeCounts, charaLinks, navamshaLinks, eventLinks, loadTiming, periodLinks, sharedSignChanges, TimingError, type TimingComparison, type TimingQuestion, type TimingSystem, type TimingWindow } from "../../../lib/astrology/timing-comparison";
import { astrologyName, type AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import { activeAt, lunarComparison, type LunarComparison, type LunarSegment } from "../../../lib/astrology/lunar-bala";
import { localLunarTransport, localYearTransitTransport } from "../../../lib/local-workspace/controller";
import { WorkspaceError } from "../../../lib/local-workspace/model";
import { workspaceError } from "../../../lib/local-workspace/copy";
import { CitySearch } from "./CitySearch";
import { VarshaPanel } from "./Varshaphala";
import { LunarKey, LunarMoment, LunarReading, LunarTimeline } from "./LunarTiming";
import css from "./timing.module.css";

type Props = { locale: AstrologyLocale; question: TimingQuestion };
type View = Props & { report: TimingComparison; lunar: LunarComparison | null };
type WindowProps = Props & { w: TimingWindow; zone: string; lunar?: LunarSegment[]; navamsha: NavamshaDasha };

function signTimelines(w: TimingWindow, navamsha: NavamshaDasha, question: TimingQuestion, locale: AstrologyLocale) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const ambiguous = question.karakas.some(k => k.status !== "assigned");
  return [
    { chart: "D1", title: t("Chara Dasha", "Чара-даша"), method: CHARA_METHOD,
      ambiguous: ambiguous || question.arudhas.some(a => a.sign === null),
      rows: w.chara?.map(s => ({ ...s, links: charaLinks(s.path,question) })) },
    { chart: "D9", title: t("Navamsha Dasha", "Навамша-даша"), method: NAVAMSHA_METHOD,
      ambiguous: ambiguous || (navamsha.status === "available" && navamsha.arudhas.some(a =>
        a.sign === null && question.houses.some(h => h.number === a.house))),
      rows: navamsha.status === "available" ? w.navamsha?.map(s =>
        ({ ...s, links: navamshaLinks(s.path,question,navamsha) })) : undefined }
  ] as const;
}

function labels(locale: AstrologyLocale, zone: string) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const name = (n: string) => astrologyName(n, locale);
  const system = (s: TimingSystem) => s === "ashtottari" ? t("Ashtottari", "Аштоттари")
    : s === "vimshottari" ? t("Vimshottari", "Вимшоттари") : t("Yogini", "Йогини");
  const local = (utc: string) => DateTime.fromISO(utc, { zone });
  const stamp = (utc: string) => <time dateTime={utc} title={utc}>{local(utc).toFormat(t("dd LLL yyyy HH:mm:ss ZZ", "dd.MM.yyyy HH:mm:ss ZZ"))}</time>;
  const range = (w: TimingWindow) => [local(w.start), local(w.end).minus({ days: 1 })]
    .map(d => d.toFormat(t("dd LLL yyyy", "dd.MM.yyyy"))).join(" – ");
  const path = (lords: readonly { lord: string }[]) => lords.map(p => name(p.lord)).join(" / ");
  return { t, name, system, stamp, range, path };
}

function WindowSummary({ w, title, locale, zone, lunar, question, navamsha }: WindowProps & { title: string }) {
  const { t, system, range, path, name } = labels(locale, zone);
  const stations = w.transits.filter(e => e.kind === "station").length;
  return <section className={css.card}>
    <h4>{title}</h4>
    <strong>{range(w)}</strong>
    {w.periods.map(({ system: key, segments }) => <div key={key}>
      <small>{system(key)}</small>
      {segments ? <>
        <b>{path(segments[0].path.slice(0, 2))}</b>
        <span>{t("Changes", "Смены")} · {changeCounts(segments).join(" / ")}</span>
        {key === "ashtottari" && <div>
          <small>{t("Research levels 3–4 at opening", "На начало · исследовательские уровни 3–4")} · {path(segments[0].path.slice(2))}</small>
          <details>
            <summary>{t("Period lords in D1", "Управители периодов в D1")}</summary>
            {periodLinks(segments[0].path, question).map(p => <p key={p.name}>
              <strong>{name(p.name)}</strong> · {t("levels", "уровни")} {p.levels.join(", ")} · {t("house", "дом")} {p.house}
              {p.relevant && <small>{[
                p.touched.length ? t("House in question", "Дом выбран по вопросу") : "",
                p.rules.length ? t("Rules selected houses ", "Управляет выбранными домами ") + p.rules.join(", ") : "",
                ...p.roles, p.named ? t("Named planet", "Указана в вопросе") : "",
              ].filter(Boolean).join(" · ")}</small>}
            </p>)}
          </details>
        </div>}
      </> : <span>{t("Incomplete timeline", "Шкала не покрывает период")}</span>}
    </div>)}
    {signTimelines(w,navamsha,question,locale).map(({ title, chart, rows, ambiguous }) => <div key={chart}>
      <small>{title} · {chart}</small>
      {rows?.length ? <>
        <b>{signPath(rows[0].path,locale)}</b>
        <span>{t("Major / sub changes", "Смены маха / антар")} · {changeCounts(rows).join(" / ")}</span>
        <SignContacts chart={chart} links={rows[0].links} ambiguous={ambiguous} locale={locale} />
      </> : t("Timeline unavailable", "Шкала недоступна")}
    </div>)}
    <div><small>{t("Ingresses / stations", "Смены знака / развороты")}</small>
      <b>{w.transits.length - stations} / {stations}</b>
    </div>
    {lunar && <LunarMoment w={w} rows={lunar} zone={zone} locale={locale} />}
  </section>;
}

function WindowDetails({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details className={css.section} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{title}</summary>
    {open && children}
  </details>;
}

export function TimingBreakdown({ w, locale, zone, question, lunar, navamsha }: WindowProps) {
  const { t, system, path, name, stamp } = labels(locale, zone);
  const dir = (d: string) => d === "direct" ? t("direct", "прямое") : t("retrograde", "ретроградное");
  const sign = (n: number) => name(SIGNS[n]);
  const rows = w.transits.map(event => ({ event, links: eventLinks(event, question) }));
  const linked = rows.filter(({ links }) => links.relevant).length;
  const [onlyLinked, setOnlyLinked] = useState(false);
  return <>
    {lunar && <LunarTimeline w={w} rows={lunar} zone={zone} locale={locale} />}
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
            <details><summary>{lunar ? t("Original periods and Moon at the start", "Исходные периоды и Луна на начало") : t("Original periods", "Исходные периоды")}</summary>
              {lunar && <LunarReading row={activeAt(lunar, s.start)!} locale={locale} />}
              {s.path.map(p => <p key={p.ref}><b>{name(p.lord)}</b> · {stamp(p.start)} – {stamp(p.end)}<small>{p.ref}</small></p>)}
            </details>
          </div>
        </li>)}</ol>
      </> : <p>{t("Missing or inconsistent periods. Check the saved chart and dates.", "Данных на весь срок нет. Проверь даты и сохранённую карту.")}</p>}
    </details>)}
    {signTimelines(w,navamsha,question,locale).map(({ chart, title, method, rows, ambiguous }) => <details key={chart}>
      <summary>{title} · {chart} · {rows ? changeCounts(rows).join(" / ") : "—"}</summary>
      <small>{method}</small>
      {rows ? <ol className={css.list}>{rows.map(s => <li key={s.start}>
        <div>{stamp(s.start)}<br/>{t("until", "до")} {stamp(s.end)}</div>
        <div><strong>{signPath(s.path,locale)}</strong>
          <small>{s.changed.length ? s.changed.map(i=>name(DASHA_LEVELS[i])).join(" · ") : t("Opening period","На начало интервала")}</small>
          <SignContacts chart={chart} ambiguous={ambiguous} links={s.links} locale={locale} />
          <details><summary>{t("Original periods","Исходные периоды")}</summary>
            {lunar && <LunarReading row={activeAt(lunar,s.start)!} locale={locale} />}
            {s.path.map(p => <p key={p.ref}><b>{sign(p.sign)}</b> · {stamp(p.start)} – {stamp(p.end)}<small>{p.ref}</small></p>)}
          </details>
        </div>
      </li>)}</ol> : <p>{t("Check the chart and the two-cycle date range.", "Проверь карту и границы двух циклов.")}</p>}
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
            <details><summary>{lunar ? t("Periods and Moon at this instant", "Даши и Луна в этот момент") : t("Periods at this instant", "Даши в этот момент")}</summary>
              {w.periods.map(p => <p key={p.system}>{system(p.system)} · {path(p.segments?.find(s =>
                s.start <= e.at.utc && e.at.utc < s.end)?.path ?? []) || "—"}</p>)}
              <p>{t("Chara Dasha","Чара-даша")} · {signPath(activeAt(w.chara ?? [],e.at.utc)?.path ?? [],locale) || "—"}</p>
              <p>{t("Navamsha Dasha","Навамша-даша")} · {signPath(activeAt(w.navamsha ?? [],e.at.utc)?.path ?? [],locale) || "—"}</p>
              {lunar && <LunarReading row={activeAt(lunar, e.at.utc)!} locale={locale} />}
              <small>{e.at.utc} · {e.ref}</small>
            </details>
          </div>
        </li>)}</ol>
    </details>
  </>;
}

export function TimingResults({ report, locale, question, lunar }: View) {
  const { t, name, range } = labels(locale, report.zone);
  const shared = report.windows.flatMap(sharedSignChanges);
  const titles = [t("First 30 days", "Первые 30 дней"), t("Between the two windows", "Между интервалами"), t("Six months later", "Через полгода")];
  return <div className={css.results} data-method={report.method}>
    <AshtottariSummary analysis={report.ashtottari} locale={locale} />
    <SignSummary analysis={report.chara} locale={locale} />
    <SignSummary analysis={report.navamsha} locale={locale} />
    {shared.length > 0 && <aside className={css.card}>
      <strong>{t("Chara and Navamsha change together", "Чара-даша и Навамша-даша меняются одновременно")}</strong>
      {shared.map(utc => <time key={utc} dateTime={utc} title={utc}>
        {DateTime.fromISO(utc,{zone:report.zone}).toFormat("dd.MM.yyyy HH:mm:ss.SSS ZZ")}
      </time>)}
      <small>{t("Count each shared instant once. The two methods use the same birth time and year length.",
        "Считай каждую общую границу один раз. Обе системы используют одно время рождения и одну длину года.")}</small>
    </aside>}
    <p>{report.zone} · {t("Start dates included. Each range ends after the last date shown.", "Указаны местные даты включительно.")}
      {" "}{t("Opening major / subperiod. Changes by level", "В начале указаны махадаша и антардаша. Смены по уровням")} · {DASHA_LEVELS.map(name).join(" / ")}.</p>
    {lunar ? <>
      <LunarKey lunar={lunar} locale={locale} />
      <p>{t("Each example starts at local noon. Set the actual date and time for each option below.",
        "Полдень взят для примера. Укажи местную дату и время для каждого варианта.")}</p>
    </> : <p role="alert">{t("Lunar data unavailable or inconsistent. Check the connection and compare again.",
      "Лунные данные недоступны или расходятся. Проверь соединение и повтори сравнение.")}</p>}
    <div className={css.cards}>{[0,2].map(i => <WindowSummary navamsha={report.navamsha} key={report.windows[i].start} title={titles[i]} w={report.windows[i]}
      lunar={lunar?.windows[i]} locale={locale} zone={report.zone} question={question} />)}</div>
    <p>{t("A simultaneous change is one boundary. The counts do not measure how favorable a date is.",
      "Одновременные смены образуют одну границу. Количество смен не оценивает благоприятность даты.")}</p>
    {report.windows.map((w,i) => <WindowDetails key={w.start} title={titles[i] + " · " + range(w)}>
      <TimingBreakdown navamsha={report.navamsha} w={w} locale={locale} zone={report.zone} question={question} lunar={lunar?.windows[i]} />
    </WindowDetails>)}
    <small>{t("Nodes", "Узлы")} · {report.nodes === "true" ? t("true", "истинные") : t("mean", "средние")} · {report.version} · {report.engine} · {report.transitMethod}</small>
  </div>;
}

export function TimingPanel({ result, locale, question, southern }: Props & { result: AstrologyCalculation; southern: boolean }) {
  const [chosenDate, setDate] = useState<string | null>(null);
  const [openedAt] = useState(() => DateTime.utc());
  const [zone, setZone] = useState("Etc/UTC");
  const date = chosenDate ?? openedAt.setZone(zone.trim()).toISODate() ?? "";
  const [city, setCity] = useState("");
  const [report, setReport] = useState<TimingComparison | null>(null);
  const [lunar, setLunar] = useState<LunarComparison | null>(null);
  const requested = useMemo(() => question.asksAshtottari ? ashtottari(result) : null, [result, question.asksAshtottari]);
  const requestedChara = useMemo(() => question.asksChara ? charaDasha(result) : null, [result, question.asksChara]);
  const requestedNavamsha = useMemo(() => question.asksNavamsha ? navamshaDasha(result) : null, [result, question.asksNavamsha]);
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
    setReport(null); setLunar(null); setError(""); setBusy(false);
  }
  async function run() {
    clear();
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    try {
      const data = await loadTiming(result, date, zone.trim(), localYearTransitTransport, request.signal);
      const range = { start: data.windows[0].start, end: data.windows[2].end };
      // A lunar failure must not hide independently valid dasha and transit evidence.
      const moon = await localLunarTransport(range, request.signal)
        .then(track => lunarComparison(data, track)).catch(() => null);
      if (!request.signal.aborted) { setLunar(moon); setReport(data); }
    } catch (e) {
      if (!request.signal.aborted) setError(e instanceof TimingError ? messages[e.code] :
        e instanceof WorkspaceError ? workspaceError(e.code, locale) :
        t("Could not load transits. Check your connection and retry.", "Не удалось загрузить транзиты. Проверь соединение и повтори."));
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }
  return <section className={css.panel}>
    {requested && !report && <AshtottariSummary analysis={requested} locale={locale} />}
    {requestedChara && !report && <SignSummary analysis={requestedChara} locale={locale} />}
    {requestedNavamsha && !report && <SignSummary analysis={requestedNavamsha} locale={locale} />}
    {question.asksVarsha && !report && <p>{t("Run the comparison below, then choose Compare annual charts. For one date, open Varshaphala above.",
      "Выполни сравнение ниже и нажми «Сопоставить годовые карты». Для одной даты открой «Варшапхала» в инструментах карты.")}</p>}
    <details>
      <summary>{t("Compare dates · now and six months later", "Сравнить сроки · сейчас и через полгода")}</summary>
      <p>{t("Select the city of the event or enter its IANA zone. Use the place where the step happens, such as departure or arrival. The city sets the clock only. Check the time zone for that date.",
        "Выбери город события или укажи его пояс IANA. Для отъезда бери место отправления, для прибытия — место назначения. Город задаёт только местное время. Проверь пояс на дату события.")}</p>
      <CitySearch value={city} label={t("Event city (optional)", "Город события (по желанию)")} locale={locale} disabled={busy}
        onChange={value => { clear(); setCity(value); setZone(""); }}
        onSelect={place => { clear(); setCity(place.label); setZone(place.timezone); }} />
      <div className={css.controls}>
        <label>{t("First date", "Первая дата")}<input type="date" value={date} onChange={e => {clear(); setDate(e.target.value);}} /></label>
        <label>{t("Event time zone", "Часовой пояс события")}<input type="text" maxLength={80} value={zone} placeholder="Asia/Bishkek" onChange={e => {clear(); setCity(""); setZone(e.target.value);}} /></label>
        <button type="button" disabled={busy} onClick={run}>{busy ? t("Calculating…","Считаю…") : t("Compare", "Сравнить")}</button>
        {busy && <button type="button" onClick={clear}>{t("Cancel","Отмена")}</button>}
      </div>
      {error && <p role="alert">{error}</p>}
      {report && <TimingResults report={report} question={question} locale={locale} lunar={lunar} />}
      {report && <VarshaPanel southern={southern} result={result} locale={locale} timing={report} question={question} />}
    </details>
    <details>
      <summary>{t("Available and planned methods", "Какие методы работают и что в плане")}</summary>
      <p>{t("Available here · Vimshottari and Yogini, sign changes and stations, Nava Tara, Tara Bala and Chandra Bala. The Arudhas and Karakas panels show house and planetary arudhas and eight chara karakas.",
        "В сравнении работают Вимшоттари, Йогини, смены знаков и развороты, Нава-тара, Тара-бала и Чандра-бала. В «Анализе арудх» есть арудхи домов и планет. В «Анализе карак» — восемь чара-карак.")}</p>
      <p>{t("Ashtottari requires the Rahu check. Chara Dasha uses D1 and Navamsha Dasha uses D9. Both show major periods and subperiods.",
        "Аштоттари требует проверки Раху. Чара-даша использует D1, Навамша-даша — D9. Для обеих показаны махадаши и антардаши.")}</p>
      <p>{t("This comparison is for owner review only. It does not send a question to the chat.",
        "Сравнение предназначено для проверки владельцем. Вопрос и результаты не отправляются в чат.")}</p>
    </details>
  </section>;
}
