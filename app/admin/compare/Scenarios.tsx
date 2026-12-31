"use client";

import { useRef, useState } from "react";
import type { ScenarioView } from "../../../lib/owner-scenario-storage";
import { compareQualityPair } from "../../../lib/quality-pair";
import { usageCost } from "../../../lib/reading-usage";
import styles from "./compare.module.css";

const dollars = (nano: number) => "$" + (nano / 1e9).toFixed(9).replace(/0+$/, "").replace(/\.$/, "");
const groupName = (group: string) => {
  if (group.includes("-change-")) return group.startsWith("yogini") ? "Смена Йогини" : "Смена Вимшоттари";
  const names: Record<string, string> = { vimshottari: "Вимшоттари", yogini: "Йогини", aspect: "Аспект",
    transit: "Транзиты на дату", events: "События за период", takeaway: "Итог", nextStep: "Практический шаг" };
  return names[group] ?? group;
};

function Changes({ facts }: { facts: { group: string; text: string }[] }) {
  return facts.filter(f => f.group.includes("-change-")).map(f => {
    const [, pair, interval] = f.text.split(" · ");
    const at = interval?.split(" – ")[0];
    if (!at || !Number.isFinite(Date.parse(at))) return <p key={f.group}>{f.text}</p>;
    return <p key={f.group}><strong>{groupName(f.group)}</strong> · {pair} · <time dateTime={at}>
      {new Date(at).toLocaleString("ru-RU", { timeZone: "UTC", dateStyle: "long", timeStyle: "medium" })} UTC
    </time></p>;
  });
}

function QualityPair({ steps }: Pick<ScenarioView, "steps">) {
  const pair = compareQualityPair(steps);
  if (pair.state === "missing") return <p>Сидней и Дели · для сравнения нужны оба сохранённых ответа №1 и №2 с расчётами.</p>;
  if (pair.state === "unverified") return <p>Сидней и Дели · проверка пары не пройдена. Сверьте вопрос, версии и основания в №1 и №2.</p>;
  const shared = pair.rows.filter(row => row.comparison !== "single");
  const different = shared.filter(row => row.comparison === "different");
  return <article className={styles.card}>
    <h3>Один вопрос о переезде · Сидней и Дели</h3>
    <p>Основания различаются в {different.length} из {shared.length} общих групп. Групп только в одном ответе · {pair.rows.length - shared.length}.</p>
    <p>Фрагменты Дели, совпавшие с текстом Сиднея · {pair.repeats.length}</p>
    <p className={styles.meta}>Ищем совпадения от восьми слов подряд и одинаковые короткие фрагменты целиком. Повтор может быть уместен. Разница в тексте сама по себе не подтверждает точность.</p>
    {pair.repeats.length > 0 && <details><summary>Где повторяются формулировки</summary>
      {pair.repeats.map(match => <p key={match.delhi}>Сидней · {groupName(match.sydney)} / Дели · {groupName(match.delhi)}
        {" "}«<span lang="en">{match.text}</span>»</p>)}
    </details>}
    <details><summary>Сравнить выводы и основания по темам</summary>
      {pair.rows.map(row => <div className={styles.insight} key={row.group}>
        <strong>{groupName(row.group)} · {row.comparison === "same" ? "одинаковые основания" :
          row.comparison === "different" ? "разные основания" : "только в одном ответе"}</strong>
        {([["Сидней", row.sydney], ["Дели", row.delhi]] as const).map(([city, line]) =>
          <p key={city}>{city} · {line ? <span lang="en">{line.meaning}
            <br /><small>{line.facts.join(" • ")}</small></span> : "нет ссылки"}</p>)}
      </div>)}
    </details>
  </article>;
}

export function Scenarios({ quality = false }: { quality?: boolean }) {
  const [data, setData] = useState<ScenarioView>();
  const [reviewed, setReviewed] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function run(scenario: "review" | number) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/admin/compare", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(quality ? { quality: scenario } : { scenario }) });
      const json = await response.json();
      if (!response.ok || !json.series) throw new Error();
      setData(json.series);
      setReviewed(scenario === "review");
      setError(false);
    } catch { setError(true); }
    finally { pending.current = false; setBusy(false); }
  }
  const next = data?.next;
  return <section className={styles.trial} aria-busy={busy}>
    {quality ? <>
      <h2>Astra · контроль обоснований</h2>
      <p>Семь проверок на четырёх вымышленных картах. Отсчёт с 14 апреля 2027 года, 00:00 UTC. Выбор и ответ оплачиваются отдельно в пределах $1,64.</p>
      <p className={styles.meta}>Проверяем наличие тем, соответствие ссылок расчётам и предпосылку вопроса. Смысл трактовки оценивает владелец.</p>
    </> : <>
      <h2>Astra · шесть ситуаций</h2>
      <p>Вымышленная карта Гринвича. Отсчёт с 14 апреля 2027 года, 00:00 UTC. Сначала модель видит только вопрос. Затем она получает расчёты мастерской. Каждый шаг оплачивается один раз. Лимит серии $1,88.</p>
    </>}
    <button type="button" disabled={busy} onClick={() => run("review")}>{quality ? "Открыть проверки бесплатно" : "Посмотреть серию бесплатно"}</button>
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
    {data && quality && !busy && !error && !data.storageIssue && (reviewed ? <QualityPair steps={data.steps} /> :
      <p className={styles.meta}>Чтобы сверить Сидней и Дели, нажмите «Открыть проверки бесплатно».</p>)}
    {data && quality && <div className={styles.cases}>
      {data.steps.map((step, index) => {
        if (index % 2) return null;
        const result = data.steps[index + 1];
        const audit = result?.audit;
        const first = step.usage && usageCost(step.usage), second = result?.usage && usageCost(result.usage);
        const sources = step.catalog?.facts ?? [];
        return <article key={step.id} className={styles.card}>
          <header><h3>№{step.id} · {step.profile}</h3>
            <strong>{first && second ? dollars(first.total + second.total) : first ? "Выбор " + dollars(first.total) : "Расход уточняется"}</strong>
          </header>
          <p lang="en">{step.question}</p>
          <p className={styles.meta}>Выбрано · {[...new Set(sources.map(f => f.group))].map(groupName).join(" · ")}</p>
          {audit && <>
            {audit.issues.length ? <p role="alert">На проверку · {audit.issues.join(" · ")}</p> :
              <p className={styles.pass}>Основания сверены · {audit.covered} из {new Set(sources.map(f => f.group)).size}</p>}
            {audit.premise !== "absent" && <p>Аспект по расчёту · {audit.premise === "supported" ? "есть" : "нет"} · Astra · {audit.verdict === "supported" ? "подтверждает" : audit.verdict === "contradicted" ? "отрицает" : "не указано"}</p>}
            <Changes facts={sources} />
            <p lang="en"><strong>{audit.takeaway}</strong></p>
            <details><summary>Выводы и основания №{step.id}</summary>
              {audit.insights.map((line, i) => <div key={i} lang="en" className={styles.insight}>
                <strong>{line.sources.map(f => f.text).join(" • ") || "Нет подтверждения"}</strong>
                <p>{line.meaning}</p>
              </div>)}
            </details>
            <p><strong>Практический шаг</strong> · <span lang="en">{audit.nextStep}</span></p>
          </>}
          {step.catalog && <details><summary>Расчёты №{step.id} · {sources.length}</summary>
            <p>{step.catalog.version} · {step.catalog.engine}</p>
            <p lang="en">{step.choice?.reason}</p>
            <ul>{sources.map(f => <li key={f.id}>{f.text}</li>)}</ul>
          </details>}
        </article>;
      }).reverse()}
    </div>}
    {!quality && data?.steps.filter(s => s.choice || s.answer || s.state !== "ready").slice().reverse().map((step, i) => {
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
