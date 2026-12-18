"use client";

import { ChatHeader } from "./ChatHeader";
import { useState, type ReactNode } from "react";
import type { ReadingTurn } from "../../lib/chat-thread";
import { AskReading } from "./AskReading";
import { Orbit } from "./Orbit";
import styles from "./chat.module.css";

export function PrepareReading({ account, alreadyPrepared, history, olderThan, readingState, showWorkshopLinks, allowance }: {
  account: ReactNode; alreadyPrepared: boolean;
  history: ReadingTurn[] | null;
  olderThan: string | null;
  readingState: "enabled" | "unavailable" | "closed";
  showWorkshopLinks: boolean;
  allowance?: { remaining: number | null; limit: number; renewsOn: string };
}) {
  const [prepared, setPrepared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function prepare() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/chat/prepare-reading", { method: "POST" });
      const result = await response.json();
      if (response.ok && result.code === "ready") setPrepared(true);
      else if (response.status === 401) setMessage("Your session has expired. Sign in again to prepare your chart.");
      else if (response.status === 429) setMessage("Wait a moment and try again.");
      else setMessage("The calculation is temporarily unavailable. Please try again.");
    } catch {
      setMessage("The calculation is temporarily unavailable. Please try again.");
    } finally { setBusy(false); }
  }

  const ready = alreadyPrepared || prepared;
  const canAsk = ready && readingState === "enabled";
  const status = <>
    {!ready &&
      <button type="button" className={styles.primary} onClick={prepare} disabled={busy}>
        {busy ? "Calculating…" : "Prepare birth chart"}
      </button>}
    {message && <p role="alert">{message}</p>}
    {ready && readingState === "unavailable" && <p>Personal readings are temporarily unavailable.</p>}
    {ready && readingState === "closed" && <p>Personal readings are currently available by invitation.</p>}
    {history === null && <p role="alert">Your chat history is unavailable. Reload the page to try again.</p>}
  </>;
  if (history && (canAsk || history.length > 0)) {
    return <AskReading account={account} allowance={allowance} initialHistory={history} initialOlderThan={olderThan}
      canAsk={canAsk} showWorkshopLinks={showWorkshopLinks}>{status}</AskReading>;
  }
  return <>
    <ChatHeader account={account} />
    <section className={styles.setup}>
      <Orbit stage={busy ? "preparing" : "idle"} />
      <h2 aria-live="polite">{ready ? "Your chart is ready" : busy ? "Calculating your birth chart" : "Birth profile saved"}</h2>
      {status}
    </section>
  </>;
}
