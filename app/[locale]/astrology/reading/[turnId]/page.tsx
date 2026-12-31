import Link from "next/link";
import { notFound } from "next/navigation";
import { ChartFactsTable } from "../../../../en/astrology/ChartFactsTable";
import styles from "../../../../en/astrology/workspace.module.css";
import reading from "./reading.module.css";
import { SIGNS } from "../../../../../lib/astrology/contracts";
import { DASHA_LEVELS } from "../../../../../lib/astrology/dasha";
import { astrologyName, type AstrologyLocale } from "../../../../../lib/astrology/workspace-copy";
import { readChatTurn } from "../../../../../lib/chat-history-storage";
import { readingAudit } from "../../../../../lib/chat-reading-audit";
import { readChatReading } from "../../../../../lib/chat-reading-storage";
import type { ReadingTransit } from "../../../../../lib/chat-reading-source";
import { isReadingTurnId, type StoredReadingTurn } from "../../../../../lib/chat-thread";
import { authProjectId, requireLabOwner } from "../../../../../lib/lab-auth";
import { accountStorageKey } from "../../../../../lib/lab-storage";
import { topicCharts, type ReadingTopic } from "../../../../../lib/owner-selection";
import { reviewCoverage } from "../../../../../lib/reading-factors";

export const dynamic = "force-dynamic";

const displayUtc = (iso: string) => iso.replace("T", " ").slice(0, -1);
const utc = (iso: string) => <time dateTime={iso}>{displayUtc(iso)}</time>;

type Audit = Extract<NonNullable<ReturnType<typeof readingAudit>>, { format: 2 }>;

function FactorReview({ audit, locale }: { audit: Audit; locale: AstrologyLocale }) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  if (!audit.selection?.factorMethod || !audit.claims) return null;
  const review = reviewCoverage(audit, audit.claims);
  if (!review) return <p>{t("Clarification requested. There are no claims to review.",
    "Запрошено уточнение. Тезисов для сверки нет.")}</p>;
  const { roles, repeated, dignities, periods, contrasts, uncited, missingTime, needsMoreThanFour } = review;
  const oneSided = contrasts.some(c => c.points.some(p => p.missing.length));
  if (!roles.length && !repeated.length && !dignities.length && !periods.length && !uncited.length && !missingTime) return null;
  const n = (value: string) => astrologyName(value, locale);
  return <details className={reading.factors}>
    <summary>{t("Shared sources and differences", "Общие основания и различия")}
      {!!contrasts.length && <> · {t("Mixed indications", "Разнонаправленные показатели")} — {contrasts.map(c => n(c.name)).join(", ")}</>}
      {oneSided && <> · {t("One side uncited", "Есть встречные строки без ссылки")}</>}
      {missingTime && <> · {t("Timing uncited", "Нет ссылки на срок")}</>}
    </summary>
    <p>{t("This check uses the saved tables. A repeated source adds context, never a vote for an outcome.",
      "Сверка по сохранённым таблицам. Повтор одного источника уточняет контекст, но не делает вывод надёжнее.")}</p>
    {(contrasts.length > 0 || uncited.length > 0 || missingTime) && <>
      <h3>{t("What the answer cites", "Что учтено в ссылках")}</h3>
      {missingTime && <p>{t("No period or transit is cited. Check any advice about timing.",
        "Нет ссылки на период или транзит. Проверьте, есть ли в тексте вывод о сроках.")}</p>}
      {!!uncited.length && <p>{t("Selected topic charts without a citation", "Тематические карты без ссылки")} — {uncited.join(", ")}.</p>}
      {needsMoreThanFour && <p>{t("A short answer has four distinct references at most. Narrow the question to review every subject and its timing.",
        "В коротком ответе до четырёх разных ссылок. Чтобы проверить все темы и срок, разделите вопрос.")}</p>}
      {contrasts.map(c => <div key={c.name}>
        <b>{n(c.name)}</b>
        {!c.points.length && <> · {t("Neither side is cited", "Нет ссылок ни на одну сторону")}</>}
        {c.points.map(p => <div key={p.number}>
          {t("Point", "Тезис")} {p.number} · {p.together ? t("Both sides cited", "Есть ссылки на обе стороны")
            : p.elsewhere.length ? t("Other side in point ", "Встречная сторона в тезисе ") + p.elsewhere.join(", ")
            : t("Uncited counterpoint", "Встречное положение без ссылки")}
          {p.missing.map(r => <span key={r.id}> · <a href={`#fact-${r.id}`}>{r.varga} · {n(SIGNS[r.sign])}</a></span>)}
        </div>)}
      </div>)}
      <p>{t("Check the wording separately. A narrow observation can use one side. A broad conclusion needs the trade-off explained.",
        "Сверьте смысл вручную. Для узкого наблюдения может хватить одной стороны. В общем выводе важно объяснить расхождение.")}</p>
    </>}
    {!!repeated.length && <>
      <h3>{t("Related citations in the answer", "Связанные ссылки в ответе")}</h3>
      <ul>{repeated.map(rows => <li key={rows[0].id}>
        {rows.map(({ id, label, claims }) => <div key={id}>
          {t("Point", "Тезис")} {claims.join(", ")} · <a href={`#fact-${id}`}>{label}</a>
        </div>)}
      </li>)}</ul>
    </>}
    {!!roles.length && <>
      <h3>{t("One planet, several D1 roles", "Одна планета в нескольких ролях D1")}</h3>
      <ul>{roles.map(r => <li key={r.id}><a href={`#fact-${r.id}`}>{n(r.name)}</a>
        {" · "}{[...r.houses.map(h => t("Ruler of house ", "Управитель дома ") + h), ...r.karakas].join(" · ")}</li>)}</ul>
    </>}
    {!!dignities.length && <>
      <h3>{t("Sign dignity across selected charts", "Положения в знаках по выбранным картам")}</h3>
      <p>{t("Only own signs, exaltations and falls are compared. A contrast between subjects is not a prediction.",
        "Сопоставлены только свой знак, экзальтация и падение. Различия по темам сами по себе не предсказывают исход.")}</p>
      <ul>{dignities.map(d => <li key={d.name}>
        <b>{n(d.name)}</b> · {d.mixed ? t("Mixed", "Разные направления") : t("Same direction", "Одно направление")}
        {d.rows.map(r => <div key={r.id}>
          <a href={`#fact-${r.id}`}>{r.varga} · {n(SIGNS[r.sign])}</a>
          {" · "}{[r.own && t("own sign", "свой знак"), r.exalted && t("exaltation", "экзальтация"),
            r.debilitated && t("fall", "падение")].filter(Boolean).join(", ")}
        </div>)}
      </li>)}</ul>
    </>}
    {!!periods.length && <>
      <h3>{t("Period rulers at the same instant", "Управители периодов на один момент")}</h3>
      <p>{t("Compare matching levels. Different rulers do not imply opposite outcomes.",
        "Сравниваются одинаковые уровни. Из различия управителей не следует противоположный прогноз.")}</p>
      <ul>{periods.map(p => <li key={p.level}><b>{n(p.level)}</b> · {p.same ? t("Same ruler", "Один управитель") : t("Different rulers", "Разные управители")}
        <div><a href={`#fact-${p.vim.id}`}>{t("Vimshottari", "Вимшоттари")} · {n(p.vim.lord)}</a>
          {" / "}<a href={`#fact-${p.yog.id}`}>{t("Yogini", "Йогини")} · {n(p.yog.lord)}</a></div>
      </li>)}</ul>
    </>}
    <small>{t("The role and dignity comparisons are for owner review only. The model only sees group labels alongside the supplied rows.",
      "Сверка ролей и положений доступна только владельцу. К строкам для модели добавлены только метки общих оснований.")}</small>
    <div><code>{audit.selection.factorMethod}</code></div>
  </details>;
}

function ToolSelection({ audit, locale }: { audit: Audit; locale: AstrologyLocale }) {
  const pick = audit.selection;
  if (!pick) return null;
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const names: Record<ReadingTopic, string> = {
    work: t("Career", "Работа"), home: t("Home and relocation", "Жильё и переезд"),
    money: t("Money", "Деньги"), partner: t("Relationship", "Отношения"),
    children: t("Children", "Дети"), education: t("Education", "Образование"), self: t("Self", "Самопознание"),
  };
  const cited = audit.claims?.flatMap(c => c.sources.map(s => s.id)) ?? [];
  const entries = audit.charts.map(({ varga }) => {
    const reason = pick.topics.filter(topic => topicCharts[topic] === varga).map(topic => names[topic]);
    const fallback = varga === "D1" ? t("Birth chart", "Натальная карта") : t("Explicit request", "По запросу");
    return { tool: String(varga), reason: reason.join(", ") || fallback, used: cited.some(id => id.startsWith(varga + "-")) };
  });
  for (const d of audit.dashas) entries.push({
    tool: d.system === "yogini" ? t("Yogini", "Йогини") : t("Vimshottari", "Вимшоттари"),
    reason: t("Active periods", "Действующие периоды"), used: cited.some(id => id.startsWith(d.system + "-")),
  });
  if (audit.transit) entries.push({
    tool: audit.transit.kind === "sade-sati" ? t("Sade Sati", "Саде-Сати") : t("Transits", "Транзиты"),
    reason: audit.transit.kind === "moment" ? t("Single instant", "Один момент") : t("Event window", "Интервал событий"),
    used: cited.some(id => /^(transit-|sade-sati-)/u.test(id)),
  });
  const n = (value: string) => astrologyName(value, locale);
  const uncertain = t("Undetermined", "Неоднозначно");
  return <section>
    <h2>{t("How the tools were selected", "Как выбраны расчёты")}</h2>
    {pick.origin === "follow-up" && <p>{t("This continues the previous question.", "Продолжение предыдущего вопроса.")}</p>}
    {pick.origin === "named" && <p>{t("Your requested divisions took priority.", "Выбранные вручную варги имеют приоритет.")}</p>}
    {pick.timing === "moment" && <p>{t("Timing was requested. The periods and positions describe one instant.",
      "В вопросе указан срок. Периоды и положения проверены на один момент.")}</p>}
    <ul className={reading.tools}>{entries.map(item => <li key={item.tool}>
      <span><b>{item.tool}</b> · {item.reason}</span>
      <small>{item.used ? t("Cited", "Есть ссылка") : t("Supplied, not cited", "Передано без ссылки")}</small>
    </li>)}</ul>
    {(pick.houses.length > 0 || pick.roles.length > 0) && <details>
      <summary>{t("Additional D1 checks for the owner", "Дополнительная сверка D1 для владельца")}</summary>
      <p>{t("These workshop results were not sent to the model.", "Эти результаты мастерской не передавались модели.")}</p>
      <ul>{pick.houses.map(h => <li key={h.house}>
        {t("House", "Дом")} {h.house} · <a href={`#fact-D1-${h.lord}`}>{n(h.lord)}</a>
        {" · A"}{h.house}{h.house === 12 ? " (UL)" : ""} · {h.projection === null ? uncertain : n(SIGNS[h.projection])}
      </li>)}
      {pick.roles.map(r => <li key={r.role}>{r.role} · {r.planet ? <a href={`#fact-D1-${r.planet}`}>{n(r.planet)}</a> : uncertain}</li>)}</ul>
      <code>{Object.values(pick.methods).join(" · ")}</code>
    </details>}
  </section>;
}

function PeriodTable({ periods, locale, title, system }: {
  system?: string;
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
      <tbody>{periods.map(({ id, lord, start, end }) => <tr key={`${id ?? lord}/${start}`} id={system && `fact-${system}-${id}`}>
        <th scope="row">{id ? `${astrologyName(id, locale)} · ` : ""}{astrologyName(lord, locale)}</th>
        <td><time dateTime={start}>{displayUtc(start)}</time></td>
        <td><time dateTime={end}>{displayUtc(end)}</time></td>
      </tr>)}</tbody>
    </table>
  </div>;
}

function TransitAudit({ transit, locale }: { transit: ReadingTransit; locale: AstrologyLocale }) {
  const t = (en: string, ru: string) => locale === "ru" ? ru : en;
  const n = (name: string) => astrologyName(name, locale);
  const sign = (index: number) => n(SIGNS[index]);
  const metadata = <p><code>{transit.method}</code> · {transit.version} · Swiss Ephemeris {transit.engineVersion}
    {"nodes" in transit && <> · {transit.nodes === "true" ? t("True nodes", "Истинные узлы") : t("Mean nodes", "Средние узлы")}</>}</p>;
  if (transit.kind === "moment") return <section>
    <h2>{t("Transit positions", "Положения транзитов")}</h2>
    <p>{utc(transit.at)} UTC · Lahiri</p>{metadata}
    <div className={styles.tableScroll}><table>
      <thead><tr><th>{t("Planet", "Планета")}</th><th>{t("Sign", "Знак")}</th><th>{t("Degree", "Градус")}</th>
        <th>{t("Motion", "Движение")}</th><th>{t("House from natal Lagna", "Дом от натальной лагны")}</th>
        <th>{t("House from natal Moon", "Дом от натальной Луны")}</th></tr></thead>
      <tbody>{transit.positions.map(p => <tr key={p.planet} id={`fact-transit-${p.planet}`}><th scope="row">{n(p.planet)}</th>
        <td>{sign(p.sign)}</td><td title={String(p.degree)}>{p.degree.toFixed(8)}°</td>
        <td>{p.retrograde ? t("Retrograde", "Ретроградное") : t("Direct", "Прямое")}</td>
        <td>{p.fromLagna}</td><td>{p.fromMoon}</td></tr>)}</tbody>
    </table></div>
  </section>;
  const range = <p>{utc(transit.start)} – {utc(transit.end)} UTC</p>;
  if (transit.kind === "year") return <section>
    <h2>{t("Transit events", "Транзитные события")} · {transit.month ?? transit.year}</h2>
    {range}{metadata}
    <p>{transit.planets.map(n).join(", ")} · {transit.events.length} / {transit.matched}</p>
    <div className={styles.tableScroll}><table>
      <thead><tr><th>{t("Planet", "Планета")}</th><th>{t("Event", "Событие")}</th><th>UTC</th>
        <th>{t("Signs", "Знаки")}</th><th>{t("Motion after event", "Движение после события")}</th></tr></thead>
      <tbody>{transit.events.map((e, i) => <tr key={i} id={`fact-transit-event-${i + 1}`}><th scope="row">{n(e.planet)}</th>
        <td>{e.kind === "ingress" ? t("Ingress", "Переход в знак") : t("Station", "Станция")}</td>
        <td>{utc(e.at)}</td><td>{sign(e.fromSign)} → {sign(e.toSign)}</td>
        <td>{e.direction === "direct" ? t("Direct", "Прямое") : t("Retrograde", "Ретроградное")}</td></tr>)}</tbody>
    </table></div>
  </section>;
  return <section>
    <h2>{t("Sade Sati", "Саде-Сати")}</h2>{range}{metadata}
    <div className={styles.tableScroll}><table>
      <thead><tr><th>{t("Saturn house from Moon", "Дом Сатурна от Луны")}</th><th>{t("Sign", "Знак")}</th>
        <th>{t("Start (UTC)", "Начало (UTC)")}</th><th>{t("End (UTC)", "Конец (UTC)")}</th></tr></thead>
      <tbody>{transit.intervals.map((i, index) => <tr key={i.start} id={`fact-sade-sati-${index + 1}`}><th scope="row">{i.phase}</th><td>{sign(i.sign)}</td>
        <td>{utc(i.start)}{i.clippedStart && <> · {t("range start", "граница диапазона")}</>}</td>
        <td>{utc(i.end)}{i.clippedEnd && <> · {t("range end", "граница диапазона")}</>}</td></tr>)}</tbody>
    </table></div>
  </section>;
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
      const chart = await readChatReading(key, turn.chartKey, turn.source && "format" in turn.source ? 2 : 1);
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
        <Link href={`/chat?turn=${turnId}#${turnId}`}>{t("Back to the answer", "К ответу в чате")}</Link>
      </nav>
      <div className={`${styles.referenceContent} ${reading.audit}`}>
        <h1>{t("Calculation used in the answer", "Расчёт, использованный в ответе")}</h1>
        {turn && <>
          <p>{turn.question}</p>
          {audit?.format === 2 && audit.claims?.length ? <section>
            <h2>{t("Answer and calculation sources", "Ответ и основания каждого тезиса")}</h2>
            <p>{t("Saved calculation", "Сохранённый расчёт")} · {utc(audit.asOf)} UTC</p>
            <p>{t("Follow a link to the exact row. The links verify the inputs. The interpretation still needs review.",
              "По ссылке откроется строка расчёта. Система сверяет исходные данные. Смысл трактовки нужно оценить отдельно.")}</p>
            <ol className={reading.claims}>
              {audit.claims.map(({ text, sources }, i) => <li key={i}>
                <p>{text}</p>
                {sources.map(({ id, label }) => <a key={id} href={`#fact-${id}`}>{label}</a>)}
              </li>)}
            </ol>
          </section> : audit && <section>
            <h2>{t("Saved answer", "Сохранённый ответ")}</h2>
            <p className={reading.original}>{turn.answer}</p>
            <p>{turn.trace ? t("Clarification only. No interpretation was made.", "Только запрос уточнения, без трактовки.")
              : t("No individual claim links were recorded.", "Связи отдельных тезисов с расчётами не записаны.")}</p>
          </section>}
          {audit && !turn.trace && turn.basis.length > 0 && <section aria-label={t("References in the answer", "Ссылки из ответа")}>
            <h2>{t("References in the answer", "Ссылки из ответа")}</h2>
            <ul>{turn.basis.map((fact, index) => <li key={index}>{fact}</li>)}</ul>
          </section>}
        </>}
        {unavailable && <p role="status">{t("The saved calculation is temporarily unavailable.", "Сохранённый расчёт временно недоступен.")}</p>}
        {!unavailable && !audit && <p role="status">{t("The saved calculation for this answer could not be verified.", "Сохранённый расчёт для этого ответа не удалось подтвердить.")}</p>}
        {audit?.format === 2 && <>
          <ToolSelection audit={audit} locale={locale} />
          <FactorReview audit={audit} locale={locale} />
          <p><code>{audit.version}</code> · Swiss Ephemeris {audit.engineVersion}</p>
          {audit.notices.length > 0 && <ul>{audit.notices.map(notice => <li key={notice}>{notice}</li>)}</ul>}
          {audit.charts.map(({ varga, rows }) => <section key={varga} aria-label={varga}>
            <h2>{varga}</h2><ChartFactsTable facts={rows} locale={locale} natal={varga === "D1"} anchorPrefix={`fact-${varga}-`} />
          </section>)}
          {audit.dashas.map(dasha => {
            const title = dasha.system === "vimshottari" ? t("Vimshottari", "Вимшоттари") : t("Yogini", "Йогини");
            return <section key={dasha.system} aria-label={title}>
              <h2>{title}</h2>
              <p><code>{dasha.method}</code> · {utc(dasha.at)} UTC</p>
              {dasha.periods.length > 0 ? <PeriodTable system={dasha.system}
                periods={dasha.periods.map(p => ({ ...p, id: DASHA_LEVELS[p.level] }))}
                title={t("Active periods supplied to chat", "Действующие периоды, переданные чату")} locale={locale} />
                : <p>{t("No active period is available for this instant.", "На этот момент действующий период отсутствует в расчёте.")}</p>}
              <details><summary>{t("Saved major periods", "Сохранённая шкала основных периодов")}</summary>
                <PeriodTable periods={dasha.timeline} title={title} locale={locale} />
              </details>
            </section>;
          })}
          {audit.transit && <TransitAudit transit={audit.transit} locale={locale} />}
        </>}
        {audit?.format === 1 && <>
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
