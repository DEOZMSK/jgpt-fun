"use client";

import { useState } from "react";
import styles from "./chat.module.css";

export function PrepareReading({ alreadyPrepared }: { alreadyPrepared: boolean }) {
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

  if (alreadyPrepared || prepared) return <p role="status">Your birth chart calculation is ready. Personal readings are coming later.</p>;
  return <>
    <button type="button" className={styles.primary} onClick={prepare} disabled={busy}>
      {busy ? "Calculating…" : "Prepare birth chart"}
    </button>
    {message && <p role="alert">{message}</p>}
  </>;
}
