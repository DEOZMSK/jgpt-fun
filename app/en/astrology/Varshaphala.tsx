"use client";

import { DateTime, IANAZone } from "luxon";
import { useEffect, useRef, useState } from "react";
import { ASTROLOGY_VERSION, SIGNS, type AstrologyCalculation } from "../../../lib/astrology/contracts";
import { eventInstants } from "../../../lib/astrology/lunar-bala";
import { annualAt, annualSlice, compareAnnualPeriods, compareLords, type AnnualPart, type AnnualPeriod } from "../../../lib/astrology/annual-dasha";
import { MUDDA_METHOD, muddaInput, muddaSeed, readMudda, type MuddaPeriod } from "../../../lib/astrology/mudda";
import { patyayini, RAO_YEAR_DAYS, type Patyayini } from "../../../lib/astrology/patyayini";
import { readMunthaYears, type MunthaRow, type MunthaYears } from "../../../lib/astrology/muntha";
import { transitHouse } from "../../../lib/astrology/transit-contract";
import { VARGA_METHODS } from "../../../lib/astrology/varga-methods";
import { solarError, solarOverlap, varshaInput } from "../../../lib/astrology/varshaphala";
import type { TimingComparison, TimingQuestion } from "../../../lib/astrology/timing-comparison";
import { astrologyName, type AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import { localMuddaTransport, localVarshaTransport } from "../../../lib/local-workspace/controller";
import { AstrologyChart, degreeLabel } from "./AstrologyChart";
import { CitySearch } from "./CitySearch";
import { Periods } from "./LunarTiming";
import css from "./timing.module.css";
import styles from "./workspace.module.css";

type View = { locale: AstrologyLocale; southern?: boolean; timing?: TimingComparison; question?: TimingQuestion };
type Location = { label: string; lat: string; lon: string; zone: string };

function labels(locale: AstrologyLocale) {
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

function AnnualChart({ year, houses, muntha: m, locale, southern, question }: View & MunthaRow) {
  const { t, name, sign } = labels(locale);
  const lord = m.lord.planet;
  const rising = Math.floor(year.ascendant / 30);
  const chart = { method: VARGA_METHODS.D1, ascendant:year.ascendant, planets:year.planets };
  const selected = question?.houses.map(h => h.number);
  const relevant = selected?.filter(n => m.lord.rules.includes(n) || n === m.lord.house);
  return <>
    <div className={css.moment} data-method={m.method}>
      <strong>{t("Muntha at return","Мунтха при возвращении")} (Mu) · {sign(m.sign)} {degreeLabel(m.degree)} · {t("House","Дом")} {m.house}</strong>
      <div>{t("Muntha ruler","Управитель Мунтхи")} · <strong>{name(m.ruler)}{lord.speed < 0 && " ℞"}</strong>
        {" · "}{sign(lord.sign)} {degreeLabel(lord.longitude)} · {t("House","Дом")} {m.lord.house}</div>
      <small>{t("Houses ruled","Управляет домами")} · {m.lord.rules.join(", ")} · {t("Sharing the Muntha sign","В знаке Мунтхи")} · {m.occupants.map(name).join(", ") || "—"}</small>
      {!!relevant?.length && <small>{t("Houses linked to the question","Связь с домами вопроса")} · {relevant.join(", ")}</small>}
      <details>
        <summary>{t("How Muntha was calculated","Как рассчитана Мунтха")}</summary>
        <small>{t("Natal D1 ascendant","Натальная лагна D1")} · {sign(m.natalSign)} {degreeLabel(m.degree)}</small>
        <small>{t("Completed solar years","Завершено солнечных лет")} · {m.completed} · {t("Year in progress","Идёт год")} {m.completed+1}</small>
        <small>{sign(m.natalSign)} + {m.completed} {t("signs","зн.")} → {sign(m.sign)} · {t("Count houses from","Дома от лагны года")} {sign(rising)}</small>
        <small>{t("The degree stays at the natal value within the sign. This is a single annual reference. The lord of the year requires a separate calculation.",
          "Градус внутри знака сохраняется от рождения. Это один годовой показатель. Управитель года определяется отдельно.")}</small>
        <small>{m.method}</small>
      </details>
    </div>
    <div className={css.cards}>
      <div className={styles.chartTile}>
        <AstrologyChart chart={chart} varga="D1" munthaSign={m.sign} southern={!!southern} physical={year.planets} locale={locale} />
      </div>
      <div className={styles.compactTable} tabIndex={0} role="region" aria-label={t("Annual positions","Годовые положения")}>
        <table>
          <thead><tr><th>{t("Planet","Планета")}</th><th>{t("Sign","Знак")}</th>
            <th>{t("Degree","Градус")}</th><th>{t("House","Дом")}</th></tr></thead>
          <tbody>
            <tr><th scope="row">Asc</th><td>{sign(rising)}</td><td>{degreeLabel(year.ascendant)}</td><td>1</td></tr>
            {year.planets.map(p => <tr key={p.name}>
              <th scope="row">{name(p.name)}{p.speed < 0 && " ℞"}</th>
              <td>{sign(p.sign)}</td><td>{degreeLabel(p.longitude)}</td><td>{transitHouse(p.sign,rising)}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </div>
    <details open={!!selected?.length}>
      <summary>{t("Annual houses and rulers", "Дома и управители годовой карты")}</summary>
      {!!selected?.length && <small>{t("Highlighted houses from the question", "По вопросу выделены дома")} · {selected.join(", ")}</small>}
      <div className={styles.compactTable} tabIndex={0} role="region" aria-label={t("Annual houses","Годовые дома")}>
        <table>
          <thead><tr><th>{t("House","Дом")}</th><th>{t("Sign","Знак")}</th><th>{t("Ruler → house","Управитель → дом")}</th>
            <th>{t("Planets","Планеты")}</th></tr></thead>
          <tbody>{houses.map(h => <tr key={h.number} className={selected?.includes(h.number) ? css.link : undefined}>
            <th scope="row">{selected?.includes(h.number) ? "• " : ""}{h.number}{h.number === m.house && " · Mu"}</th><td>{sign(h.sign)}</td>
            <td>{name(h.lord)} → {h.lordHouse}</td><td>{h.occupants.map(name).join(", ") || "—"}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
  </>;
}

type PatPeriods = Extract<Patyayini,{issue:null}>;
function AnnualTimeline({ locale, timing, row, periods, natalMoon, instant, zone, pat }: View & {
  row: MunthaRow; periods: AnnualPeriod[]; pat?: PatPeriods; natalMoon: number; instant: string; zone: string;
}) {
  const { t, stamp, name, pair, sign, windows } = labels(locale);
  const seed = pat ? null : muddaSeed(natalMoon,row.muntha.completed);
  const range = (p: {start:string; end:string}) => <>{stamp(p.start,zone)} – {stamp(p.end,zone)}</>;
  const pct = (x:number) => (100*x).toFixed(5)+"%";
  const list = (parts: AnnualPart[]) => <ol className={css.list}>
    {parts.map(p => <li key={p.start}><strong>{pair(p)}</strong><div>{range(p)}</div></li>)}
  </ol>;
  function snapshot(utc: string) {
    const active = annualAt(periods,utc);
    const fixed = pat && annualAt(pat.reference,utc);
    if (!active) return null;
    const day = DateTime.fromISO(utc,{zone}).toISODate();
    const parent = periods.find(p=>p.parts.includes(active))!;
    const changes = periods.flatMap(p=>p.parts).flatMap((part,i,all)=>i > 0 &&
      DateTime.fromISO(part.start,{zone}).toISODate() === day ? [{from:all[i-1],to:part}] : []);
    return <div className={css.instant}>
      <strong>{stamp(utc,zone)} · {pair(active)}</strong>
      <small>{t("Major period","Махадаша")} · {range(parent)}</small>
      <small>{t("Subperiod","Подпериод")} · {range(active)}</small>
      {pat && <small>{t("Rao · 365.2425 days","Рао · 365,2425 суток")} · {fixed
        ? <span className={compareLords(active,fixed).both ? undefined : css.link}>{pair(fixed)} · {range(fixed)}</span>
        : t("Reference year ended","Эталонный год завершился")}</small>}
      {[...new Set([active.major,active.sub])].map(lord=>{
        if (lord==="Lagna") return <small key={lord}>{name(lord)} · {sign(Math.floor(row.year.ascendant/30))} · {t("Annual house 1","Дом года 1")}</small>;
        const house = row.houses.find(h=>h.occupants.includes(lord))!;
        const rules = row.houses.filter(h=>h.lord===lord).map(h=>h.number);
        return <small key={lord}>{name(lord)} · {sign(house.sign)} · {t("Annual house","Дом года")} {house.number}
          {!!rules.length && <> · {t("Rules","Управляет")} {rules.join(", ")}</>}</small>;
      })}
      {changes.map(({from,to})=><div className={css.link} key={to.start}>
        {t("Change that day","Смена в этот день")} · {stamp(to.start,zone)} · {pair(from)} → {pair(to)}
      </div>)}
    </div>;
  }
  return <div className={css.moment} data-method={pat?.method ?? MUDDA_METHOD}>
    <strong>{pat ? t("Patyayini Dasha · research","Патьяини-даша · исследование") : t("Mudda Dasha · research","Мудда-даша · исследование")}</strong>
    {pat && <small>{t("From one exact solar return to the next. The return location changes the weights through Lagna.",
      "От одного точного возвращения Солнца до следующего. Место возвращения влияет на длительности через лагну.")}</small>}
    <small>{t("Major / subperiod","Махадаша / антардаша")} · {zone} · {t("end excluded","конец не включён")}</small>
    {timing ? timing.windows.map((w,i)=>{
      const parts = annualSlice(periods,w);
      if (!parts.length) return null;
      const date = DateTime.fromISO(w.start,{zone}).toISODate()!;
      const noon = i===1 ? [] : eventInstants(date,"12:00",zone);
      return <div key={w.start}>
        {noon.length === 1 && snapshot(noon[0])}
        <details>
          <summary>{windows[i]} · {t("Intervals in this year","Интервалы в этом году")} ({parts.length})</summary>
          {list(parts)}
        </details>
      </div>;
    }) : snapshot(instant)}
    <details className={css.section}>
      <summary>{t("Full solar year","Весь солнечный год")}</summary>
      {periods.map(p=><details key={p.start}>
        <summary>{name(p.lord)} · {range(p)}</summary>
        {list(p.parts)}
      </details>)}
    </details>
    <details>
      {pat && <>
        <summary>{t("Check degrees and weights","Сверить градусы и доли года")}</summary>
        <small>{t("In-sign position · gap from the previous point or zero · share of the year. Subperiods rotate from the major lord.",
          "Градусы в знаке · разность от предыдущей точки или нуля · доля года. Подпериоды идут по кругу от управителя периода.")}</small>
        <ol className={css.list}>{pat.weights.map(w=><li key={w.lord}>
          <strong>{name(w.lord)}</strong><div>{w.degrees.toFixed(8)}° · Δ {w.gap.toFixed(8)}° · {pct(w.share)}</div>
        </li>)}</ol>
        <small>{t("Return year minus Rao year","Год возвращений минус год Рао")} ({RAO_YEAR_DAYS}) · {(pat.driftMs/60000).toFixed(3)} {t("min","мин")}</small>
        <small>{pat.method}</small>
      </>}
      {seed && <>
        <summary>{t("Check the starting balance","Сверить остаток на начало года")}</summary>
        <small>{t("Natal D1 Moon","Луна D1 при рождении")} · {natalMoon.toFixed(8)}° · {name(seed.star)} · {name(seed.natal)}</small>
        <small>{t("Completed solar years","Завершено солнечных лет")} · {row.muntha.completed} → {name(seed.opening)}</small>
        <small>{t("Remaining fraction","Остаток накшатры")} · {((1-seed.elapsed)*100).toFixed(5)}% → {seed.balance.toFixed(6)}°</small>
        <small>{t("Subperiods keep their phase across a split. A solar day means 1° of solar motion. Example 122 reaches the boundary on July 16 here. The book lists July 14.",
          "Подпериоды сохраняют свою фазу при разрезе. Солнечный день равен 1° хода Солнца. В примере №122 по дуге переход 16 июля, в книге указано 14 июля.")}</small>
        <small>{MUDDA_METHOD}</small>
      </>}
    </details>
  </div>;
}

function AnnualComparison({ locale, timing, instant, zone, pats, mudda }: View & {
  instant: string; zone: string; pats: AnnualPeriod[]; mudda: MuddaPeriod[];
}) {
  const { t, name, pair, stamp, windows } = labels(locale);
  const describe = (m: ReturnType<typeof compareLords>) => {
    if (m.both) return t("Both levels match","Совпали оба уровня");
    if (m.major) return t("Same major lord","Совпала махадаша");
    if (m.sub) return t("Same subperiod lord","Совпал подпериод");
    if (m.shared.length) return t("Different levels","На разных уровнях")+" · "+m.shared.map(name).join(", ");
    return t("No common lord","Нет общего управителя");
  };
  function at(utc:string) {
    const p=annualAt(pats,utc), m=annualAt(mudda,utc);
    if (!p || !m) return null;
    return <div className={css.instant}>
      <small>{stamp(utc,zone)} · {zone}</small>
      <strong>{pair(p)} · {pair(m)}</strong>
      <small>{describe(compareLords(p,m))}</small>
    </div>;
  }
  const periods = timing && [...timing.windows,{start:timing.windows[0].start,end:timing.windows[2].end}];
  return <section className={css.card}>
    <h3>{t("Patyayini vs. Mudda","Патьяини и Мудда")}</h3>
    <small>{t("Patyayini first, Mudda second. Each pair shows major / subperiod.",
      "Слева Патьяини, справа Мудда. В каждой паре махадаша / антардаша.")}</small>
    <small>{t("Patyayini follows degrees in the annual chart. Mudda starts from the natal Moon and follows solar motion.",
      "Патьяини зависит от градусов годовой карты. Для Мудды начало задаёт натальная Луна, а ход периодов — движение Солнца.")}</small>
    {!periods ? at(instant) : <>
      <div className={css.cards}>{[periods[0],periods[2]].map(w=>{
        const date = DateTime.fromISO(w.start,{zone}).toISODate()!;
        const noon = eventInstants(date,"12:00",zone);
        return <div key={w.start}>{noon.length===1 ? at(noon[0]) : t("No unique noon","Нет однозначного полудня")}</div>;
      })}</div>
      <p>{t("Percentages show time covered by matching lords. They do not measure the chance of an event.",
        "Проценты показывают долю времени с общими управителями. По ним нельзя оценить вероятность события.")}</p>
      {periods.map((w,i)=>{
        const c=compareAnnualPeriods(pats,mudda,w);
        const title=windows[i] ?? t("Entire interval","Весь интервал");
        if (!c) return <small key={title}>{title} · {t("Incomplete coverage","Неполные данные")}</small>;
        const pct=(ms:number)=>ms>0 && ms/c.total<0.00005 ? "<0.01%" : (100*ms/c.total).toFixed(2)+"%";
        const matches=c.segments.filter(s=>s.match.shared.length);
        return <details key={title} className={css.section}>
          <summary>{title} · {t("Both levels","Оба уровня")} {pct(c.both)}</summary>
          <small>{stamp(w.start,zone)} – {stamp(w.end,zone)} · {zone}</small>
          <small>{t("Major","Махадаша")} {pct(c.major)} · {t("Subperiod","Подпериод")} {pct(c.sub)} · {t("Any common lord","Любой общий управитель")} {pct(c.shared)}</small>
          {matches.length ? <ol className={css.list}>{matches.map(s=><li key={s.start}>
            <div><strong>{describe(s.match)}</strong><small>{pair(s.left)} · {pair(s.right)}</small></div>
            <div>{stamp(s.start,zone)} – {stamp(s.end,zone)}</div>
          </li>)}</ol> : <small>{t("No common lord in this interval","В этом интервале нет общего управителя")}</small>}
        </details>;
      })}
    </>}
  </section>;
}

export function VarshaResults({ data, site, timing, mudda, ...view }: View & { data: MunthaYears; site: Location; mudda: MuddaPeriod[][] | null }) {
  const { annual, rows } = data;
  const analyses = rows.map(({year})=>patyayini(year));
  const zone = timing?.zone ?? site.zone;
  const instant = annual.input.start;
  const { t, stamp, sign, windows } = labels(view.locale);
  return <div className={css.results} data-method={annual.method}>
    <strong>{site.label || t("Coordinates","Координаты")} · {site.zone}</strong>
    <small>{annual.input.latitude}, {annual.input.longitude} · Lahiri · {t("Whole signs","Целые знаки")} ·
      {" "}{annual.input.nodes === "mean" ? t("Mean node","Средний узел") : t("True node","Истинный узел")}</small>
    {timing && <p>{annual.years.length === 1
      ? t("One annual chart covers both dates. Annual periods can change within that year.",
        "Одна годовая карта действует на обе даты. Внутри неё периоды обеих даш могут меняться.")
      : t("The comparison crosses a solar return. Both charts use the same chosen coordinates.",
        "Внутри сравнения происходит солнечное возвращение. Обе карты рассчитаны для одних выбранных координат.")}</p>}
    {mudda && analyses.every((a):a is PatPeriods=>a.issue===null) &&
      <AnnualComparison locale={view.locale} timing={timing} instant={instant} zone={zone}
        pats={analyses.flatMap(a=>a.periods)} mudda={mudda.flat()} />}
    {rows.map(({year:y,...facts},i) => {
      const pat=analyses[i];
      return <section className={css.card} key={y.start}>
        <h3>{t("Annual ascendant","Лагна года")} · {sign(Math.floor(y.ascendant/30))} {degreeLabel(y.ascendant)}</h3>
        <b>{t("Solar return","Солнечное возвращение")} · {stamp(y.start,site.zone)}</b>
        <small>{t("Until","До")} {stamp(y.end,site.zone)} · {t("end excluded","конец не включён")}</small>
        {timing && <div>
          {timing.windows.map((w,i) => {
            const part = solarOverlap(y,w);
            return part && <div key={w.start}>
              <small><strong>{windows[i]}</strong> · {timing.zone} · {stamp(part.start,timing.zone)} – {stamp(part.end,timing.zone)}</small>
              {part.start === y.start && <details>
                <summary>{t("Periods at the solar return","Даши в момент солнечного возвращения")}</summary>
                <Periods w={w} utc={y.start} locale={view.locale} />
              </details>}
            </div>;
          })}
        </div>}
        {mudda && <AnnualTimeline locale={view.locale} timing={timing} row={rows[i]} periods={mudda[i]}
          natalMoon={data.natalMoon} instant={instant} zone={zone} />}
        {pat.issue===null
          ? <AnnualTimeline locale={view.locale} timing={timing} row={rows[i]} periods={pat.periods} pat={pat}
              natalMoon={data.natalMoon} instant={instant} zone={zone} />
          : <p>{t("Patyayini unavailable","Патьяини недоступна")} · {pat.issue==="tied-degrees"
            ? t("Equal degrees in signs. The order is ambiguous.","Равные градусы в знаках. Порядок неоднозначен.")
            : t("Check the annual chart.","Проверь годовую карту.")}</p>}
        <AnnualChart {...view} year={y} {...facts} />
        <details>
          <summary>{t("Check the return","Сверить возвращение")}</summary>
          <small>UTC · {y.start} — {y.end}</small>
          <small>{t("Birth Sun","Солнце при рождении")} · {annual.input.sun.toFixed(10)}°</small>
          <small>{t("Return Sun","Солнце при возвращении")} · {y.planets[0].longitude.toFixed(10)}°</small>
          <small>Δ · {solarError(y.planets[0].longitude,annual.input.sun).toFixed(10)}° · {t("Ayanamsha","Айанамша")} {y.ayanamshaDegrees.toFixed(8)}°</small>
          <small>Swiss Ephemeris {annual.engineVersion} · {annual.method}</small>
        </details>
      </section>;
    })}
    <small>{t("The millisecond marks the computed crossing. Its accuracy depends on the birth time and ephemeris.",
      "Миллисекунды показывают границу вычисления. Точность зависит от исходного времени рождения и эфемериды.")}</small>
  </div>;
}

function coordinate(s: string) {
  const value = s.trim().replace(",",".");
  return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value) ? Number(value) : NaN;
}

export function VarshaPanel({ result, ...view }: View & { result: AstrologyCalculation }) {
  const { locale, timing } = view;
  const { t } = labels(locale);
  const birth = result.birth;
  const [custom,setCustom] = useState(false);
  const [place,setPlace] = useState<Location>({ label:"",lat:"",lon:"",zone:"" });
  const site = custom ? place : {label:birth.place,lat:String(birth.latitude),lon:String(birth.longitude),zone:birth.timezone};
  const [date,setDate] = useState(() => DateTime.now().setZone(birth.timezone).toISODate() ?? "");
  const [time,setTime] = useState("12:00:00");
  const [annual,setAnnual] = useState<MunthaYears | null>(null);
  const [mudda,setMudda] = useState<MuddaPeriod[][] | null>(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(),[]);
  function clear() {
    pending.current?.abort();
    setAnnual(null); setMudda(null); setError(""); setBusy(false);
  }
  function update(change: Partial<Location>) {
    clear();
    setPlace({...place,...change});
  }
  async function run() {
    clear();
    const latitude = coordinate(site.lat), longitude = coordinate(site.lon);
    if (!IANAZone.isValidZone(site.zone) || !(Math.abs(latitude)<=89 && Math.abs(longitude)<=180)) {
      setError(t("Check the coordinates and IANA time zone.","Проверь координаты и часовой пояс IANA."));
      return;
    }
    const moments = timing ? [] : eventInstants(date,time,site.zone);
    if (!timing && moments.length !== 1) {
      setError(t("Choose a valid, unambiguous local time.","Выбери существующее и однозначное местное время."));
      return;
    }
    const bounds = timing ? {start:timing.windows[0].start,end:timing.windows[2].end}
      : {start:moments[0],end:new Date(Date.parse(moments[0])+1).toISOString()};
    let input;
    try { input = varshaInput(result,bounds,{latitude,longitude}); }
    catch {
      setError(t("Use a date after birth within 1900–2100 UTC. Recalculate an inconsistent chart.",
        "Проверь дату после рождения в пределах 1900–2100 по UTC. При расхождении пересчитай исходную карту."));
      return;
    }
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    try {
      const response = await localVarshaTransport(input,request.signal);
      if (request.signal.aborted) return;
      const data = readMunthaYears(result,input,response);
      if (!data || (timing && data.annual.engineVersion !== timing.engine)) {
        setError(t("Annual results do not match the saved chart or engine. Recalculate and retry.",
          "Годовые данные расходятся с картой или версией движка. Пересчитай карту и повтори."));
        return;
      }
      setAnnual(data);
      try {
        const times = await localMuddaTransport(muddaInput(data),request.signal);
        if (request.signal.aborted) return;
        const periods = readMudda(data,times);
        if (!periods) throw new Error("Invalid Mudda response");
        setMudda(periods);
      } catch {
        if (!request.signal.aborted) setError(t("Annual chart ready. Mudda Dasha unavailable. Recalculate to retry.",
          "Годовая карта готова. Мудда-даша недоступна. Повтори расчёт."));
      }
    } catch {
      if (!request.signal.aborted) setError(t("Solar return unavailable. Check your owner session and retry.",
        "Возвращение недоступно. Проверь вход владельца и повтори расчёт."));
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }
  if (result.version !== ASTROLOGY_VERSION) return <p role="status">{t("Recalculate with v6.","Пересчитай карту с профилем v6.")}</p>;
  return <section className={css.panel}>
    <h3>{t("Varshaphala · Muntha, Mudda and Patyayini","Варшапхала · Мунтха, Мудда и Патьяини")}</h3>
    <p>{t("The Sun returns to its natal D1 longitude in Lahiri. The return location changes the ascendant and houses. The instant in UTC stays the same.",
      "Солнце возвращается на натальную долготу D1 по Лахири. От места зависят лагна и дома. Момент по UTC остаётся тем же.")}</p>
    <label><input type="checkbox" checked={custom} onChange={e=>{clear();setCustom(e.target.checked);}} />
      {" "}{t("Use another location at the return","Указать другое место на момент возвращения")}</label>
    {!custom ? <p>{t("Birthplace","Место рождения")} · {site.label} · {site.zone} · {site.lat}, {site.lon}</p> : <>
      <CitySearch value={place.label} label={t("Return city (optional)","Город возвращения (по желанию)")} locale={locale}
        disabled={busy} onChange={label=>update({label,lat:"",lon:"",zone:""})}
        onSelect={p=>update({label:p.label,lat:String(p.latitude),lon:String(p.longitude),zone:p.timezone})} />
      <div className={css.controls}>
        <label>{t("Latitude","Широта")}<input value={site.lat} maxLength={24} onChange={e=>update({lat:e.target.value,label:""})} /></label>
        <label>{t("Longitude","Долгота")}<input value={site.lon} maxLength={24} onChange={e=>update({lon:e.target.value,label:""})} /></label>
        <label>{t("Time zone","Часовой пояс")}<input value={site.zone} maxLength={80} placeholder="Asia/Bishkek" onChange={e=>update({zone:e.target.value,label:""})} /></label>
      </div>
    </>}
    <div className={css.controls}>
      {!timing && <>
        <label>{t("Chart active on","Карта на дату")}<input type="date" value={date} onChange={e=>{clear();setDate(e.target.value);}} /></label>
        <label>{t("Local time","Местное время")}<input type="time" step="1" value={time} onChange={e=>{clear();setTime(e.target.value);}} /></label>
      </>}
      <button type="button" disabled={busy} onClick={run}>{busy ? t("Calculating…","Считаю…") : timing
        ? t("Compare annual charts","Сопоставить годовые карты") : t("Calculate annual chart","Рассчитать годовую карту")}</button>
      {busy && <button type="button" onClick={clear}>{t("Cancel","Отмена")}</button>}
    </div>
    {error && <p role="alert">{error}</p>}
    {annual && <VarshaResults data={annual} mudda={mudda} site={site} {...view} />}
  </section>;
}
