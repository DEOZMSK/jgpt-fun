import { annualSahams, type SahamId } from "../../../lib/astrology/sahams";
import type { Lord } from "../../../lib/astrology/d1-links";
import { labels } from "./annual-display";
import { LordTiming, type AnnualLordProps } from "./VarsheshaPanel";
import css from "./timing.module.css";

const deg=(n:number)=>n.toFixed(6)+"°";

export function SahamPanel(props:AnnualLordProps & {yearLord?:Lord}) {
  const {row,locale,siteZone,question,yearLord}=props;
  const {t,name,sign,stamp}=labels(locale);
  const result=annualSahams(row);
  if (!result) return <small>{t("Sahams unavailable. Check the annual positions.","Сахамы недоступны. Проверь годовые положения.")}</small>;
  const {points,phase,groups,rising}=result;
  const focus=question?.sahamFocus ?? [];
  const titles:Record<SahamId,string>={
    punya:t("Punya","Пунья"), karma:t("Karma","Карма"), rajya:t("Rajya","Раджья"),
    paradesa:t("Paradesa","Парадеша"), artha:t("Artha","Артха"), vivaha:t("Vivaha","Виваха"),
  };
  const themes:Record<SahamId,string>={
    punya:t("general support","общий фон"), karma:t("work","работа"), rajya:t("authority","руководство"),
    paradesa:t("travel abroad","зарубежье"), artha:t("money","деньги"), vivaha:t("marriage","брак"),
  };
  const source=(s:string)=>s==="H2" || s==="H9" ? t("House ","Дом ")+s.slice(1) : name(s);
  const location=(p:typeof points[number] | NonNullable<typeof points[number]["alternative"]>)=>
    <>{sign(p.sign)} {deg(p.degree)} · {t("house","дом")} {p.house} · {name(p.lord)}</>;
  return <section data-method={result.method} className={css.moment}>
    <details open={focus.length>0 || question?.asksSaham}>
      <summary>{t("Annual sahams","Годовые сахамы")} · {points.length} · {t("Research","Исследование")}</summary>
      {question?.asksSaham && !focus.length && <small>{t("No specific saham recognized. Available formulas are listed below.",
        "Название сахама не распознано. Ниже показаны доступные формулы.")}</small>}
      <small>{phase===null
        ? t("Return light unknown. Only the two fixed formulas are available.","День или ночь не определены. Доступны две неизменные формулы.")
        : phase==="day" ? t("Day return","Дневное возвращение") : t("Night return","Ночное возвращение")} · {result.method}</small>
      {points.map(p=><details key={p.id} className={css.section}>
        <summary className={focus.includes(p.id) ? css.link : undefined}>
          {titles[p.id]} · {themes[p.id]} · {location(p)}
          {focus.includes(p.id) && <small>{t("Question focus","По вопросу")}</small>}
        </summary>
        <small>{t("Distance to nearest sign boundary","До ближайшей границы знака")} · {deg(Math.min(p.degree,30-p.degree))}</small>
        <div>{source(p.a.source)} {deg(p.a.longitude)} − {source(p.b.source)} {deg(p.b.longitude)} + {name("Lagna")} {deg(row.year.ascendant)}
          {p.correction ? " + 30°" : ""} ≡ {deg(p.longitude)}</div>
        <small>{p.fixed ? t("Same by day and night","Одинаково днём и ночью") : p.reversed
          ? t("Night order","Обратный порядок ночью") : t("Day order","Дневной порядок")} · B → A {deg(p.arc)} · B → {name("Lagna")} {deg(p.toAsc)}
          {" · "}{p.correction ? t("Outside arc, add 30°","Вне дуги, добавлено 30°") : t("On arc, no adjustment","На дуге, без поправки")}</small>
        {p.alternative && <div>{t("Charak keeps Venus − Saturn at night","У Чарака ночью остаётся Венера − Сатурн")}
          {" + "}{name("Lagna")}{p.alternative.correction ? " + 30°" : ""} ≡ {deg(p.alternative.longitude)}
          {" · "}{location(p.alternative)} · {t("Comparison only","Только для сравнения")}</div>}
      </details>)}
      {phase==="night" && <small>{t("Night Vivaha varies by source. Compare the two rules above.",
        "Ночная Виваха зависит от школы. Обе формулы видны в строке Вивахи.")}</small>}
      <h5>{t("Rulers and periods","Управители и периоды")}</h5>
      <small>{t("Count a shared ruler once. Contact times refer to the solar return, not a date for the event.",
        "Общий управитель учитывается один раз. Контакт относится к солнечному возвращению и не задаёт дату события.")}</small>
      {groups.map(({lord,house,ids,contact})=><div key={lord} className={css.instant}>
        <strong>{name(lord)} · {t("house","дом")} {house} · {ids.map(id=>titles[id]).join(", ")}</strong>
        {lord===rising ? <small>{t("Rules the annual ascendant","Управляет годовой лагной")}</small> :
          <small>{t("With the ascendant ruler","С управителем лагны")} ({name(rising)}) · {contact?.at
            ? <>{contact.event==="ithasala" ? t("Ithasala","Итхасала") : contact.event==="eesarpha"
              ? t("Eesarpha","Исарапха") : t("Exact at return","Точно в момент возвращения")} · {stamp(contact.at,siteZone)}</>
            : t("No confirmed contact","Подтверждённого контакта нет")}</small>}
        {lord===yearLord ? <small>{t("Year lord. See the periods under Varshesha above.","Управитель года. Периоды показаны выше в разделе Варшеши.")}</small>
          : <LordTiming {...props} lord={lord} title={t("Annual periods","Годовые даши")} />}
      </div>)}
    </details>
  </section>;
}
