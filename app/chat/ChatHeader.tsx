"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { ReadingTurn } from "../../lib/chat-thread";
import { ThemeSelector } from "./ChatSurface";
import styles from "./chat.module.css";

function dismissBackdrop(event: MouseEvent<HTMLDialogElement>) {
  if (event.target !== event.currentTarget) return;
  const box = event.currentTarget.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
    event.currentTarget.close();
  }
}

function PanelTitle({ title, close }: { title: string; close: string }) {
  return <form method="dialog">
    <h2>{title}</h2>
    <button aria-label={close}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg></button>
  </form>;
}

// Only mounted while the dialog is open, so dates use the reader's local day.
function HistoryList({ history, earlier, select }: {
  history: ReadingTurn[]; earlier?: ReactNode; select: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const filter = search.trim().toLowerCase();
  const days = new Map<string, ReadingTurn[]>();
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  for (const turn of history.slice().reverse()) {
    if (filter && !turn.question.toLowerCase().includes(filter) && !turn.answer.toLowerCase().includes(filter)) continue;
    const date = day.format(new Date(turn.at));
    if (!days.has(date)) days.set(date, []);
    days.get(date)!.push(turn);
  }
  return <>
    {history.length > 0 && <label className={styles.search}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      <input type="search" aria-label="Search loaded readings" placeholder="Search loaded readings"
        autoComplete="off" maxLength={160} value={search} onChange={event => setSearch(event.target.value)} />
    </label>}
    <div className={styles.list} key={filter}>
      {!days.size && <p role="status">{filter ? "No matches in loaded readings." : "Your readings will appear here after your first question."}</p>}
      {Array.from(days, ([date, readings]) => <section key={date}>
        <h3>{date === day.format(today) ? "Today" : date === day.format(yesterday) ? "Yesterday" : date}</h3>
        {readings.map(turn => {
          const at = filter ? turn.answer.toLowerCase().indexOf(filter) : -1;
          const start = Math.max(0, at - 28);
          return <button type="button" key={turn.id} onClick={() => select(turn.id)}>
            <span className={styles.subject}>{turn.question}</span>
            <time dateTime={turn.at}>{clock.format(new Date(turn.at))}</time>
            {at >= 0 && <span className={styles.excerpt}>{start > 0 && "…"}{turn.answer.slice(start, at + filter.length + 65)}</span>}
          </button>;
        })}
      </section>)}
      {earlier}
    </div>
  </>;
}

export function ChatHeader({ account, history, earlier }: {
  account: ReactNode; history?: ReadingTurn[]; earlier?: ReactNode;
}) {
  const bar = useRef<HTMLElement>(null);
  const archive = useRef<HTMLDialogElement>(null);
  const settings = useRef<HTMLDialogElement>(null);
  const [browsing, setBrowsing] = useState(false);
  const hasChat = !!history;

  useEffect(() => {
    const page = bar.current?.parentElement;
    const viewport = window.visualViewport;
    if (!viewport || !page) return;
    function fit() {
      if (!viewport || !page || viewport.scale !== 1) return;
      page.style.setProperty("--chat-height", viewport.height + "px");
      page.style.setProperty("--chat-top", viewport.offsetTop + "px");
    }
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
      page.style.removeProperty("--chat-height");
      page.style.removeProperty("--chat-top");
    };
  }, []);

  return <header className={styles.bar} ref={bar}>
    {hasChat && <button aria-label="Reading history" aria-haspopup="dialog" onClick={() => {
      setBrowsing(true);
      archive.current?.showModal();
    }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 7h20M2 17h20" /></svg>
    </button>}
    <h1>JyotishGPT</h1>
    <button aria-label="Profile and settings" aria-haspopup="dialog" onClick={() => settings.current?.showModal()}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="5.5"/><path d="M2.5 22a9.5 9.5 0 0 1 19 0"/></svg>
    </button>
    <dialog ref={settings} aria-label="Profile and settings" className={styles.panel} onClick={dismissBackdrop}>
      <PanelTitle title="Your profile" close="Close account" />
      <ThemeSelector />
      {account}
    </dialog>
    {history && <dialog ref={archive} aria-label="Reading history" className={`${styles.panel} ${styles.archive}`}
      onClick={dismissBackdrop} onClose={() => setBrowsing(false)}>
      <PanelTitle title="Reading history" close="Close history" />
      {browsing && <HistoryList history={history} earlier={earlier} select={id => {
        archive.current?.close();
        const item = document.getElementById(id);
        item?.focus({ preventScroll: true });
        item?.scrollIntoView({ block: "start" });
      }} />}
    </dialog>}
  </header>;
}
