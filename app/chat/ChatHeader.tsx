"use client";

import { useEffect, useRef, type ReactNode } from "react";
import type { ReadingTurn } from "../../lib/chat-thread";
import styles from "./chat.module.css";

export function ChatHeader({ account, history, earlier }: {
  account: ReactNode; history?: ReadingTurn[]; earlier?: ReactNode;
}) {
  const bar = useRef<HTMLElement>(null);
  const archive = useRef<HTMLDialogElement>(null);
  const settings = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const page = bar.current?.parentElement;
    const viewport = window.visualViewport;
    if (!viewport || !page || !history) return;
    function fit() {
      if (!viewport || !page || viewport.scale !== 1) return;
      page.style.setProperty("--chat-height", viewport.height + "px");
      page.style.top = viewport.offsetTop + "px";
    }
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      page.style.removeProperty("--chat-height");
      page.style.removeProperty("top");
    };
  }, [history]);

  return <header className={styles.bar} ref={bar}>
    {history && <button aria-label="Reading history" aria-haspopup="dialog" onClick={() => archive.current?.showModal()}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 7h20M2 17h20" /></svg>
    </button>}
    <h1>JyotishGPT</h1>
    <button aria-label="Profile and settings" aria-haspopup="dialog" onClick={() => settings.current?.showModal()}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="5.5"/><path d="M2.5 22a9.5 9.5 0 0 1 19 0"/></svg>
    </button>
    <dialog ref={settings} aria-label="Account" className={styles.panel}>
      <form method="dialog"><h2>Account</h2><button aria-label="Close account">×</button></form>
      {account}
    </dialog>
    {history && <dialog ref={archive} aria-label="Reading history" className={styles.panel}>
      <form method="dialog"><h2>Reading history</h2><button aria-label="Close history">×</button></form>
      {!history.length && <p>Your readings will appear here.</p>}
      {history.slice().reverse().map(turn => <button key={turn.id} onClick={() => {
        archive.current?.close();
        const item = document.getElementById(turn.id);
        item?.focus({ preventScroll: true });
        item?.scrollIntoView({ block: "start" });
      }}><time dateTime={turn.at}>{turn.at.slice(0, 10)}</time>{turn.question}</button>)}
      {earlier}
    </dialog>}
  </header>;
}
