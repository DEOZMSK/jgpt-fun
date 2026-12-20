"use client";

import { useRef, useState } from "react";
import type { TrialView } from "../../../lib/owner-trial-storage";
import type { TrialRun } from "../../../lib/owner-trial";
import { usageCost, usageSummary } from "../../../lib/reading-usage";
import styles from "./compare.module.css";

const usd = (n: number) => "$" + (n / 1e9).toFixed(9).replace(/0+$/, "").replace(/\.$/, "");

function Results({ run, reveal }: { run: TrialRun; reveal: boolean }) {
  if (!run.rows.length) return <p role="status">Попытка зарезервирована. Обновите результат через минуту. Повторного списания не будет.</p>;
  return <div className={run.rows.length === 2 ? styles.grid : undefined}>
    {run.rows.map((row, i) => {
      const cost = usageCost(row.usage);
      const tokens = row.usage.tokens;
      return <article key={i} className={styles.card}>
        <h3>{run.rows.length === 2 ? "Ответ " + (i ? "Б" : "А") : "Глубокий разбор"}</h3>
        {reveal && <p className={styles.meta}>{row.requested} · {cost ? usd(cost.total) : "Стоимость неизвестна"}
          {" · "}{(row.elapsedMs / 1000).toFixed(1)} с
          {tokens && ` · Вход ${tokens.input} · Выход ${tokens.output} · Из кэша ${tokens.cached} · Запись ${(tokens.write30 ?? 0) + (tokens.write12 ?? 0)}`}</p>}
        {row.answer && <p className={styles.answer}>{row.answer}</p>}
        {row.error && <p role="alert">{row.error}</p>}
        <details><summary>Основания ответа</summary><ul>{row.basis.map(s => <li key={s}>{s}</li>)}</ul></details>
      </article>;
    })}
  </div>;
}

export function Trial() {
  const [data, setData] = useState<TrialView>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [reveal, setReveal] = useState(false);
  const pending = useRef(false);
  async function run(trial: "review" | "short" | "deep") {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    try {
      const res = await fetch("/api/admin/compare", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trial }) });
      const body = await res.json();
      if (!res.ok || !body.trial) throw new Error();
      setData(body.trial);
    } catch { setError(true); }
    finally { setBusy(false); pending.current = false; }
  }
  const { short, deep } = data?.runs ?? {};
  const total = usageSummary([...(short?.rows ?? []), ...(deep?.rows ?? [])].map(r => r.usage));
  return <section className={styles.trial} aria-busy={busy}>
    <h2>Вымышленная карта · работа и переезд</h2>
    <p>Гринвич, 1 января 2000 года, 12:00 UTC. Одна пара коротких ответов и один отдельный подробный разбор. Общий предел серии — $2. Личная карта и переписка не используются.</p>
    <button disabled={busy} type="button" onClick={() => run("review")}>
      {data ? "Обновить результат бесплатно" : "Открыть расчёты без вызова моделей"}
    </button>
    {busy && <p role="status">Пожалуйста, подождите…</p>}
    {error && <p role="alert">Не удалось проверить состояние серии. Обновите результат. Автоматического повтора нет.</p>}
    {data?.storageIssue && <p role="alert">Сбой записи результата или статистики. Сохраните текст перед закрытием.</p>}
    {data && <>
      <p lang="en">{data.question}</p>
      <details><summary>Сверить D1, D9, D10, периоды и транзиты</summary>
        <p>{data.version} · {data.engine}</p>
        {data.facts.charts.map(c => <p key={c.varga}><strong>{c.varga}</strong> · {c.placements.map(p =>
          `${p.planet} — ${p.sign}, дом ${p.house}`).join(" • ")}</p>)}
        {data.facts.snapshots.map(({ transits, dashas }) => <div key={transits.atUtc}>
          <h3>{transits.atUtc.slice(0, 10)} · 12:00 UTC</h3>
          {dashas.map(d => <p key={d.system}><strong>{d.system}</strong> · {d.periods.map(p =>
            `${p.level} ${p.lord} (${p.startUtc} — ${p.endUtc})`).join(" • ")}</p>)}
          <p>Транзиты от лагны · {transits.positions.map(p => `${p.planet} — ${p.sign}, дом ${p.fromLagna}`).join(" • ")}</p>
        </div>)}
      </details>
      {!short && !error && <button type="button" disabled={busy} onClick={() => run("short")}>Сравнить вслепую · до {usd(data.limits.short)}</button>}
      {short && <Results run={short} reveal={reveal} />}
      {short?.rows.length === 2 && !reveal && <>
        <p>Какой ответ точнее передаёт даты и положения, понятнее объясняет выбор и честнее говорит об ограничениях?</p>
        <button type="button" onClick={() => setReveal(true)}>Показать модели и стоимость</button>
      </>}
      {reveal && <>
        {deep && <Results run={deep} reveal />}
        <p>Расход серии по тарифам API · {total.unknown || total.total === null || deep?.rows.length === 0 ? "не все данные доступны" : usd(total.total)}</p>
        {!deep && (data.ready && !error ?
          <button disabled={busy} type="button" onClick={() => run("deep")}>Глубокий разбор Astra · до {usd(data.limits.deep)}</button>
          : <p>Для продолжения нужны оба ответа с основаниями и подтверждённым расходом.</p>)}
      </>}
    </>}
  </section>;
}
