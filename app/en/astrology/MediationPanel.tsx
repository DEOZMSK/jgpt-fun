import type { AnnualPeriod } from "../../../lib/astrology/annual-dasha";
import type { Lord } from "../../../lib/astrology/d1-links";
import type { MunthaRow } from "../../../lib/astrology/muntha";
import { MEDIATION_METHOD, type TajikaPair } from "../../../lib/astrology/tajika";
import type { ContactEvent } from "../../../lib/astrology/tajika-contact";
import { annualMediation, mediationWindows } from "../../../lib/astrology/tajika-mediation";
import type { TimingComparison, TimingQuestion } from "../../../lib/astrology/timing-comparison";
import { solarOverlap } from "../../../lib/astrology/varshaphala";
import type { AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import { labels } from "./annual-display";
import css from "./timing.module.css";

type Props = {
  row:MunthaRow; pairs:TajikaPair[]; locale:AstrologyLocale; zone:string;
  outcome:Record<ContactEvent,string>; lord?:Lord; timing?:TimingComparison;
  question?:TimingQuestion; pat?:AnnualPeriod[]; mudda?:AnnualPeriod[];
};

export function MediationPanel({row,pairs,locale,zone,outcome,lord,timing,question,pat,mudda}:Props) {
  const {name,t,sign,stamp,windows}=labels(locale);
  const selected=question?.houses.map(h=>h.number) ?? [];
  const matches=annualMediation(row,pairs,selected);
  const label={nakta:t("Nakta","Накта"),yamaya:t("Yamaya","Ямая")};
  const sequence={
    past:t("Both contacts passed","Оба контакта уже прошли"),
    future:t("Both contacts ahead","Оба контакта впереди"),
    mixed:t("One before and one after","Один до и один после"),
    simultaneous:t("Simultaneous contacts","Одновременные контакты"),
    "at-return":t("One at return","Один в момент возвращения"),
    incomplete:t("Two contacts not confirmed","Оба контакта подтвердить не удалось"),
  };
  const nakta=matches.filter(m=>m.kind==="nakta").length;
  const unique=new Set(matches.flatMap(m=>m.legs.map(l=>l.event.key)));
  const days=(ms:number)=>(ms/86400000).toFixed(4);
  return <details data-method={MEDIATION_METHOD} open={question?.asksMediation}>
    <summary>{label.nakta} · {nakta} / {label.yamaya} · {matches.length-nakta}</summary>
    <small>{t("Charak · a faster (Nakta) or slower (Yamaya) third planet aspects both rulers within its own orb. The outer signs are 2/12 or 6/8 apart.",
      "Чарак · третья планета быстрее (Накта) или медленнее (Ямая) обеих и аспектирует их в своём орбисе. Крайние знаки в отношении 2/12 или 6/8.")}</small>
    <small>{t("Counts refer to geometry. Times are relative to the return. Repeated contacts count once.",
      "В счётчике показана геометрия. Время контактов отсчитывается от возвращения. Повтор одного контакта не даёт ещё одного свидетельства.")}</small>
    {!matches.length && <p>{t("No qualifying configurations in this solar year.","В этом солнечном году подходящих комбинаций нет.")}</p>}
    {!!matches.length && <small>{t("Distinct pairs with a mediator","Уникальных пар с посредником")} · {unique.size}</small>}
    {!!selected.length && <p>{t("Annual ascendant ruler","Управитель годовой лагны")} · {name(row.houses[0].lord)}
      {" · "}{t("Direct links through a mediator to houses","Связи через посредника с домами")} {selected.join(", ")}
      {" — "}{matches.filter(m=>m.linked.length && m.sequence!=="incomplete").length}
      {" "}{t("with both contacts","с обоими контактами")}</p>}
    {matches.map(m=><details key={m.outer.key+m.via.name} className={css.section}>
      <summary>{label[m.kind]} · {name(m.outer.a.name)} — <b>{name(m.via.name)}</b> — {name(m.outer.b.name)}
        <small>{sequence[m.sequence]} · {m.linked.length
          ? t("Question houses","Дома вопроса")+" "+m.linked.join(", ")
          : m.other ? t("Annual ascendant link","Связь с годовой лагной") : t("Background pair","Фоновая пара")}</small>
      </summary>
      <small>{t("Mediator orb","Орбис посредника")} {m.via.orb}° · {m.outer.aspect ? "2/12" : "6/8"}</small>
      {m.measured!==m.kind && <p>{t("Traditional order differs from absolute speeds at the return.",
        "Традиционный порядок расходится с модулями скоростей на возвращении.")} {m.measured
          ? label[m.measured] : t("No speed extreme.","Посредник не самый быстрый и не самый медленный.")}</p>}
      {m.roles.map(({body:p,houses,selected:focus})=><small key={p.name} className={focus.length ? css.link : undefined}>
        {name(p.name)}{p.speed<0 && " ℞"} · {sign(p.sign)} {p.degree.toFixed(5)}° · {p.speed.toFixed(5)} {t("°/day","°/сут")}
        {" · "}{t("Rules","Управляет")} {houses.join(", ")}{p.name===lord && <> · {t("Year lord","Варшеша")}</>}
      </small>)}
      {m.legs.map(({body,pair,event})=><div className={css.instant} key={event.key}>
        <strong>{name(body.name)} ↔ {name(m.via.name)} · {pair.aspect!.angle}° · Δ {pair.aspect!.deviation.toFixed(4)}°</strong>
        {!pair.aspect!.withinMutual && <small>{t("Mediator orb only","Только по орбису посредника")}</small>}
        <small>{outcome[event.event]}{event.planet && " · "+name(event.planet)}
          {event.at && <> · {stamp(event.at,zone)}</>}</small>
      </div>)}
      {m.sequence!=="incomplete" && pat && mudda ? <details>
        <summary>{t("Compare Mudda and Patyayini","Сверить Мудду и Патьяини")}</summary>
        <small>{t("One outer planet on each clock. The three-planet duration is included in the total. This is not an event date.",
          "По одной крайней планете на каждой шкале. Время с посредником входит в общий интервал. Дата события из него не следует.")}</small>
        {(timing?.windows ?? [row.year]).map((window,j)=>{
          const range=solarOverlap(row.year,window);
          if (!range) return null;
          const times=mediationWindows(m,pat,mudda,range);
          return <div key={range.start} className={css.instant}>
            <strong>{timing ? windows[j] : t("Solar year","Солнечный год")}</strong>
            {!times ? <small>{t("Incomplete coverage","Неполные данные")}</small> : <>
              <small>{t("Total","Всего")} {days(times.elapsed)} · {t("With mediator","С посредником")} {days(times.full)} {t("days","сут.")}</small>
              {times.spans.map(s=><small key={s.start}>{stamp(s.start,zone)} – {stamp(s.end,zone)}
                {s.allThree && <b>{t("All three","Все три")}</b>}</small>)}
            </>}
          </div>;
        })}
      </details> : <small>{m.sequence==="incomplete"
        ? t("Period comparison withheld until both contacts are confirmed.","Без двух подтверждённых контактов периоды не сопоставляются.")
        : t("Both annual clocks are needed.","Для сравнения нужны обе годовые даши.")}</small>}
    </details>)}
    <small>{MEDIATION_METHOD}</small>
  </details>;
}
