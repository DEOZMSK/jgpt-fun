"use client";

import { useState } from "react";
import { SIGNS, type AstrologyCalculation } from "../../../lib/astrology/contracts";
import { questionTools } from "../../../lib/astrology/question-tools";
import { astrologyName, type AstrologyLocale } from "../../../lib/astrology/workspace-copy";
import styles from "./workspace.module.css";
import { StrengthView } from "./StrengthView";
import { TimingPanel } from "./TimingComparison";

type Props = { result: AstrologyCalculation; locale: AstrologyLocale; southern: boolean };

export function QuestionTools({ result, locale, southern }: Props) {
  const [open, setOpen] = useState(false);
  return <details className={styles.details} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{locale === "ru" ? "Сила планет и домов · Подбор по вопросу" : "Planet and house strength · Explore a question"}</summary>
    {open && <QuestionReport southern={southern} result={result} locale={locale} />}
  </details>;
}

function QuestionReport({ result, locale, southern }: Props) {
  const [question, setQuestion] = useState("");
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const name = (n: string) => astrologyName(n, locale);
  const sign = (s: number) => name(SIGNS[s]);
  const report = questionTools(result.charts.D1, question);
  if (!report) return <p>{t("This tool requires a complete natal D1.", "Для подбора нужна полная натальная карта D1.")}</p>;
  const { d1, houses, arudhas, karakas, topics, needsTiming } = report;
  const overview = !question.trim();
  const paka = overview ? d1.paka : report.paka;
  const pairs = overview ? d1.exchanges : report.exchanges;
  const links = overview ? d1.links : report.links;
  const labels = {
    work: t("Work", "Работа"), home: t("Home", "Дом"), money: t("Money", "Деньги"),
    partner: t("Partner", "Партнёр"), education: t("Education", "Образование"), self: t("Self", "Личность"),
  };
  const levels = {
    "great-enemy": t("Great enemy", "Большой враг"), enemy: t("Enemy", "Враг"), neutral: t("Neutral", "Нейтрально"),
    friend: t("Friend", "Друг"), "great-friend": t("Great friend", "Большой друг"),
  };
  const simple = (n: number) => n === 0 ? levels.neutral : n > 0 ? levels.friend : levels.enemy;
  const house = t("House", "Дом");
  const example = t("Should I move for a new job now or in six months if my partner stays and rent doubles?",
    "Переехать ради работы сейчас или через полгода, если муж остаётся, а расходы на аренду удвоятся?");
  const showExchanges = overview || report.allExchanges || houses.length > 0;
  return <div data-method={report.method}>
    <p>{t("D1 and its saved divisions. Leave blank for all results or filter by topic, planet or house. The question stays here.",
      "Используются D1 и сохранённые варги. Оставь поле пустым для всех результатов или укажи тему, планету или дом. Вопрос остаётся в этой вкладке.")}</p>
    <label>{t("Question or tool name", "Вопрос или название инструмента")}
      <textarea rows={2} maxLength={500} value={question} onChange={e => setQuestion(e.target.value)}
        autoComplete="off" spellCheck={false} placeholder={example} style={{ width: "100%", display: "block", resize: "vertical" }} />
    </label>
    <button type="button" onClick={() => setQuestion(overview ? example : "")}>
      {overview ? t("Try an example", "Подставить пример") : t("Clear question", "Очистить вопрос")}
    </button>
    <div aria-live="polite">
      {topics.length > 0 && <p><strong>{topics.map(k => labels[k]).join(" · ")}</strong></p>}
      {!overview && !showExchanges && !paka && !links.length && !karakas.length && !needsTiming && !report.focus.planets.length && !report.focus.houses.length &&
        <p>{t("No matching D1 tools. Try career, home, money, partner, education or identity.",
          "Нет подходящих правил D1. Попробуй работу, жильё, доход, отношения, учёбу или характер.")}</p>}
      {needsTiming && <p>{t("For timing, confirm the date and time zone below. D1 alone does not establish dates.",
        "Для сравнения сроков проверь дату и часовой пояс ниже. По одной D1 датировать событие нельзя.")}</p>}
    </div>
    <TimingPanel southern={southern} result={result} locale={locale} question={report} />
    <StrengthView result={result} focus={report.focus} locale={locale} />
    {paka && <p><strong>{t("Paka Lagna", "Пака-лагна")} · {sign(paka.sign)}</strong><br />
      {sign(d1.rising)} → {name(paka.name)} → {sign(paka.sign)} · {house} {paka.house}</p>}
    {houses.map(h => {
      const a = arudhas.find(a => a.house === h.number)!;
      return <p key={h.number}><strong>{house} {h.number} · {sign(h.sign)}</strong> → {name(h.lord.name)} · {sign(h.lord.sign)} ({house} {h.lord.house})
        <br />{a.label} · {a.sign === null ? t("Unresolved", "Не определено") : sign(a.sign)}
        {!a.lordResolved && t(" · co-lords unresolved", " · выбор соуправителя неоднозначен")}</p>;
    })}
    {karakas.map(k => <p key={k.role}><strong>{k.role}</strong> · {k.planets.map(p => name(p.name) + " · " + sign(p.sign)).join(" / ")}
      {k.status !== "assigned" && t(" · tied ranks, no unique assignment", " · совпадение рангов, нет однозначного назначения")}</p>)}
    {showExchanges && <p><strong>{t("Parivartana", "Паривартана")}</strong> · {overview || report.allExchanges ? t("all houses", "все дома") : t("selected houses", "выбранные дома")}
      {!pairs.length && t(" · no exchange", " · обмена нет")}</p>}
    {pairs.map(({ a, b }) => <p key={a.name}>{name(a.name)} · {sign(a.sign)} ({house} {a.house}) ↔ {name(b.name)} · {sign(b.sign)} ({house} {b.house})</p>)}
    {houses.length > 1 && !links.length && <p>{t("One ruler for these houses. No pair to compare.", "Общий управитель домов. Нет пары для сравнения.")}</p>}
    {links.length > 0 && <details className={styles.details}><summary>{t("Panchadha Maitri · directions", "Панчадха-майтри · направления")} ({links.length})</summary>
      <p>{t("Each row is read from left to right. The count starts at the first planet’s sign.",
        "Читай строку слева направо. Счёт начинается со знака первой планеты.")}</p>
      <div className={styles.tableScroll} tabIndex={0}><table>
        <thead><tr>{[t("Direction", "Направление"), t("Count", "Отсчёт"), t("Natural", "Постоянное"), t("Temporary", "Временное"), t("Combined", "Итог")].map(l => <th key={l}>{l}</th>)}</tr></thead>
        <tbody>{links.map(r => <tr key={r.from + r.to}>
          <th scope="row">{name(r.from)} → {name(r.to)}</th>
          <td data-label={t("Count", "Отсчёт")}>{r.offset}</td>
          <td data-label={t("Natural", "Постоянное")}>{simple(r.natural)}</td>
          <td data-label={t("Temporary", "Временное")}>{simple(r.temporary)}</td>
          <td data-label={t("Combined", "Итог")}>{levels[r.compound]}</td>
        </tr>)}</tbody>
      </table></div>
    </details>}
    <small>{d1.method} · {t("Seven rulers, no nodes. Arudhas and karakas retain their own rules.",
      "Семь управителей без узлов. Для арудх и карак действуют собственные правила.")}</small>
  </div>;
}
