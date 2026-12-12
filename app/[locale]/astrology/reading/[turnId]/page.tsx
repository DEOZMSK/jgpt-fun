import Link from "next/link";
import { notFound } from "next/navigation";
import { ChartFactsTable } from "../../../../en/astrology/ChartFactsTable";
import styles from "../../../../en/astrology/workspace.module.css";
import { astrologyName, type AstrologyLocale } from "../../../../../lib/astrology/workspace-copy";
import { readChatTurn } from "../../../../../lib/chat-history-storage";
import { readingAudit } from "../../../../../lib/chat-reading-audit";
import { readChatReading } from "../../../../../lib/chat-reading-storage";
import { isReadingTurnId, type StoredReadingTurn } from "../../../../../lib/chat-thread";
import { authProjectId, requireLabOwner } from "../../../../../lib/lab-auth";
import { accountStorageKey } from "../../../../../lib/lab-storage";

export const dynamic = "force-dynamic";

const displayUtc = (iso: string) => iso.replace("T", " ").slice(0, -1);

function PeriodTable({ periods, locale, title }: {
  periods: readonly { id?: string; lord: string; start: string; end: string }[];
  locale: AstrologyLocale;
  title: string;
}) {
  const ru = locale === "ru";
  return <div className={styles.tableScroll}>
    <table>
      <caption>{title} · UTC</caption>
      <thead><tr><th scope="col">{ru ? "Период" : "Period"}</th>
        <th scope="col">{ru ? "Начало" : "Start"}</th><th scope="col">{ru ? "Конец" : "End"}</th></tr></thead>
      <tbody>{periods.map(({ id, lord, start, end }) => <tr key={`${id ?? lord}/${start}`}>
        <th scope="row">{id ? `${astrologyName(id, locale)} · ` : ""}{astrologyName(lord, locale)}</th>
        <td><time dateTime={start}>{displayUtc(start)}</time></td>
        <td><time dateTime={end}>{displayUtc(end)}</time></td>
      </tr>)}</tbody>
    </table>
  </div>;
}

export default async function ReadingCalculationPage({ params }: { params: Promise<{ locale: string; turnId: string }> }) {
  const owner = await requireLabOwner();
  const { locale, turnId } = await params;
  if ((locale !== "ru" && locale !== "en") || !isReadingTurnId(turnId)) notFound();
  const key = accountStorageKey(authProjectId(), owner.id);
  let turn: StoredReadingTurn | null = null;
  let audit: ReturnType<typeof readingAudit> = null;
  let unavailable = false;
  try {
    turn = await readChatTurn(key, turnId);
    if (turn) {
      const chart = await readChatReading(key, turn.chartKey);
      audit = chart ? readingAudit(turn, chart) : null;
    }
  } catch { unavailable = true; }
  if (!turn && !unavailable) notFound();

  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const currentPeriods = t("Vimshottari periods used for the answer", "Периоды Вимшоттари в ответе");
  return <main className={styles.workspace} lang={locale}>
    <div className={styles.referenceShell}>
      <nav className={styles.breadcrumbs} aria-label={t("Navigation", "Навигация")}>
        <Link href={`/${locale}/astrology/home`}>{t("Workshop", "Мастерская")}</Link>
        <span aria-hidden="true">›</span>
        <Link href={`/chat#${turnId}`}>{t("Back to the answer", "К ответу в чате")}</Link>
      </nav>
      <div className={styles.referenceContent}>
        <h1>{t("Calculation used in the answer", "Расчёт, использованный в ответе")}</h1>
        {turn && <>
          <p>{turn.question}</p>
          {turn.basis.length > 0 && <section aria-label={t("References in the answer", "Ссылки из ответа")}>
            <h2>{t("References in the answer", "Ссылки из ответа")}</h2>
            <ul>{turn.basis.map((fact, index) => <li key={index}>{fact}</li>)}</ul>
          </section>}
        </>}
        {unavailable && <p role="status">{t("The saved calculation is temporarily unavailable.", "Сохранённый расчёт временно недоступен.")}</p>}
        {!unavailable && !audit && <p role="status">{t("The saved calculation for this answer could not be verified.", "Сохранённый расчёт для этого ответа не удалось подтвердить.")}</p>}
        {audit && <>
          <p><code>{audit.version}</code> · Swiss Ephemeris {audit.engineVersion}</p>
          <section aria-label="D1"><h2>D1 · {t("Rashi", "Раши")}</h2>
            <ChartFactsTable facts={audit.natal} locale={locale} natal />
          </section>
          <section aria-label="D9"><h2>D9 · {t("Navamsha", "Навамша")}</h2>
            <ChartFactsTable facts={audit.navamsha} locale={locale} natal={false} />
          </section>
          <section aria-label={currentPeriods}>
            <h2>{currentPeriods}</h2>
            <p><code>{audit.vimshottariMethod}</code></p>
            {audit.source ? <>
              <p>{t("Periods selected at", "Момент выбора периодов")} <time dateTime={audit.source.asOf}>{displayUtc(audit.source.asOf)}</time> UTC.</p>
              {audit.source.periods.length > 0
                ? <PeriodTable periods={audit.source.periods} locale={locale} title={currentPeriods} />
                : <p>{t("No active period was available at that time.", "На этот момент действующий период отсутствовал в расчёте.")}</p>}
            </> : <p>{t("This earlier answer kept its chart and Vimshottari timeline. The exact instant used to pick the active periods was not recorded.", "Для этого раннего ответа сохранены карта и шкала Вимшоттари. Точный момент выбора действующих периодов не записан.")}</p>}
            <details open={!audit.source}>
              <summary>{t("Saved Mahadasha timeline", "Сохранённая шкала махадаш")}</summary>
              <PeriodTable periods={audit.mahadashas} locale={locale} title={t("Mahadasha timeline", "Шкала махадаш")} />
            </details>
          </section>
        </>}
      </div>
    </div>
  </main>;
}
