"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./entry-screen.module.css";

const INTRO_KEY = "jgpt-fun-entry-intro-seen-v1";
const LETTERS = 12;

export function EntryScreen({ children, intro }: {
  children: ReactNode; intro: boolean;
}) {
  const [ready, setReady] = useState(!intro);
  const [letters, setLetters] = useState(intro ? 0 : LETTERS);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const panel = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLElement>(null);
  const finish = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    try { window.sessionStorage.setItem(INTRO_KEY, "1"); } catch { /* A blocked store must not block entry. */ }
    setLetters(LETTERS);
    setReady(true);
  }, []);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let seen = false;
    try { seen = window.sessionStorage.getItem(INTRO_KEY) === "1"; } catch { /* Use the skippable first visit. */ }
    const frame = requestAnimationFrame(() => {
      if (!intro || seen || motion.matches) { finish(); return; }
      for (let i = 1; i <= LETTERS; i++) {
        timers.current.push(setTimeout(() => setLetters(i), i * 85 + (i > 7 ? 180 : 0)));
      }
      timers.current.push(setTimeout(finish, LETTERS * 85 + 180 + 1000));
    });
    const reduceMotion = () => { if (motion.matches) finish(); };
    motion.addEventListener("change", reduceMotion);
    return () => {
      cancelAnimationFrame(frame);
      timers.current.forEach(clearTimeout);
      motion.removeEventListener("change", reduceMotion);
    };
  }, [intro, finish]);

  useEffect(() => {
    if (ready) return;
    const skip = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || !["Enter", " ", "Tab", "Escape"].includes(event.key)) return;
      event.preventDefault();
      finish();
      requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    };
    window.addEventListener("keydown", skip);
    return () => window.removeEventListener("keydown", skip);
  }, [ready, finish]);

  // Follow the visible viewport without changing scroll/zoom on other routes.
  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => page.current?.style.setProperty("--entry-height", `${viewport?.height ?? window.innerHeight}px`);
    resize();
    viewport?.addEventListener("resize", resize);
    window.addEventListener("resize", resize);
    return () => { viewport?.removeEventListener("resize", resize); window.removeEventListener("resize", resize); };
  }, []);

  return <main ref={page} className={styles.page} data-entry-page data-entry-phase={ready ? "ready" : "intro"}>
    <h1 className={styles.wordmark} aria-label="JyotishGPT">
      <span className={styles.line} aria-hidden="true">{"Jyotish".split("").map((letter, index) =>
        <span key={index} data-entry-letter style={{ opacity: letters > index ? 1 : 0 }}>{letter}</span>)}</span>
      <span className={styles.line} aria-hidden="true">{"GPT..".split("").map((letter, index) =>
        <span key={index} data-entry-letter style={{ opacity: letters > index + 7 ? 1 : 0 }}>{letter}</span>)}
        <span className={styles.cursor} data-visible={letters === LETTERS}>|</span>
      </span>
    </h1>
    {!ready && <button type="button" className={styles.skip} aria-label="Skip introduction"
      onClick={finish} />}
    <div className={styles.panel} ref={panel} tabIndex={-1} inert={!ready} data-entry-panel>
      {children}
    </div>
    <noscript><style>{`[data-entry-page] {display:flex!important;flex-wrap:wrap;overflow:auto!important} [data-entry-page] [data-entry-letter]{opacity:1!important} [data-entry-panel]{visibility:visible!important;opacity:1!important} [data-entry-page] button[aria-label="Skip introduction"]{display:none!important}`}</style><p className={styles.noScript}>Enable JavaScript to sign in.</p></noscript>
  </main>;
}
