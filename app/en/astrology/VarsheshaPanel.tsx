import { annualAt, type AnnualPeriod } from "../../../lib/astrology/annual-dasha";
import type { Lord } from "../../../lib/astrology/d1-links";
import type { MunthaRow } from "../../../lib/astrology/muntha";
import { PANCHAVARGIYA_METHOD, type AnnualStrength } from "../../../lib/astrology/panchavargiya";
import type { TimingComparison, TimingQuestion } from "../../../lib/astrology/timing-comparison";
import { solarOverlap, type Bounds } from "../../../lib/astrology/varshaphala";
import { lordPeriods, sharedLordTimes, type varshesha } from "../../../lib/astrology/varshesha";
import type { AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import { labels, localNoon } from "./annual-display";
import css from "./timing.module.css";

export type AnnualLordProps = {
  row: MunthaRow; locale: AstrologyLocale; siteZone: string; instant: string;
  timing?: TimingComparison; question?: TimingQuestion; mudda?: AnnualPeriod[]; pat?: AnnualPeriod[];
};

export function LordTiming({lord,row,locale,siteZone,timing,instant,mudda,pat,title}: AnnualLordProps & {lord:Lord;title?:string}) {
  const {t,stamp,name,pair,windows}=labels(locale);
  const zone=timing?.zone ?? siteZone;
  const range=(b:Bounds)=><>{stamp(b.start,zone)} – {stamp(b.end,zone)}</>;
  const clocks=[mudda,pat];
  const titles=[t("Mudda","Мудда"),t("Patyayini","Патьяини")];
  return <details>
    <summary>{title ?? t("Year lord in annual periods","Управитель года в годовых дашах")} · {name(lord)}</summary>
    <small>{zone} · {t("Either level counts once. Shared time is one interval, not two predictions.",
      "Основной период и подпериод учитываются один раз. Совпадение двух даш описывает один интервал.")}</small>
    {(timing?.windows ?? [row.year]).map((w,j)=>{
      const bounds=solarOverlap(row.year,w);
      if (!bounds) return null;
      const at=timing ? localNoon(w.start,zone) : instant;
      const [a,b]=clocks.map(clock=>clock && lordPeriods(clock,bounds,lord));
      const shared=a && b && sharedLordTimes(a,b);
      return <div className={css.instant} key={bounds.start}>
        <strong>{timing ? windows[j] : t("Solar year","Солнечный год")}</strong>
        <small>{range(bounds)}</small>
        {at && at>=bounds.start && at<bounds.end && <div>{stamp(at,zone)}
          {clocks.map((clock,i)=>{
            const part=clock && annualAt(clock,at);
            return part && <small key={i} className={part.major===lord || part.sub===lord ? css.link : undefined}>
              {titles[i]} · {pair(part)}</small>;
          })}</div>}
        {shared && (shared.length ? shared.map(hit=><div className={css.link} key={hit.start}>
          {t("Both systems","Обе системы")} · {range(hit)}</div>) :
          <small>{t("No shared interval","Общего интервала нет")}</small>)}
        {[a,b].map((hit,i)=>!hit || !hit.ms ? <small key={i}>{titles[i]} · {hit
          ? t("No matching period","Нет совпадений") : t("Unavailable","Нет данных")}</small> :
          <details key={i}>
            <summary>{titles[i]} · {(hit.ms/86400000).toFixed(4)} {t("days","сут.")}</summary>
            <ol className={css.list}>{hit.matches.map(p=><li key={p.start}>
              <strong>{pair(p)}</strong><div>{range(p)}</div>
            </li>)}</ol>
          </details>)}
      </div>;
    })}
  </details>;
}

function Bala({strengths,locale}: {strengths:AnnualStrength[];locale:AstrologyLocale}) {
  const {t,name,sign}=labels(locale);
  const relation={own:t("own","свой"),friendly:t("friendly","друг"),neutral:t("neutral","нейтрально"),tense:t("hostile","враг")};
  const item=(p:AnnualStrength["term"])=>name(p.lord)+" · "+relation[p.relation]+" · "+p.value;
  return <details data-method={PANCHAVARGIYA_METHOD}>
    <summary>{t("Panchavargiya Bala · seven planets","Панча-варгия-бала · семь планет")}</summary>
    <small>{t("Add the five contributions and divide by four. Annual sign relations use the positions of both planets at the return.",
      "Сумма пяти слагаемых делится на четыре. Отношения определяются по знакам обеих планет в момент возвращения.")}</small>
    {[...strengths].sort((a,b)=>b.total-a.total).map(p=><details key={p.name} className={css.section}>
      <summary>{name(p.name)} · {p.total.toFixed(6)} / 20</summary>
      <small>{t("Sign","Знак")} · {sign(p.divisions.sign)} · {item(p.kshetra)} / 30</small>
      <small>{t("Arc from fall","Дуга от падения")} ({p.fall}°) · {(p.uchcha*9).toFixed(6)}° ÷ 9 = {p.uchcha.toFixed(6)} / 20</small>
      <small>{t("Hadda","Хадда")} [{p.divisions.from}°, {p.divisions.to}°) · {item(p.term)} / 15</small>
      <small>{t("Tajika drekkana","Дреккана Таджаки")} {p.divisions.decan} · {item(p.drekkana)} / 10</small>
      <small>D9 · {sign(p.divisions.navamsha)} · {item(p.navamsha)} / 5</small>
    </details>)}
    <small>{PANCHAVARGIYA_METHOD}</small>
  </details>;
}

export function VarsheshaPanel(props: AnnualLordProps & {result:ReturnType<typeof varshesha>}) {
  const {row,siteZone,locale,question}=props;
  const {t,stamp,name}=labels(locale);
  const result=props.result;
  if (!result) return <small>{t("Check the seven annual positions.","Проверь семь годовых положений.")}</small>;
  const {strengths,choice}=result;
  const lord=choice?.lord;
  const light=row.year.light;
  const ruled=row.houses.filter(h=>h.lord===lord?.name).map(h=>h.number);
  const linked=question?.houses.filter(h=>h.number===lord?.house || ruled.includes(h.number)).map(h=>h.number);
  const offices=[choice?.phase==="day" ? t("Sun sign","Знак Солнца") : t("Moon sign","Знак Луны"),
    t("Natal lagna","Лагна рождения"),t("Muntha","Мунтха"),t("Annual lagna","Лагна года"),t("Trirashi","Трираши")];
  const aspect={friendly:t("friendly","дружественный"),tense:t("tense","напряжённый"),neutral:t("no qualifying aspect","нет подходящего аспекта")};
  const reasons={
    strength:t("Strongest eligible planet","Наибольшая сила среди допущенных"),
    roles:t("Equal strength, more offices","При равной силе больше ролей"),
    none:t("No qualifying aspect. Muntha ruler","Нет подходящего аспекта. Выбран управитель Мунтхи"),
    weak:t("All below 5. Muntha ruler","У всех меньше 5. Выбран управитель Мунтхи"),
    equal:t("All five equal. Muntha ruler","Все пять равны. Выбран управитель Мунтхи"),
    tie:t("Unresolved tie","Равенство кандидатов"),
    moon:t("Separate Moon contact check required","Нужна отдельная проверка связей Луны"),
  };
  const next=choice?.candidates.find(p=>p.name!==lord?.name && p.aspect!=="neutral" && !p.moonRestricted);
  return <section className={css.moment} data-method={result.method}>
    <strong>{t("Varshesha · lord of the year","Варшеша · управитель года")} · {lord
      ? <>{name(lord.name)} · {lord.total.toFixed(6)} / 20</> : t("Undetermined","Не определён")}</strong>
    {lord && <div>{t("House","Дом")} {lord.house} · {t("Rules","Управляет")} {ruled.join(", ")}
      {lord.name===row.muntha.ruler && <> · {t("Also rules Muntha","Также управляет Мунтхой")}</>}</div>}
    {!!linked?.length && <small>{t("Links to the question","Связь с домами вопроса")} · {linked.join(", ")}</small>}
    {choice && light ? <>
      <small>{choice.phase==="day" ? t("Day","День") : t("Night","Ночь")} · {reasons[choice.reason]}
        {lord && next && choice.reason==="strength" && <> · Δ {name(next.name)} { (lord.total-next.total).toFixed(6) }</>}</small>
      <small className={choice.sensitivity?.name!==lord?.name ? css.link : undefined}>
        {t("Friendly aspect first (Rao priority, same scores)","Приоритет дружественного аспекта по Рао при тех же баллах")} · {choice.sensitivity ? name(choice.sensitivity.name) : "—"}
      </small>
      <details>
        <summary>{t("Why this choice · five offices","Как сделан выбор · пять ролей")}</summary>
        <small>{siteZone} · {t("Sunrise","Восход")} {stamp(light.sunrise,siteZone)} · {t("Sunset","Закат")} {stamp(light.sunset,siteZone)}</small>
        <small>{t("Charak profile. Compare unrounded strength for houses 1, 3, 4, 5, 7, 9, 10 and 11. Repeat offices only break ties.",
          "Профиль Чарака. Сравниваем силу без округления в домах 1, 3, 4, 5, 7, 9, 10 и 11. Число ролей важно только при равенстве.")}</small>
        <ol className={css.list}>{choice.candidates.map(c=><li key={c.name}>
          <div><strong>{name(c.name)} · {c.total.toFixed(6)}</strong><small>{c.roles.map(i=>offices[i]).join(" · ")}</small></div>
          <div>{t("House","Дом")} {c.house} · {aspect[c.aspect]}
            {c.moonRestricted && <small>{t("Moon exception not met","Исключение для Луны не выполнено")}</small>}</div>
        </li>)}</ol>
        {choice.candidates.some(c=>c.name==="Moon") && <small>{t(
          "The strongest Moon qualifies in Cancer rising in house 1 or at night in house 7 as Trirashi lord.",
          "Сильнейшая Луна допускается в 1-м доме при лагне Рак или ночью в 7-м доме как управитель Трираши.")}</small>}
        <small>{t("The alternative priority tests sensitivity. It is not independent evidence.",
          "Альтернативный приоритет показывает зависимость от метода. Повторно учитывать его нельзя.")} · {result.method}</small>
      </details>
    </> : <small>{t("No reliable sunrise and sunset around this return.","Не удалось надёжно установить восход и закат вокруг возвращения.")}</small>}
    <Bala strengths={strengths} locale={locale} />
    {lord && <LordTiming {...props} lord={lord.name} />}
  </section>;
}
