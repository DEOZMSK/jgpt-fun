"use client";

import { selectionMessage } from "../../../lib/owner-selection";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { READING_QUESTION_LIMIT } from "../../../lib/chat-thread";
import type { Comparison, ComparisonResult } from "../../../lib/model-comparison";
import { usageCost } from "../../../lib/reading-usage";
import styles from "./compare.module.css";

const money = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 5, maximumFractionDigits: 9 });
const usd = (n: number) => "$" + money.format(n / 1e9);
const date = (iso: string) => iso.slice(0, 16).replace("T", " ") + " UTC";
const errors: Record<string, string> = {
  forbidden: "Войдите снова под аккаунтом владельца.",
  busy: "Другой запрос ещё выполняется. Повторите чуть позже.",
  limit: "Лимит сравнений на месяц исчерпан.",
  chart: "Расчёт недоступен. Проверьте готовность карты в чате или выберите другой вопрос.",
  invalid: "Проверьте вопрос и попробуйте снова.",
};
const fallback = "Не удалось получить результат. Обновите страницу и проверьте историю перед повтором.";

function Column({ row, name }: { row: ComparisonResult; name: string }) {
  const cost = usageCost(row.usage);
  const tokens = row.usage.tokens;
  return <article className={styles.card}>
    <header><h3>{name}</h3><strong>{cost ? usd(cost.total) : "Нет оценки"}</strong></header>
    <p className={styles.meta}>{(row.elapsedMs / 1000).toFixed(1)} с
      {tokens && ` · Вход ${tokens.input} · Выход ${tokens.output}`}</p>
    {row.answer && <p className={styles.answer}>{row.answer}</p>}
    {row.error && <p role="alert">{row.error}</p>}
    <details>
      <summary>Основания и расход</summary>
      {row.basis.length > 0 ? <ul>{row.basis.map(label => <li key={label}>{label}</li>)}</ul>
        : <p>Ссылок на расчёты нет.</p>}
      <p>{row.usage.model} · {row.usage.tier}</p>
      {tokens && <p>Из кэша — {tokens.cached}, запись в кэш — {(tokens.write30 ?? 0) + (tokens.write12 ?? 0)}.</p>}
      {cost && <p>Вход {usd(cost.input)} · Кэш {usd(cost.writes + cost.cached)} · Выход {usd(cost.output)}</p>}
    </details>
  </article>;
}

function Pair({ run }: { run: Comparison }) {
  const [mini, astra] = run.results;
  const a = mini && usageCost(mini.usage), b = astra && usageCost(astra.usage);
  return <section className={styles.pair}>
    <div className={styles.line}><h2>Результат</h2>
      {a && b && <strong>За пару {usd(a.total + b.total)}</strong>}</div>
    <p>{run.question}</p>
    <p className={styles.meta}>{run.sections.join(" · ")} · Расчёт на {date(run.asOf)}
      {run.turnId && <> · <Link href={`/ru/astrology/reading/${run.turnId}`} prefetch={false}>Сверить в мастерской</Link></>}</p>
    {run.notices.map(note => <p key={note}>{note}</p>)}
    {mini && astra ? <div className={styles.grid}>
      <Column row={mini} name="GPT-5.4 mini" /><Column row={astra} name="GPT-6.3 Astra" />
    </div> : <p role="status">Запуск зарегистрирован. Если он ещё идёт, обновите страницу через минуту. Автоматического повтора нет.</p>}
  </section>;
}

type Choice = { id: string; at: string; question: string };

export function Lab({ initial, choices, limit, month }: {
  initial: Comparison[]; choices: Choice[]; limit: number; month: string;
}) {
  const [runs, setRuns] = useState(initial);
  const [selected, setSelected] = useState(initial[0]?.at);
  const [id, setId] = useState(choices[0]?.id ?? "");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const question = id ? choices.find(c => c.id === id)?.question ?? "" : draft.trim();
  const match = runs.find(r => id ? r.turnId === id : !r.turnId && r.question === question);
  const current = runs.find(r => r.at === selected);

  async function compare(event: FormEvent) {
    event.preventDefault();
    if (!question || pending.current) return;
    setError("");
    if (match) { setSelected(match.at); return; }
    pending.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/compare", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { turnId: id } : { question }),
      });
      const data = await response.json();
      if (!response.ok || !data.run) { setError(selectionMessage(data.code, true) || errors[data.code] || fallback); return; }
      const run: Comparison = data.run;
      setRuns(previous => [run, ...previous.filter(r => r.at !== run.at)]);
      setSelected(run.at);
      if (data.code === "unsaved") setError("Полученные ответы не удалось сохранить. Скопируйте их перед закрытием.");
    } catch { setError(fallback); }
    finally { pending.current = false; setBusy(false); }
  }

  return <>
    <form onSubmit={compare} aria-busy={busy}>
      <div className={styles.line}>
        <label htmlFor="source">Вопрос</label>
        <span className={styles.meta}>{month} · Осталось сравнений {Math.max(limit - runs.length, 0)} из {limit}</span>
      </div>
      <select id="source" value={id} disabled={busy} onChange={event => setId(event.target.value)}>
        <option value="">Новый вопрос по моей карте</option>
        {choices.map(c => <option key={c.id} value={c.id}>{date(c.at)} · {c.question.slice(0, 64)}</option>)}
      </select>
      {id ? <p>{question}</p> : <textarea aria-label="Новый вопрос" placeholder="Например, сравни мои D1 и D10 по теме карьеры"
        maxLength={READING_QUESTION_LIMIT} value={draft} rows={3} disabled={busy} onChange={event => setDraft(event.target.value)} />}
      <div className={styles.line}>
        <p className={styles.meta}>{id ? "Используется сохранённый расчёт." : "Расчёт на момент запуска или на дату в вопросе."}
          {" "}Рассуждение low · до 2 048 токенов на модель.</p>
        <button type="submit" disabled={!question || busy || (!match && runs.length >= limit)}>
          {busy ? "Сравниваем…" : match ? "Открыть без затрат" : "Сравнить · 2 вызова API"}
        </button>
      </div>
      <p className={styles.meta}>Новый запуск расходует баланс OpenAI. Лимит чата сохраняется. Суммы рассчитаны по тарифам API.</p>
    </form>
    {error && <p role="alert">{error}</p>}
    {busy ? <p role="status">Модели работают параллельно. Это может занять около минуты.</p>
      : current && <Pair run={current} />}
    {runs.length > 0 && <section><h2>История за месяц</h2>
      {runs.map(r => <button className={styles.record} key={r.at} type="button" disabled={busy}
        aria-pressed={r.at === selected} onClick={() => setSelected(r.at)}>
        <time dateTime={r.at}>{date(r.at)}</time><span>{r.question}</span>
      </button>)}
    </section>}
  </>;
}
