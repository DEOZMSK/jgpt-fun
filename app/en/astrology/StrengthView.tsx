"use client";

import { useMemo, useState } from "react";
import { SIGNS, type AstrologyCalculation } from "../../../lib/astrology/contracts";
import type { questionTools } from "../../../lib/astrology/question-tools";
import { VARGA_GROUPS, type VargaGroup } from "../../../lib/astrology/varga-strength";
import { workshopStrength, type StrengthReport } from "../../../lib/astrology/workshop-strength";
import { astrologyName, type AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import css from "./strength.module.css";

type Focus = NonNullable<ReturnType<typeof questionTools>>["focus"];
type Planet = StrengthReport["planets"][number];
type House = StrengthReport["houses"][number];
const groups = { shad: 6, sapta: 7, dasha: 10, shodasha: 16 };

function display(locale: AstrologyLocale) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const name = (s: string) => astrologyName(s, locale);
  const num = (n?: number | null) => n == null ? "—" : n.toFixed(2).replace(".", t(".", ","));
  const sign = (n: number) => name(SIGNS[n]);
  return { t, name, num, sign };
}

function Measures({ items }: { items: [string, string][] }) {
  return <dl className={css.measures}>{items.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function PlanetRow({ p, data, locale }: { p: Planet; data: StrengthReport; locale: AstrologyLocale }) {
  const { t, num, name, sign } = display(locale);
  const { position: pos, condition, kala, vargas } = p;
  const { dignity: d, combustion: c } = condition;
  const flags = [d.own && t("Own sign", "Свой знак"), d.exalted && t("Exalted", "Экзальтация"),
    d.debilitated && t("Debilitated", "Падение"), condition.moolatrikona.status === "in-range" && t("Moolatrikona", "Мулатрикона")];
  const stage = { Bala: "Бала", Kumara: "Кумара", Yuva: "Юва", Vriddha: "Вриддха", Mrita: "Мрита" };
  const list = (items: { source: string; signed: number }[]) => items.map(a => name(a.source) + " " + num(a.signed)).join(" · ");
  return <details className={css.row}>
    <summary><strong>{name(p.name)}</strong> · {sign(p.sign)}
      <span>{t("Shadbala", "Шадбала")} {num(p.total)}{p.total !== null && " / " + num(p.total / 60) + t(" rūpa", " руп.")}</span></summary>
    <div className={css.body}>
      <p>{[t("Baladi", "Балади") + " · " + t(p.baladi, stage[p.baladi]), ...flags].filter(Boolean).join(" · ")}</p>
      {c.status !== "not-applicable" && <p>{t("Combustion", "Сожжение")} · {c.status === "unavailable" ? t("unknown", "нет данных") :
        <>{c.status === "combust" ? t("yes", "да") : t("no", "нет")} · {num(c.separation)}° {t("from Sun, threshold", "от Солнца, порог")} {c.threshold}°</>}</p>}
      <p>{t("Full aspects received", "Полные аспекты на планету")} · {p.incoming.map(name).join(", ") || t("none", "нет")}</p>
      {p.warWith.length > 0 && <p>{t("Possible planetary war with", "Возможна граха-юддха с планетой")} {p.warWith.map(name).join(", ")}.
        {" "}{t("Winner unknown. Temporal and overall totals withheld.", "Победитель неизвестен. Кала-бала и итог не выводятся.")}</p>}
      {p.motion === null && <p>{t("Motion unavailable for this epoch or record.", "Нет данных движения для этой даты или версии карты.")}</p>}
      <Measures items={[
        [t("Sthana", "Стхана"), num(pos.total)], [t("Dig", "Диг"), num(p.direction?.value)],
        [t("Kala", "Кала"), num(kala?.total)], [t("Cheshta", "Чешта"), num(p.motion)],
        [t("Drik", "Дрик"), num(p.aspects.total)], [t("Naisargika", "Найсаргика"), num(pos.naisargika)],
      ]} />
      <details><summary>{t("How the six components were calculated", "Из чего складываются шесть составляющих")}</summary>
        <p>{t("Position", "Положение")} · {t("exaltation", "учча")} {num(pos.uccha)} · {t("seven divisions", "семь варг")} {num(pos.saptavargaja)}
          {" · "}{t("parity", "чётность")} {num(pos.ojayugma)} · {t("angle", "кендра")} {num(pos.kendra)} · {t("decan", "дреккана")} {num(pos.drekkana)}</p>
        {pos.vargas.length > 0 && <p>{pos.vargas.map(v => v.varga + " " + num(v.points)).join(" · ")}</p>}
        {p.direction && <p>{t("Direction · weakest longitude", "Направление · точка минимума")} {num(p.direction.weakest)}° · {t("planet", "планета")} {num(p.longitude)}°</p>}
        {kala && <p>{t("Time · diurnal", "Время · суточная")} {num(kala.nata)} · {t("phase", "фаза")} {num(kala.paksha)} · {t("Ayana", "Аяна")} {num(kala.ayana)}
          {kala.fixed && <> · {t("third", "треть")} {kala.fixed.tribhaga} · {t("year", "год")} {kala.fixed.year} · {t("month", "месяц")} {kala.fixed.month}
            {" · "}{t("weekday", "день")} {kala.fixed.weekday} · {t("hora", "хора")} {kala.fixed.hour}</>}</p>}
        <p>{t("Incoming degree aspects", "Вклад аспектов по градусам")} · {list(p.aspects.contributions)}</p>
        <p>{t("Natural strength uses a fixed rank. Motion uses the Sun’s Ayana, the Moon’s phase or the mean and true longitudes of other planets.",
          "Найсаргика зависит от ранга планеты. Для Чешты у Солнца берётся Аяна, у Луны — фаза, у остальных — средние и фактические долготы.")}</p>
      </details>
      <Measures items={[
        [t("Ishta", "Ишта"), num(p.phala?.ishta)], [t("Kashta", "Кашта"), num(p.phala?.kashta)],
        [t("Vimsopaka", "Вимшопака"), num(vargas?.vimsopaka) + " / 20"],
        [t("Vaiseshikamsa", "Вайшешикамша"), (vargas?.vaiseshikamsa ?? "—") + " / " + data.size],
      ]} />
      {vargas && <details><summary>{t("Divisions · weight × points", "Варги · вес × баллы")}</summary>
        <p>{t("Divide the weighted sum by 20. The star counts an own or exalted sign once per division. No cancellation rules or named ranks.",
          "Сумму произведений делим на 20. Звёздочка отмечает свой знак или экзальтацию один раз на варгу. Отмены и именные ранги не учитываются.")}</p>
        <Measures items={vargas.details.map(v => [v.varga + " · " + sign(v.sign) + (v.qualified ? " ★" : ""), num(v.weight) + " × " + v.points])} />
      </details>}
      <details><summary>{t("Bhinna Ashtakavarga by sign", "Бхинна-аштакаварга по знакам")}</summary>
        <Measures items={p.bav.map((points, i) => [sign(i), String(points)])} />
      </details>
    </div>
  </details>;
}

function HouseRow({ h, locale }: { h: House; locale: AstrologyLocale }) {
  const { t, num, name, sign } = display(locale);
  return <details className={css.row}>
    <summary><strong>{t("House", "Дом")} {h.number}</strong> · {sign(h.sign)} · {name(h.lord)}
      <span>{t("Bhava", "Бхава")} {num(h.total)} · SAV {h.ashtakavarga.sav}</span></summary>
    <div className={css.body}>
      <p>{t("Full graha aspects", "Полные граха-дришти")} · {h.grahaSources.map(a => name(a.source) + " (" + a.countFromSource + ")").join(", ") || t("none", "нет")}</p>
      <p>{t("Rashi aspects from signs", "Раши-дришти из знаков")} · {h.rashiSigns.map(sign).join(", ")}</p>
      {h.total === null && <p>{t("The ruler’s Shadbala is incomplete. The house total is withheld.", "Нет полной Шадбалы управителя. Итог дома не выводится.")}</p>}
      <Measures items={[[t("Lord", "Управитель"), num(h.lordStrength)], [t("Direction", "Направление"), num(h.directional)], [t("Aspects", "Аспекты"), num(h.aspectual)]]}/>
      <p>{t("Aspects to", "Вклад аспектов на точку")} {num(h.longitude)}° · {h.contributions.map(a => name(a.source) + " " + num(a.signed)).join(" · ")}</p>
      <p>{t("SAV is the sum of BAV contributions before reductions. It is separate from house strength.",
        "SAV складывается из баллов BAV до редукций. В силу дома эти баллы не прибавляются.")}</p>
      <p>{h.ashtakavarga.bav.map(b => name(b.name) + " " + b.points).join(" · ")} = {h.ashtakavarga.sav}</p>
    </div>
  </details>;
}

export function StrengthView({ result, locale, focus }: { result: AstrologyCalculation; locale: AstrologyLocale; focus: Focus }) {
  const [group, setGroup] = useState<VargaGroup>("shodasha");
  const data = useMemo(() => workshopStrength(result, group), [result, group]);
  const { t } = display(locale);
  if (!focus.houses.length && !focus.planets.length) return null;
  if (!data) return <p>{t("Inconsistent natal data. Strength is unavailable.", "Данные D1 не согласованы. Силы недоступны.")}</p>;
  const planets = data.planets.filter(p => focus.planets.includes(p.name));
  const houses = data.houses.filter(h => focus.houses.includes(h.number));
  return <section className={css.panel} data-method={data.method}>
    <header><h3>{t("Strength · research", "Сила · исследование")}</h3>
      {planets.length > 0 && <label>{t("Divisions for Vimsopaka", "Варг для Вимшопаки")}
        <select value={group} onChange={e => setGroup(e.target.value as VargaGroup)}>
          {VARGA_GROUPS.map(g => <option key={g} value={g}>{groups[g]}</option>)}
        </select></label>}
    </header>
    <p>{t("Virupas · 60 per rupa. Tap a row for the breakdown. A dash means unavailable.",
      "Вирупы · 60 в одной рупе. Нажми строку для деталей. Прочерк означает, что данных не хватает.")}</p>
    {(!data.clock || !data.clock.lords) && <p>{t("No reliable solar day or clock. Temporal totals unavailable.",
      "Нет полной привязки к солнечным суткам. Итог Кала-балы недоступен.")}</p>}
    {data.missingSthana.length > 0 && <p>{t("Missing for Sthana", "Не хватает для Стхана-балы")} · {data.missingSthana.join(", ")}</p>}
    {data.missing.length > 0 && planets.length > 0 && <p>{t("Missing for selected divisions", "Не хватает для набора варг")} · {data.missing.join(", ")}</p>}
    {planets.map(p => <PlanetRow key={p.name} p={p} data={data} locale={locale}/>)}
    {houses.map(h => <HouseRow key={h.number} h={h} locale={locale}/>)}
    <details className={css.note}><summary>{t("Method and limits", "Метод и ограничения")}</summary>
      <p>{t("Lahiri D1, seven rulers. Bhava uses the ascendant degree in each whole sign. The meridian and mean orbital longitudes are approximations. Motion for the five planets is limited to 1800–2050.",
        "D1 Лахири, семь управителей. Для Бхава-балы берётся градус асцендента в каждом целом знаке. Меридиан и средние орбитальные долготы приближённые. Для пяти планет расчёт движения ограничен 1800–2050 годами.")}</p>
      <p>{t("The division selector affects Vimsopaka and Vaiseshikamsa only. Related measures share inputs. They are not independent predictions. JHora settings have not been matched.",
        "Выбор числа варг меняет только Вимшопаку и Вайшешикамшу. У показателей общие основания. Их нельзя считать независимыми прогнозами. Сверка с настройками JHora ещё предстоит.")}</p>
      <small>{data.method} · {data.bhavaMethod}</small>
    </details>
  </section>;
}
