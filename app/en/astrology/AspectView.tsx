"use client";

import { SIGNS, VARGAS, type AstrologyCalculation } from "../../../lib/astrology/contracts";
import { ASPECT_METHODS, chartAspects, type AspectSelection } from "../../../lib/astrology/aspects";
import { astrologyName, type AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import type { WorkspaceAction } from "../../../lib/local-workspace/controller";
import styles from "./workspace.module.css";

export function AspectView({ result, selection, locale, act }: {
  result: AstrologyCalculation;
  selection: AspectSelection;
  locale: AstrologyLocale;
  act: (action: WorkspaceAction) => void;
}) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const n = (value: string) => astrologyName(value, locale);
  const chart = result.charts[selection.varga];
  const varga = chart ? selection.varga : "D1";
  const { method } = selection;
  const facts = chartAspects(chart ?? result.charts.D1, { method, varga });
  const label = (value: AspectSelection["method"]) => value === "graha-full-seven-v1"
    ? t("Graha drishti · seven planets", "Граха-дришти · семь планет")
    : t("Rashi drishti · signs", "Раши-дришти · знаки");
  const select = (next: AspectSelection) => act({ type: "select-aspects", selection: next });

  return <section aria-label={t("Calculated aspects", "Расчёт аспектов")}>
    <h2>{t("Planetary aspects", "Аспекты планет")}</h2>
    <div className={styles.monthForm}>
      <label className={styles.field}>
        <span>{t("Aspect method", "Метод аспектов")}</span>
        <select value={method} onChange={event => select({ varga, method: event.target.value as AspectSelection["method"] })}>
          {ASPECT_METHODS.map(value => <option key={value} value={value}>{label(value)}</option>)}
        </select>
      </label>
      <label className={styles.field}>
        <span>{t("Aspect chart", "Карта для аспектов")}</span>
        <select value={varga} onChange={event => select({ method, varga: event.target.value as AspectSelection["varga"] })}>
          {VARGAS.map(value => <option key={value} value={value} disabled={!result.charts[value]}>{value}</option>)}
        </select>
      </label>
    </div>
    {varga !== selection.varga && <p role="status" className={styles.hint}>
      {t(`This saved calculation has no ${selection.varga}. Showing D1.`, `В сохранённом расчёте нет ${selection.varga}. Показана D1.`)}
    </p>}
    <p className={styles.hint}>{t("Houses are counted from the selected chart's Lagna.", "Дома отсчитываются от Лагны выбранной карты.")}</p>
    {varga !== "D1" && <p className={styles.hint}>{t("This table uses the symbolic positions of the selected varga.", "Таблица использует символические положения выбранной варги.")}</p>}
    <div className={styles.aspectScroll} tabIndex={0} role="region" aria-label={t("Aspect relations", "Связи аспектов")}>
      <table className={styles.aspectTable}>
        <caption>{varga} · {label(method)}</caption>
        <thead><tr>
          <th scope="col">{t("From", "Источник")}</th>
          <th scope="col">{t("Count from source", "По счёту от источника")}</th>
          <th scope="col">{t("To sign / house", "Знак / дом назначения")}</th>
          <th scope="col">{t("Objects in that sign", "Объекты в этом знаке")}</th>
        </tr></thead>
        <tbody>{facts.rows.map(row => <tr key={row.ref} data-aspect-ref={row.ref}>
          <th scope="row">{n(row.source)}<small>{n(SIGNS[row.sourceSign])}</small></th>
          <td>{row.countFromSource}</td>
          <td>{n(SIGNS[row.targetSign])}<small>{t("House", "Дом")} {row.targetHouse}</small></td>
          <td>{row.occupants.length ? row.occupants.map(planet => n(planet.name)).join(", ") : "—"}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className={styles.hint}>{method === "graha-full-seven-v1"
      ? t("All seven planets aspect the seventh sign. Mars also aspects the fourth and eighth, Jupiter the fifth and ninth, and Saturn the third and tenth. Rahu and Ketu can receive aspects.", "Семь планет аспектируют седьмой знак. Марс также аспектирует четвёртый и восьмой, Юпитер — пятый и девятый, Сатурн — третий и десятый. Раху и Кету могут принимать аспекты.")
      : t("Movable signs aspect nonadjacent fixed signs and vice versa. Dual signs aspect the other dual signs. Objects inherit the aspects of their signs.", "Подвижные знаки аспектируют несоседние фиксированные и наоборот. Двойственные знаки аспектируют остальные двойственные. Объекты получают аспекты своих знаков.")}</p>
  </section>;
}
