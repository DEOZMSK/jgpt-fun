import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLabOwner } from "../../../lib/lab-auth";
import { privateStorageConfigured } from "../../../lib/lab-storage";
import { usageCost, usageSummary, type UsageEntry } from "../../../lib/reading-usage";
import { readUsageMonth } from "../../../lib/reading-usage-storage";
import styles from "./usage.module.css";

export const metadata = { title: "Расходы OpenAI · JyotishGPT" };

const dollars = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 5, maximumFractionDigits: 9 });
const numbers = new Intl.NumberFormat("ru-RU");
const dates = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" });

function usd(nanos: number | null) {
  return nanos === null ? "—" : "$" + dollars.format(nanos / 1e9);
}

function UsageRow({ entry }: { entry: UsageEntry }) {
  const cost = usageCost(entry);
  const { tokens, ownerTurn } = entry;
  return <details className={styles.row}>
    <summary>
      <time dateTime={entry.at}>{entry.at.slice(8, 10)}.{entry.at.slice(5, 7)} · {entry.at.slice(11, 19)}</time>
      <span>{entry.comparison ? "Сравнение" : entry.owner ? "Владелец" : "Клиент"}{!entry.saved && " · без ответа"}</span>
      <span className={styles.model}>{entry.model === "unknown" ? "Модель неизвестна" : entry.model}</span>
      <strong>{cost ? usd(cost.total) : "Нет оценки"}</strong>
    </summary>
    <div className={styles.breakdown}>
      {tokens ? <table>
        <thead><tr><th>Тип</th><th>Токены</th><th>Стоимость</th></tr></thead>
        <tbody>
          <tr><td>Вход без кэша</td><td>{numbers.format(tokens.input - tokens.cached - (tokens.write30 ?? 0) - (tokens.write12 ?? 0))}</td><td>{usd(cost?.input ?? null)}</td></tr>
          {!!(tokens.write30 || tokens.write12) && <tr><td>Запись кэша</td><td>{numbers.format((tokens.write30 ?? 0) + (tokens.write12 ?? 0))}</td><td>{usd(cost?.writes ?? null)}</td></tr>}
          <tr><td>Из кэша</td><td>{numbers.format(tokens.cached)}</td><td>{usd(cost?.cached ?? null)}</td></tr>
          <tr><td>Выход</td><td>{numbers.format(tokens.output)}</td><td>{usd(cost?.output ?? null)}</td></tr>
        </tbody>
      </table> : <p>Полные данные о токенах не получены.</p>}
      {tokens && !cost && <p>Для этой модели или тарифа нет подтверждённой цены.</p>}
      <p>{entry.saved ? "Ответ сохранён" : "Ответ не сохранён. Запрос мог быть оплачен."}
        {entry.tier !== "unknown" && ` · Тариф ${entry.tier}`}</p>
      {ownerTurn && <Link href={`/chat?turn=${ownerTurn}#${ownerTurn}`} prefetch={false}>Открыть мой ответ →</Link>}
    </div>
  </details>;
}

function Report({ entries }: { entries: UsageEntry[] }) {
  const stats = usageSummary(entries);
  if (!entries.length) return <section className={styles.empty}>
    <h2>За этот месяц записей пока нет</h2>
    <p>Здесь появятся новые обращения к OpenAI. Старые ответы без данных о токенах в отчёт не входят.</p>
    <Link href="/chat">Открыть чат →</Link>
  </section>;
  return <>
    <dl className={styles.metrics}>
      <div><dt>Расходы за месяц</dt><dd>{usd(stats.total)}</dd></div>
      <div><dt>В среднем за ответ</dt><dd>{usd(stats.average)}</dd></div>
      <div><dt>Сохранено ответов</dt><dd>{stats.saved} из {entries.length}</dd></div>
    </dl>
    {stats.unknown > 0 && <p role="status">Без оценки стоимости — {stats.unknown}. Эти запросы исключены из сумм и среднего.</p>}
    <section>
      <h2>Запросы</h2>
      <p>Время по UTC. Раскройте строку, чтобы увидеть разбивку по токенам.</p>
      {entries.map((entry, i) => <UsageRow key={entry.at + i} entry={entry} />)}
    </section>
  </>;
}

export default async function UsagePage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  await requireLabOwner();
  const now = new Date();
  const months = Array.from({ length: 13 }, (_, i) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)));
  const keys = months.map(d => d.toISOString().slice(0, 7));
  const { month = keys[0] } = await searchParams;
  if (typeof month !== "string" || !keys.includes(month)) notFound();
  const index = keys.indexOf(month);
  const entries = privateStorageConfigured() ? await readUsageMonth(month).catch(() => null) : null;
  return <main lang="ru" className={styles.page}>
    <Link href="/admin">← Панель владельца</Link>
    <p><Link href="/admin/compare" prefetch={false}>Сравнение моделей →</Link></p>
    <header>
      <h1>Расходы OpenAI</h1>
      <nav aria-label="Месяц отчёта">
        {index < keys.length - 1 && <Link href={`?month=${keys[index + 1]}`} prefetch={false} aria-label="Предыдущий месяц">←</Link>}
        <strong>{dates.format(months[index])}</strong>
        {index > 0 && <Link href={`?month=${keys[index - 1]}`} prefetch={false} aria-label="Следующий месяц">→</Link>}
      </nav>
    </header>
    {entries ? <Report entries={entries} /> : <p role="alert">Не удалось загрузить расходы. Обновите страницу позже.</p>}
    <aside>
      <h2>Как считается стоимость</h2>
      <p>Оценка в долларах по токенам из ответа API. В сумму входят и неудачные попытки с известной стоимостью.
        Среднее учитывает только сохранённые ответы с известной стоимостью.</p>
      <p><a href="https://developers.openai.com/api/docs/models/gpt-5.4-mini">GPT-5.4 mini</a> за миллион токенов
        по стандартному тарифу — $0,75 за вход, $0,075 за чтение из кэша и $4,50 за выход.</p>
      <p><a href="https://developers.openai.com/api/docs/models/gpt-6.3-astra">GPT-6.3 Astra</a> за миллион токенов
        — $8 за вход, $0,40 за чтение из кэша, $10 за запись на 30 минут или $20 на 12 часов, $40 за выход.
        В расходы входят оба вызова каждого сравнения.</p>
      <p>Итоговый счёт OpenAI может отличаться из-за скидок и налогов. Расходы на хостинг не включены.
        Данные хранятся до 365 дней. Учитываются только запросы с момента запуска статистики.</p>
    </aside>
  </main>;
}
