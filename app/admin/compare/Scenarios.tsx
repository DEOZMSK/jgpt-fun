"use client";

import { useRef, useState } from "react";
import type { ScenarioView } from "../../../lib/owner-scenario-storage";
import { usageCost } from "../../../lib/reading-usage";
import styles from "./compare.module.css";

const dollars = (nano: number) => "$" + (nano / 1e9).toFixed(9).replace(/0+$/, "").replace(/\.$/, "");

export function Scenarios() {
  const [data, setData] = useState<ScenarioView>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function run(scenario: "review" | number) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/compare", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scenario }) });
      const json = await response.json();
      if (!response.ok || !json.series) throw new Error();
      setData(json.series);
      setError(false);
    } catch { setError(true); }
    finally { pending.current = false; setBusy(false); }
  }
  const next = data?.next;
  return <section className={styles.trial} aria-busy={busy}>
    <h2>Astra · шесть ситуаций</h2>
    <p>Вымышленная карта Гринвича. Отсчёт с 14 апреля 2027 года, 00:00 UTC. Сначала модель видит только вопрос. Затем она получает расчёты мастерской. Каждый шаг оплачивается один раз. Лимит серии $1,88.</p>
    <button type="button" disabled={busy} onClick={() => run("review")}>Посмотреть серию бесплатно</button>
    {busy && <p role="status">Подождите, проверяем результат…</p>}
    {error && <p role="alert">Обновите серию бесплатно. Автоматического повтора нет.</p>}
    {data?.storageIssue && <p role="alert">Ошибка записи результата или статистики. Сохраните текст и обновите серию.</p>}
    {data && <p>Подтверждено по счётчику · {dollars(data.spent)} из {dollars(data.budget)}</p>}
    {data?.blocked && <p role="alert">Серия приостановлена. Проверьте состояние последнего шага и доступный бюджет.</p>}
    {next && !error && !data.storageIssue && <>
      <p lang="en">{next.question}</p>
      <button type="button" disabled={busy} onClick={() => run(next.index)}>
        №{next.id} · {next.selection ? "Выбрать расчёты" : "Получить ответ"} · до {dollars(next.reserved)}
      </button>
    </>}
    {data?.steps.filter(s => s.choice || s.answer || s.state !== "ready").slice().reverse().map((step, i) => {
      const cost = step.usage && usageCost(step.usage);
      const calc = step.calculation;
      return <article className={styles.card} key={data.steps.length - i}>
        <h3>№{step.id} · {step.answer ? "Ответ" : step.choice ? "Выбор расчётов" : "Попытка"} · {cost ? dollars(cost.total) : "Расход уточняется"}</h3>
        {step.state !== "ready" && <p>Запуск {step.state === "pending" ? "зарезервирован" : "не завершён"}. Повтор отключён.</p>}
        {calc && step.choice && <>
          <p lang="en">{step.question}</p>
          <p>Обычный чат · {calc.baseline.join(" · ")}</p>
          <p>Astra · {["D1", ...step.choice.divisions, ...step.choice.periods, step.choice.transit].join(" · ")}</p>
          <p lang="en">{step.choice.reason}</p>
          <details><summary>Сверить расчёты №{step.id}</summary>
            <p>{calc.version} · {calc.engine}</p><pre>{JSON.stringify(calc.facts, null, 2)}</pre>
          </details>
        </>}
        {step.answer && <><p className={styles.answer} lang="en">{step.answer}</p>
          <details><summary>Основания №{step.id}</summary>{step.basis?.map(b => <p key={b}>{b}</p>)}</details></>}
      </article>;
    })}
  </section>;
}
