"use client";

import { useState } from "react";
import { AskReading } from "./AskReading";
import styles from "./chat.module.css";

export function PrepareReading({ alreadyPrepared, preview }: {
  alreadyPrepared: boolean;
  preview: "enabled" | "unavailable" | "closed";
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

  if (alreadyPrepared || prepared) return <>
    <p role="status">Your birth chart calculation is ready.</p>
    {preview === "enabled" && <AskReading />}
    {preview === "unavailable" && <p>Personal readings are unavailable in this preview.</p>}
    {preview === "closed" && <p>Personal readings are in a closed preview.</p>}
  </>;
  return <>
    <button type="button" className={styles.primary} onClick={prepare} disabled={busy}>
      {busy ? "Calculating…" : "Prepare birth chart"}
    </button>
    {message && <p role="alert">{message}</p>}
  </>;
}
