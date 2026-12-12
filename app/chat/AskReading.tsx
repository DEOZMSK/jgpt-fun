"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { isReadingTurn, READING_QUESTION_LIMIT, type ReadingTurn } from "../../lib/chat-thread";
import styles from "./chat.module.css";

const messages: Record<string, string> = {
  sign_in_required: "Your session has expired. Sign in again to ask a question.",
  preview_only: "Personal readings are currently available by invitation.",
  profile_required: "Save your birth profile before asking a question.",
  calculation_required: "Prepare your birth chart before asking a question.",
  preview_limit_reached: "This pilot has reached its reading limit.",
  rate_limited: "Wait a moment before asking again.",
  in_progress: "Another device is waiting for a reading on this account. Try again in a moment.",
  history_changed: "Your chat has been updated on another device. Review the new messages before sending this question.",
};
const unavailable = "A reading could not be generated. Your question is still here.";

export function AskReading({ initialHistory, canAsk, showWorkshopLinks }: {
  initialHistory: ReadingTurn[]; canAsk: boolean; showWorkshopLinks: boolean;
}) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState(initialHistory);
  const pending = useRef(false);
  const retryId = useRef<string | null>(null);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = question.trim();
    if (!canAsk || pending.current || !submitted) return;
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
        setHistory(received);
        retryId.current = null;
        setQuestion("");
      } else {
        if (result?.code === "history_changed" && received) setHistory(received);
        setError(messages[result?.code] || unavailable);
      }
    } catch {
      setError(unavailable);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className={styles.reading}>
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
    {canAsk && <form onSubmit={ask} aria-busy={busy}>
      <label htmlFor="reading-question">{history.length ? "Ask a follow-up" : "Ask about your chart"}</label>
      <textarea id="reading-question" rows={3} required maxLength={READING_QUESTION_LIMIT} aria-describedby="reading-data"
        value={question} onChange={(event) => {
          retryId.current = null;
          setQuestion(event.currentTarget.value);
        }} readOnly={busy} />
      <p id="reading-data">OpenAI receives your question, up to three recent question-and-answer pairs, and selected chart facts. Leave personal details out of your messages.</p>
      <button type="submit" className={styles.primary} disabled={busy || !question.trim()}>
        {busy ? "Preparing your reading…" : "Ask JyotishGPT"}
      </button>
    </form>}
    {busy && <p role="status">Preparing your reading. This may take a few seconds.</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
