"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CitySearch, type CityChoice } from "../en/astrology/CitySearch";
import styles from "./chat.module.css";

const saveErrors: Record<string, string> = {
  already_exists: "This account already has a birth profile. Reload to see the saved details.",
  sign_in_required: "Your session has expired. Sign in again to save your details.",
  rate_limited: "Wait a moment before trying again.",
};

export function BirthProfileForm() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [city, setCity] = useState<(CityChoice & { searchQuery: string }) | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [needsOffset, setNeedsOffset] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function resetConfirmation() {
    setConfirmed(false);
    setNeedsOffset(false);
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!city || !confirmed || saving || saved) return;
    const fields = new FormData(event.currentTarget);
    const offset = fields.get("utcOffsetMinutes");
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/chat/birth-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: fields.get("date"), time: fields.get("time"), placeId: city.id, cityQuery: city.searchQuery, confirmed,
          ...(typeof offset === "string" && offset.trim() ? { utcOffsetMinutes: Number(offset) } : {}) }),
      });
      const result = await response.json() as { code?: string; message?: string };
      if (response.ok && result.code === "saved") {
        setSaved(true);
        router.refresh();
        return;
      }
      if (result.code === "ambiguous_time" || result.code === "invalid_offset") setNeedsOffset(true);
      setError(result.message ?? saveErrors[result.code ?? ""] ?? "We couldn’t save your birth profile. Try again in a moment.");
    } catch {
      setError("We couldn’t save your birth profile. Try again in a moment.");
    } finally {
      setSaving(false);
    }
  }

  return <form className={styles.birthForm} onSubmit={save}>
    <div className={styles.birthTimeFields}>
      <label>Birth date<input name="date" type="date" min="1900-01-01" required disabled={saving || saved} onChange={resetConfirmation} /></label>
      <label>Local birth time<input name="time" type="time" step="1" required disabled={saving || saved} onChange={resetConfirmation} /></label>
    </div>
    <CitySearch value={query} locale="en" scope="account" disabled={saving || saved}
      onChange={(value) => { setQuery(value); setCity(null); resetConfirmation(); }}
      onSelect={(place) => { setCity({ ...place, searchQuery: query }); setQuery(place.label); resetConfirmation(); }} />
    {city && <p className={styles.timezone}>Time zone · {city.timezone}</p>}
    {needsOffset && <label>Confirmed UTC offset in minutes
      <input name="utcOffsetMinutes" type="number" min="-840" max="840" step="any" required disabled={saving || saved} />
    </label>}
    <label className={styles.confirmation}>
      <input type="checkbox" required checked={confirmed} disabled={saving || saved} onChange={(event) => setConfirmed(event.target.checked)} />
      <span>I confirm these are my own birth details and the time and time zone are exact.</span>
    </label>
    <p>Check your details before saving. Each account has one birth profile.</p>
    <details>
      <summary>I’m missing a birth detail</summary>
      <p>An estimated time, unknown place or uncertain time zone can change the chart and timing of periods. Verify the details before saving. If you only know an approximate time, consult an astrologer about paid birth time rectification.</p>
    </details>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {saved && <p role="status">Birth profile saved.</p>}
    <button className={styles.primary} type="submit" disabled={!city || !confirmed || saving || saved}>
      {saving ? "Saving…" : "Save birth profile"}
    </button>
  </form>;
}
