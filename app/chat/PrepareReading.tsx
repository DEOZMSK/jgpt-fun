"use client";

import { useState } from "react";
import type { ReadingTurn } from "../../lib/chat-thread";
import { AskReading } from "./AskReading";
import styles from "./chat.module.css";

export function PrepareReading({ alreadyPrepared, history, olderThan, readingState, showWorkshopLinks, ownerAllowance }: {
  alreadyPrepared: boolean;
  history: ReadingTurn[] | null;
  olderThan: string | null;
  readingState: "enabled" | "unavailable" | "closed";
  showWorkshopLinks: boolean;
  ownerAllowance?: { limit: number; renewsOn: string };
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
  return <>
    {ready ? <p role="status">Your birth chart calculation is ready.</p> :
      <button type="button" className={styles.primary} onClick={prepare} disabled={busy}>
        {busy ? "Calculating…" : "Prepare birth chart"}
      </button>}
    {message && <p role="alert">{message}</p>}
    {ready && readingState === "unavailable" && <p>Personal readings are temporarily unavailable.</p>}
    {ready && readingState === "closed" && <p>Personal readings are currently available by invitation.</p>}
    {ready && readingState === "enabled" && ownerAllowance && <p>
      Owner allowance · {ownerAllowance.limit} readings per month. Renews <time dateTime={ownerAllowance.renewsOn}>{ownerAllowance.renewsOn}</time> (UTC).
    </p>}
    {history === null && <p role="alert">Your chat history is unavailable. Reload the page to try again.</p>}
    {history && ((ready && readingState === "enabled") || history.length > 0) &&
      <AskReading initialHistory={history} initialOlderThan={olderThan} canAsk={ready && readingState === "enabled"} showWorkshopLinks={showWorkshopLinks} />}
  </>;
}
