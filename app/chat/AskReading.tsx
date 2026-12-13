"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isHistoryCursor, isReadingTurn, READING_QUESTION_LIMIT, type ReadingTurn } from "../../lib/chat-thread";
import styles from "./chat.module.css";

const messages: Record<string, string> = {
  sign_in_required: "Your session has expired. Sign in again to ask a question.",
  preview_only: "Personal readings are currently available by invitation.",
  profile_required: "Save your birth profile before asking a question.",
  calculation_required: "Prepare your birth chart before asking a question.",
  preview_limit_reached: "This pilot has reached its reading limit.",
  monthly_limit_reached: "You have used all your requests for this month.",
  rate_limited: "Wait a moment before asking again.",
  in_progress: "Another device is waiting for a reading on this account. Try again in a moment.",
  history_changed: "Your chat has been updated on another device. Review the new messages before sending this question.",
};
const unavailable = "A reading could not be generated. Your question is still here.";

export function AskReading({ initialHistory, initialOlderThan, canAsk, showWorkshopLinks, allowance }: {
  initialHistory: ReadingTurn[]; initialOlderThan: string | null; canAsk: boolean; showWorkshopLinks: boolean;
  allowance?: { remaining: number | null; limit: number; renewsOn: string };
}) {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState(initialHistory);
  const [olderThan, setOlderThan] = useState(initialOlderThan);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const pending = useRef(false);
  const retryId = useRef<string | null>(null);

  function mergeHistory(turns: ReadingTurn[]) {
    setHistory(previous => {
      const byId = new Map([...previous, ...turns].map(turn => [turn.id, turn]));
      return [...byId.values()].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
    });
  }

  async function loadEarlier() {
    if (!olderThan || loadingHistory) return;
    setLoadingHistory(true);
    setHistoryError("");
    try {
      const params = new URLSearchParams({ before: olderThan });
      const response = await fetch(`/api/chat/history?${params}`);
      const page = await response.json();
      if (!response.ok || !Array.isArray(page.history) || !page.history.every(isReadingTurn) ||
          (page.olderThan !== null && !isHistoryCursor(page.olderThan))) {
        setHistoryError(messages[page?.code] || "Earlier readings are temporarily unavailable.");
        return;
      }
      mergeHistory(page.history);
      setOlderThan(page.olderThan);
    } catch {
      setHistoryError("Earlier readings are temporarily unavailable.");
    } finally {
      setLoadingHistory(false);
    }
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = question.trim();
    if (!canAsk || pending.current || loadingHistory || !submitted) return;
    const id = retryId.current ?? crypto.randomUUID();
    retryId.current = id;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/chat/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, question: submitted, previousTurnId: history.at(-1)?.id ?? null }),
      });
      const result = await response.json();
      const received = Array.isArray(result?.history) && result.history.every(isReadingTurn) ? result.history : null;
      if (response.ok && result.code === "answered" && received) {
        mergeHistory(received);
        retryId.current = null;
        setQuestion("");
      } else {
        if (result?.code === "history_changed" && received) {
          setHistory(received);
          setOlderThan(isHistoryCursor(result.olderThan) ? result.olderThan : null);
        }
        setError(messages[result?.code] || unavailable);
      }
    } catch {
      setError(unavailable);
    } finally {
      pending.current = false;
      setBusy(false);
      // Re-read reservations even after a timeout or a replay from another device.
      if (allowance) router.refresh();
    }
  }

  return <div className={styles.reading}>
    {olderThan && <button type="button" onClick={loadEarlier} disabled={busy || loadingHistory}>
      {loadingHistory ? "Loading earlier readings…" : "Show earlier readings"}
    </button>}
    {historyError && <p role="alert">{historyError}</p>}
    {history.length > 0 && <div className={styles.history} role="log" aria-label="Chat history">
      {history.map((turn) => <article aria-label="Personal reading" id={turn.id} key={turn.id}>
        <time dateTime={turn.at}>{turn.at.slice(0, 10)}</time>
        <h3>{turn.question}</h3>
        <p className={styles.answer}>{turn.answer}</p>
        {turn.basis.length > 0 && <details>
          <summary>Calculation basis</summary>
          <ul>{turn.basis.map((fact) => <li key={fact}>{fact}</li>)}</ul>
        </details>}
        {showWorkshopLinks && <p><Link prefetch={false} lang="ru" href={`/ru/astrology/reading/${turn.id}`}>
          Открыть расчёт в мастерской
        </Link></p>}
      </article>)}
    </div>}
    {canAsk && allowance && <p role="status">
      {showWorkshopLinks ? "Owner" : "Free"} · {allowance.remaining === null
        ? "Request count temporarily unavailable"
        : `${allowance.remaining} of ${allowance.limit} requests left`}.
      {" "}Resets <time dateTime={allowance.renewsOn}>{allowance.renewsOn}</time> at 00:00 UTC.
    </p>}
    {canAsk && <form onSubmit={ask} aria-busy={busy}>
      <label htmlFor="reading-question">{history.length ? "Ask a follow-up" : "Ask about your chart"}</label>
      <textarea id="reading-question" rows={3} required maxLength={READING_QUESTION_LIMIT} aria-describedby="reading-data"
        value={question} onChange={(event) => {
          retryId.current = null;
          setQuestion(event.currentTarget.value);
        }} readOnly={busy} />
      <p id="reading-data">OpenAI receives your question, up to three recent question-and-answer pairs, and selected chart facts. Leave personal details out of your messages.</p>
      {allowance?.remaining === 0 && <p>Monthly limit reached. Reload after the reset to ask again.</p>}
      <button type="submit" className={styles.primary} disabled={busy || loadingHistory || !question.trim() || allowance?.remaining === 0}>
        {busy ? "Preparing your reading…" : "Ask JyotishGPT"}
      </button>
    </form>}
    {busy && <p role="status">Preparing your reading. This may take a few seconds.</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
