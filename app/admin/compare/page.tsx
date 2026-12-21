import Link from "next/link";
import { readChatHistory } from "../../../lib/chat-history-storage";
import { validReadingSource } from "../../../lib/chat-reading-source";
import { readComparisons } from "../../../lib/comparison-storage";
import { authProjectId, requireLabOwner } from "../../../lib/lab-auth";
import { accountStorageKey, privateStorageConfigured } from "../../../lib/lab-storage";
import { COMPARISONS_PER_MONTH } from "../../../lib/model-comparison";
import { Lab } from "./Lab";
import styles from "./compare.module.css";
import { Trial } from "./Trial";
import { Scenarios } from "./Scenarios";

export const metadata = { title: "Сравнение моделей · JyotishGPT" };

export default async function ComparisonPage() {
  const owner = await requireLabOwner();
  const key = accountStorageKey(authProjectId(), owner.id);
  const month = new Date().toISOString().slice(0, 7);
  const [runs, history] = privateStorageConfigured() ? await Promise.all([
    readComparisons(key, month).catch(() => null), readChatHistory(key).catch(() => null),
  ]) : [null, null];
  const choices = history?.turns.filter(t => validReadingSource(t.source)).reverse()
    .map(({ id, at, question }) => ({ id, at, question })) ?? [];
  return <main lang="ru" className={styles.page}>
    <nav><Link href="/admin">← Панель владельца</Link><Link href="/admin/usage" prefetch={false}>Расходы OpenAI →</Link></nav>
    <h1>Сравнение моделей</h1>
    <Scenarios quality />
    <Scenarios />
    <Trial />
    <h2>По моей карте</h2>
    <p>GPT-5.4 mini и GPT-6.3 Astra получат одинаковые расчёты вашей карты и один вопрос без предыдущих сообщений. Эти запуски оплачиваются отдельно от тестовой серии.</p>
    {runs ? <Lab initial={runs} choices={choices} limit={COMPARISONS_PER_MONTH} month={month} /> :
      <p role="alert">Сравнения временно недоступны. Попробуйте обновить страницу.</p>}
  </main>;
}
