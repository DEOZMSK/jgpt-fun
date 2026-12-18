"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";
import styles from "./chat.module.css";

type Theme = "light" | "dark";
const Appearance = createContext<{ theme: Theme; choose: (value: Theme) => void } | null>(null);

export function ChatSurface({ initialTheme, children }: { initialTheme: Theme; children: ReactNode }) {
  const [theme, setTheme] = useState(initialTheme);
  function choose(value: Theme) {
    setTheme(value);
    // Only a presentation preference, scoped to the chat page.
    document.cookie = `chat_theme=${value}; Path=/chat; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  }
  useLayoutEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) meta.content = theme === "dark" ? "#151513" : "#fcfbf8";
  }, [theme]);
  return <Appearance.Provider value={{ theme, choose }}>
    <main className={styles.page} data-theme={theme}>{children}</main>
  </Appearance.Provider>;
}

export function ThemeSelector() {
  const appearance = useContext(Appearance);
  if (!appearance) return null;
  return <div className={styles.appearance}>
    <h3 id="appearance">Appearance</h3>
    <div role="group" aria-labelledby="appearance">
      {(["light", "dark"] as const).map(value => <button type="button" key={value}
        aria-pressed={appearance.theme === value} onClick={() => appearance.choose(value)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {value === "light" ? <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></> :
            <path d="M20.8 14.2A9 9 0 0 1 9.8 3.2a9 9 0 1 0 11 11Z"/>}
        </svg>
        {value === "light" ? "Light" : "Dark"}
      </button>)}
    </div>
  </div>;
}
