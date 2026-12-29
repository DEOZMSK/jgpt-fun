"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { selectionMessage } from "../../lib/owner-selection";
import { isHistoryCursor, isReadingTurn, READING_QUESTION_LIMIT, type ReadingTurn } from "../../lib/chat-thread";
import { readReading, readingStreamType, type ReadingProgress } from "../../lib/reading-progress";
import { ChatHeader } from "./ChatHeader";
import { Orbit, BasisIcon } from "./Orbit";
import { ReadingText } from "./ReadingText";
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

export function AskReading({ account, children, initialHistory, initialOlderThan, canAsk, showWorkshopLinks, allowance }: {
  account: ReactNode; children: ReactNode;
  initialHistory: ReadingTurn[]; initialOlderThan: string | null; canAsk: boolean; showWorkshopLinks: boolean;
  allowance?: { remaining: number | null; limit: number; renewsOn: string };
}) {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState(initialHistory);
  const [sending, setSending] = useState<{id: string; question: string; progress?: ReadingProgress} | null>(null);
  const busy = !!sending;
  const [fresh, setFresh] = useState<string | null>(null);
  const finish = useCallback(() => setFresh(null), []);
  const stream = useRef<HTMLDivElement>(null);
  const readingAnchor = useRef<{ element: HTMLElement; offset: number } | null>(null);
  const [aboveLatest, setAboveLatest] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const latestId = sending?.id ?? history.at(-1)?.id;
  const started = useRef(false);

  useLayoutEffect(() => {
    const area = input.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = area.scrollHeight + "px";
  }, [question, busy]);

  useLayoutEffect(() => {
    const list = stream.current;
    if (!list || !latestId) return;
    const target = (!started.current && document.getElementById(location.hash.slice(1))) || document.getElementById(latestId);
    if (!target || !list.contains(target)) return;
    const align = () => { list.scrollTop = target.offsetTop; };
    align();
    const frame = requestAnimationFrame(align);
    return () => cancelAnimationFrame(frame);
  }, [latestId]);

  useLayoutEffect(() => {
    const list = stream.current;
    const anchor = readingAnchor.current;
    readingAnchor.current = null;
    if (list && anchor && list.contains(anchor.element)) {
      list.scrollTop = anchor.element.offsetTop - anchor.offset;
    }
  }, [history]);

  useEffect(() => {
    const list = stream.current;
    const latest = list?.lastElementChild;
    if (!list || !latest) return;
    const observer = new IntersectionObserver(([entry]) => setAboveLatest(!entry.isIntersecting), { root: list });
    observer.observe(latest);
    return () => observer.disconnect();
  }, [latestId]);

  useEffect(() => {
    if (!fresh) return;
    const timer = window.setTimeout(finish, 2800);
    return () => window.clearTimeout(timer);
  }, [fresh, finish]);
  const [error, setError] = useState("");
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
      const list = stream.current;
      if (list) {
        const element = Array.from(list.querySelectorAll("article")).find(item =>
          item.offsetTop + item.offsetHeight > list.scrollTop);
        if (element) readingAnchor.current = { element, offset: element.offsetTop - list.scrollTop };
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
    if (!canAsk || allowance?.remaining === 0 || pending.current || loadingHistory || !submitted) return;
    const id = retryId.current ?? crypto.randomUUID();
    retryId.current = id;
    pending.current = true;
    started.current = true;
    setSending({ id, question: submitted });
    finish();
    if (window.matchMedia("(pointer: coarse)").matches) input.current?.blur();
    setError("");
    try {
      const response = await fetch("/api/chat/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: readingStreamType },
        body: JSON.stringify({ id, question: submitted, previousTurnId: history.at(-1)?.id ?? null }),
      });
      const result = await readReading(response, progress => setSending({ id, question: submitted, progress }));
      const received = Array.isArray(result?.history) && result.history.every(isReadingTurn) ? result.history : null;
      if (response.ok && result.code === "answered" && received?.some((turn: ReadingTurn) => turn.id === id)) {
        mergeHistory(received);
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setFresh(id);
        retryId.current = null;
        setQuestion("");
      } else {
        if (result?.code === "history_changed" && received) {
          setHistory(received);
          setOlderThan(isHistoryCursor(result.olderThan) ? result.olderThan : null);
        }
        setError(selectionMessage(result?.code, /\p{Script=Cyrillic}/u.test(submitted)) || messages[result?.code] || unavailable);
      }
    } catch {
      setError(unavailable);
    } finally {
      pending.current = false;
      setSending(null);
      // Re-read reservations even after a timeout or a replay from another device.
      if (allowance) router.refresh();
    }
  }

  const turns = sending ? [...history, { ...sending, answer: "", basis: [], at: "" }] : history;
  const earlier = <>
    {olderThan && <button type="button" onClick={loadEarlier} disabled={busy || loadingHistory}>
      {loadingHistory ? "Loading earlier readings…" : "Show earlier readings"}
    </button>}
    {historyError && <p role="alert">{historyError}</p>}
  </>;

  return <>
    <ChatHeader account={account} history={history} earlier={earlier} />
    <div className={styles.stream} ref={stream} role="log" aria-label="Chat history">
      {!turns.length && <div className={styles.welcome}>
        <Orbit />
        <h2>What would you like to understand today?</h2>
        <p>Ask a question about your life, work or relationships.</p>
      </div>}
      {turns.map(turn => {
        const waiting = sending?.id === turn.id;
        const current = latestId === turn.id;
        return <article aria-label="Personal reading" tabIndex={-1} id={turn.id} key={turn.id} className={styles.turn}>
          <h2 className={styles.question} data-sending={waiting}>{turn.question}</h2>
          {current && <Orbit stage={waiting ? sending.progress?.stage ?? "preparing" : "idle"} />}
          {waiting ? <ReadingStatus progress={sending.progress} /> :
            <>
              <ReadingText answer={turn.answer} fresh={fresh === turn.id} finish={finish} />
              <div className={styles.actions}>
                {turn.basis.length > 0 && <details>
                  <summary><BasisIcon /> Calculation basis</summary>
                  <ul>{turn.basis.map(fact => <li key={fact}>{fact}</li>)}</ul>
                </details>}
                {showWorkshopLinks && <Link prefetch={false} lang="ru" href={`/ru/astrology/reading/${turn.id}`}>
                  Открыть расчёт в мастерской
                </Link>}
                <time dateTime={turn.at}>{turn.at.slice(0, 10)}</time>
              </div>
            </>}
        </article>;
      })}
    </div>
    {aboveLatest && latestId && <div className={styles.returnRow}>
      <button type="button" onClick={() => {
        const latest = stream.current?.lastElementChild as HTMLElement | null;
        latest?.focus({ preventScroll: true });
        latest?.scrollIntoView({ block: "start" });
      }}>
        Latest <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v14m-6-6 6 6 6-6"/></svg>
      </button>
    </div>}
    {!canAsk && <div className={styles.notice}>{children}</div>}
    {canAsk && <form className={styles.dock} onSubmit={ask} aria-busy={busy}>
      {error && <p role="alert">{error}</p>}
      {fresh && <button type="button" className={styles.skip} onClick={finish}>Show full answer</button>}
      <div className={styles.compose}>
        <textarea ref={input} id="reading-question" rows={1} required maxLength={READING_QUESTION_LIMIT}
          aria-label="Ask JyotishGPT" aria-describedby="reading-data"
          placeholder={turns.length ? "Ask a follow-up…" : "Ask about your chart…"}
          value={busy ? "" : question} onChange={event => {
            retryId.current = null;
            setQuestion(event.currentTarget.value);
          }} readOnly={busy} onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing &&
                window.matchMedia("(pointer: fine)").matches) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }} />
        <button type="submit" aria-label="Send question" disabled={busy || loadingHistory || !question.trim() || allowance?.remaining === 0}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7" /></svg>
        </button>
      </div>
      <details className={styles.usage}>
        <summary>{allowance ? allowance.remaining === null ? "Request count temporarily unavailable" :
          `${allowance.remaining} question${allowance.remaining === 1 ? "" : "s"} left this month` : "About your data"}</summary>
        {allowance && <p>{showWorkshopLinks ? "Owner" : "Free"} · {allowance.limit} questions. Resets {allowance.renewsOn} at 00:00 UTC.</p>}
        {history.length > 0 && <DataNotice />}
      </details>
      {history.length === 0 && <DataNotice />}
      {allowance?.remaining === 0 && <p role="status">Monthly limit reached. Reload after {allowance.renewsOn} at 00:00 UTC.</p>}
    </form>}
  </>;
}

function ReadingStatus({ progress }: { progress?: ReadingProgress }) {
  const label = !progress ? "Preparing your chart details" :
    progress.stage === "interpreting" ? "Interpreting your chart" : "Saving your reading";
  return <div className={styles.wait} role="status" aria-atomic="true">
    <p key={label}>{label}</p>
    {progress && <ul aria-label="Calculations used">
      {progress.sources.map((source, i) => <li key={source} style={{ animationDelay: i * 65 + "ms" }}>{source}</li>)}
    </ul>}
  </div>;
}

function DataNotice() {
  return <p id="reading-data">OpenAI receives your question, up to three recent question-and-answer pairs, and selected chart facts. Leave personal details out of your messages.</p>;
}
