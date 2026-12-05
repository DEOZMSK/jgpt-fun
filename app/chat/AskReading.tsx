"use client";

import { useRef, useState, type FormEvent } from "react";
import styles from "./chat.module.css";

const messages: Record<string, string> = {
  sign_in_required: "Your session has expired. Sign in again to ask a question.",
  preview_only: "Personal readings are in a closed preview.",
  profile_required: "Save your birth profile before asking a question.",
  calculation_required: "Prepare your birth chart before asking a question.",
  preview_limit_reached: "This preview has reached its reading limit.",
  rate_limited: "Wait a moment before asking again.",
};
const unavailable = "A reading could not be generated. Your question is still here.";

export function AskReading() {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState<{ question: string; answer: string; basis: string[] } | null>(null);
  const pending = useRef(false);

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = question.trim();
    if (pending.current || !submitted) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/chat/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: submitted }),
      });
      const result = await response.json();
      if (response.ok && result.code === "answered") {
        setReading({ question: submitted, answer: result.answer, basis: result.basis });
        setQuestion("");
      } else {
        setError(messages[result.code] || unavailable);
      }
    } catch {
      setError(unavailable);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className={styles.reading}>
    {reading && <article aria-label="Personal reading" aria-live="polite">
      <h3>{reading.question}</h3>
      <p className={styles.answer}>{reading.answer}</p>
      {reading.basis.length > 0 && <details>
        <summary>Calculation basis</summary>
        <ul>{reading.basis.map((fact) => <li key={fact}>{fact}</li>)}</ul>
      </details>}
    </article>}
    <form onSubmit={ask} aria-busy={busy}>
      <label htmlFor="reading-question">Ask about your chart</label>
      <textarea id="reading-question" rows={3} required maxLength={500} aria-describedby="reading-data"
        value={question} onChange={(event) => setQuestion(event.currentTarget.value)} readOnly={busy} />
      <p id="reading-data">OpenAI receives your question and selected chart facts. Leave personal details out of your question.</p>
      <button type="submit" className={styles.primary} disabled={busy || !question.trim()}>
        {busy ? "Preparing your reading…" : "Ask JyotishGPT"}
      </button>
    </form>
    {busy && <p role="status">Preparing your reading. This may take a few seconds.</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
