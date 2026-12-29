import { annualAt, type AnnualPeriod } from "../../../lib/astrology/annual-dasha";
import type { MunthaRow } from "../../../lib/astrology/muntha";
import { betweenClocks, tajikaAspects, tajikaIntervals, type TajikaPair } from "../../../lib/astrology/tajika";
import { CONTACT_LIMIT_DAYS, contactCoverage, verifiedContact, type ContactEvent } from "../../../lib/astrology/tajika-contact";
import type { TimingComparison, TimingQuestion } from "../../../lib/astrology/timing-comparison";
import { solarOverlap } from "../../../lib/astrology/varshaphala";
import { varshesha } from "../../../lib/astrology/varshesha";
import type { AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import { labels, localNoon } from "./annual-display";
import { MediationPanel } from "./MediationPanel";
import css from "./timing.module.css";

type Props = {
  row: MunthaRow; locale: AstrologyLocale; zone: string; instant: string;
  timing?: TimingComparison; question?: TimingQuestion;
  pat?: AnnualPeriod[]; mudda?: AnnualPeriod[];
};

export function TajikaPanel({row,locale,zone,instant,timing,question,pat,mudda}:Props) {
  const {t,name,sign,pair,stamp,windows}=labels(locale);
  const chart=tajikaAspects(row.year);
  if (!chart) return <p>{t("Tajika aspects unavailable","Аспекты Таджаки недоступны")}</p>;
  const {pairs}=chart;
  const kinds={
    conjunction:t("Conjunction","Соединение"), "semi-sextile":t("Neutral semi-sextile","Нейтральный полусекстиль"),
    sextile:t("Sextile","Секстиль"), square:t("Square","Квадрат"),
    trine:t("Trine","Трин"), opposition:t("Opposition","Оппозиция"),
  };
  const nature={
    "strong-tense":t("Strong tension","Сильное напряжение"), "weak-tense":t("Mild tension","Слабое напряжение"),
    "strong-friendly":t("Strong affinity","Сильная дружба"), "weak-friendly":t("Mild affinity","Слабая дружба"),
    neutral:t("Neutral","Нейтральный"),
  };
  const phase={
    exact:t("Exact","Точный"), steady:t("No relative motion","Нет относительного движения"),
    applying:t("Applying","Сходится"), separating:t("Separating","Расходится"),
  };
  const selected=question?.houses.map(h=>h.number) ?? [];
  const links=(p:TajikaPair["a"])=>row.houses.filter(h=>h.lord===p.name).map(h=>h.number);
  const title=(p:TajikaPair)=>name(p.a.name)+" ↔ "+name(p.b.name);
  const choice=varshesha(row)?.choice;
  const lord=choice?.lord?.name;
  const contacts=row.year.contacts;
  const event=(p:TajikaPair)=>contacts.events.find(e=>e.key===p.key);
  const traced=pairs.filter(event);
  const involves=(p:TajikaPair,body?:string)=>p.a.name===body || p.b.name===body;
  const confirmed=(p:TajikaPair)=>{
    const e=event(p);
    return !!e && verifiedContact(e);
  };
  const outcome:Record<ContactEvent,string>={
    ithasala:t("Ithasala · exact after return","Итхасала · точный угол после возвращения"),
    eesarpha:t("Eesarpha · exact before return","Исарапха · точный угол до возвращения"),
    exact:t("Exact at return","Точный угол при возвращении"),
    station:t("Stopped at station","Проверка до разворота планеты"),
    ingress:t("Stopped at sign boundary","Проверка до границы знака"),
    turn:t("Closest approach without contact","Минимальное расстояние без контакта"),
    uncertain:t("Unresolved near a boundary","Неоднозначно у границы"),
    steady:t("Equal rates at return","Равные скорости при возвращении"),
    limit:t("Search limit reached","Достигнут предел поиска"),
    unavailable:t("Ephemeris unavailable","Эфемерида недоступна"),
  };
  function contact(p:TajikaPair) {
    const e=event(p);
    if (!e) return null;
    return <small className={verifiedContact(e) ? css.link : undefined}>
      {outcome[e.event]}{e.planet && <> · {name(e.planet)}</>}
      {e.at && <> · {stamp(e.at,zone)}</>}
      {e.event==="eesarpha" && p.aspect!.deviation<1 && <> · {t("Below Charak’s 1° cutoff","Меньше порога Чарака в 1°")}</>}
    </small>;
  }
  function describe(p:TajikaPair) {
    const x=p.aspect;
    if (!x) return t("No aspect · 6/8","Без аспекта · 6/8");
    const status=x.withinMutual ? phase[x.phase] : x.withinMean
      ? t("Mean orb only","Только по среднему орбису") : t("Outside both limits","Вне обоих допусков");
    return kinds[x.kind]+" · Δ "+x.deviation.toFixed(3)+"° · "+status;
  }
  function body(p:TajikaPair["a"]) {
    const house=row.houses.find(h=>h.sign===p.sign)!;
    const rules=links(p);
    return <small>
      {name(p.name)}{p.speed<0 && " ℞"} · {sign(p.sign)} {p.degree.toFixed(6)}° · {p.speed.toFixed(6)} {t("°/day","°/сут")} ·
      {" "}{t("Orb","Орбис")} {p.orb}° · {t("House","Дом")} {house.number} · {t("Rules","Управляет")} {rules.join(", ")}
      {p.name===row.muntha.ruler && <> · {t("Muntha ruler","Управитель Мунтхи")}</>}
      {p.name===lord && <> · {t("Year lord","Варшеша")}</>}
    </small>;
  }
  function inspect(p:TajikaPair) {
    const x=p.aspect;
    const relevant=[...links(p.a),...links(p.b)].filter(n=>selected.includes(n));
    return <li key={p.key}>
      <div><strong>{title(p)}</strong><div>{describe(p)}</div>
        {contact(p)}
        {!!relevant.length && <small className={css.link}>{t("Rulers for question houses","Управители домов вопроса")} · {relevant.join(", ")}</small>}
      </div>
      <div>{body(p.a)}{body(p.b)}
        {x && <small>{nature[x.nature]} · {t("Angle","Угол")} {x.angle}° · Δ {x.deviation.toFixed(6)}° ·
          {" "}{t("Mutual limit","Взаимный допуск")} {x.mutualOrb}° · {t("Mean","Средний")} {x.meanOrb}°</small>}
      </div>
    </li>;
  }
  function snapshot(utc:string) {
    if (!pat || !mudda) return null;
    const a=annualAt(pat,utc), b=annualAt(mudda,utc);
    if (!a || !b) return null;
    const cross=betweenClocks(pairs,a,b);
    return <div className={css.instant} key={utc}>
      <strong>{stamp(utc,zone)} · {zone}</strong>
      <small>{t("Patyayini","Патьяини")} · {pair(a)} · {t("Mudda","Мудда")} · {pair(b)}</small>
      {cross.filter(p=>p.aspect?.withinMutual).map(p=><div key={p.key}>{title(p)} · {describe(p)}{contact(p)}</div>)}
      {!cross.some(p=>p.aspect?.withinMutual) && <div>{cross.length
        ? t("No pair within both orbs","Нет пары в пределах обоих орбисов")
        : t("No two distinct classical planets to compare","Нет двух разных классических планет для сравнения")}</div>}
      {cross.length>0 && <details><summary>{t("Inspect period lords","Сверить управителей периодов")} ({cross.length})</summary>
        <ul className={css.list}>{cross.map(inspect)}</ul>
      </details>}
    </div>;
  }
  const strict=pairs.filter(p=>p.aspect?.withinMutual);
  const others=pairs.filter(p=>!p.aspect?.withinMutual);
  return <div className={css.moment} data-method={chart.method}>
    <strong>{t("Tajika aspects at the return · research","Аспекты Таджаки на момент возвращения · исследование")}</strong>
    <small>{t("Inside both orbs","Внутри обоих орбисов")} · {strict.length} / {pairs.length}
      {" · "}{t("Of these, neutral","Из них нейтральных")} · {strict.filter(p=>p.aspect?.kind==="semi-sextile").length}</small>
    <div className={css.instant} data-method={contacts.method}>
      <strong>{t("Ithasala","Итхасала")} · {contacts.events.filter(e=>e.event==="ithasala").length}
        {" · "}{t("Eesarpha","Исарапха")} · {contacts.events.filter(e=>e.event==="eesarpha").length}</strong>
      <small>{t("Measured from the return","Отсчёт от возвращения")} · {stamp(row.year.start,zone)} · {zone}</small>
      <p>{t("Contact times describe the geometry around the solar return. Your selected date determines which annual period lords to compare.",
        "Время точного угла относится к солнечному возвращению. На выбранную дату проверяем, какие управители даш связаны этим аспектом.")}</p>
      <details>
        <summary>{t("Exact contacts and stopping points","Точные контакты и причины остановки")} · {traced.filter(confirmed).length}/{traced.length}</summary>
        <small>{t("Search within the original signs and both orbs at return, excluding neutral pairs. Follow the arc to the first sign change, station or reversal of relative motion.",
          "На возвращении берём пары внутри обоих орбисов, кроме нейтральных. Проверяем исходные знаки до первой смены знака, разворота планеты или изменения направления относительного движения.")}</small>
        <small>{t("Maximum search in one direction","Предел поиска в одном направлении")} · {CONTACT_LIMIT_DAYS} {t("days","суток")} · {zone}</small>
        <ul className={css.list}>{traced.map(inspect)}</ul>
        <small>{contacts.method}</small>
      </details>
      <MediationPanel {...{row,pairs,locale,zone,outcome,lord,timing,question,pat,mudda}} />
      {["Moon",...(lord && lord!=="Moon" ? [lord] : [])].map(bodyName=>{
        const subset=traced.filter(p=>involves(p,bodyName));
        return <details key={bodyName}>
          <summary>{name(bodyName)}{bodyName===lord && <> · {t("Year lord","Варшеша")}</>} · {t("Confirmed","Подтверждено")} {subset.filter(confirmed).length}/{subset.length}</summary>
          {!subset.length && <small>{t("No eligible pairs","Подходящих пар нет")}</small>}
          {bodyName==="Moon" && <small>{t("Lunar contacts are shown for review. They do not replace the year lord automatically.",
            "Лунные контакты можно проверить отдельно. Управитель года автоматически не заменяется.")}</small>}
          <ul className={css.list}>{subset.map(inspect)}</ul>
        </details>;
      })}
    </div>
    {pat && mudda ? <>
      {timing ? [timing.windows[0],timing.windows[2]].map(w=>{
        const u=localNoon(w.start,zone);
        return u && snapshot(u);
      }) : snapshot(instant)}
      {timing?.windows.map((w,i)=>{
        const range=solarOverlap(row.year,w);
        if (!range) return null;
        const segments=tajikaIntervals(chart,pat,mudda,range);
        if (!segments) return <small key={w.start}>{windows[i]} · {t("Incomplete coverage","Неполные данные")}</small>;
        const active=segments.filter(s=>s.contacts.length);
        const coverage=contactCoverage(contacts,segments,lord);
        return <details key={w.start}>
          <summary>{windows[i]} · {t("Segments with contacts","Отрезки со связями")} ({active.length}/{segments.length})</summary>
          <small>{t("Segments with a verified annual pair","Отрезки с подтверждённой годовой парой")} · {coverage.count}/{segments.length}
            {" · "}{(coverage.ms/86400000).toFixed(4)} {t("days","сут.")}
            {" · "}{t("Including Moon","Из них с Луной")} · {coverage.lunar}
            {lord && <> · {t("Including year lord","Из них с Варшешей")} · {coverage.withLord}</>}</small>
          <small>{t("Patyayini first, Mudda second. End excluded.","Слева Патьяини, справа Мудда. Конец не включён.")} · {zone}</small>
          <ol className={css.list}>{segments.map(s=><li key={s.start}>
            <div>{stamp(s.start,zone)} – {stamp(s.end,zone)}<small>{pair(s.pat)} · {pair(s.mudda)}</small></div>
            <div>{s.contacts.length ? s.contacts.map(p=><small key={p.key}>{title(p)} · {describe(p)}
              {event(p) && <> · {outcome[event(p)!.event]}</>}</small>)
              : t("No mutual contact","Нет взаимного контакта")}</div>
          </li>)}</ol>
        </details>;
      })}
    </> : <small>{t("Both dashas are required to compare period lords.","Для сравнения управителей нужны обе даши.")}</small>}
    <details className={css.section}>
      <summary>{t("All annual pairs and orbs","Все пары и орбисы года")} ({pairs.length})</summary>
      <p>{t("Δ is the distance from the exact aspect in these signs. Each planet must be within the other's orb (Rao). The mean threshold from Charak is shown for comparison only.",
        "Δ показывает отклонение от точного аспекта в этих знаках. По Рао каждая планета должна попадать в орбис другой. Средний допуск по Чараку приведён для сравнения.")}</p>
      <small>{t("The seven classical planets form unique pairs. Lagna and the nodes stay in their periods without planetary substitutes.",
        "Семь классических планет образуют неповторяющиеся пары. Лагну и узлы в периодах не заменяем другими планетами.")}</small>
      <h5>{t("Inside both orbs","Внутри обоих орбисов")} ({strict.length})</h5>
      <ul className={css.list}>{strict.map(inspect)}</ul>
      <h5>{t("Other pairs","Остальные пары")} ({others.length})</h5>
      <ul className={css.list}>{others.map(inspect)}</ul>
      <small>{chart.method}</small>
    </details>
  </div>;
}
