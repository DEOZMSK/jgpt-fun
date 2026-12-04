"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatHistoricalOffset, parseHistoricalOffset, type BirthCoordinates } from "../../lib/birth-coordinates";
import type { BirthTimeZoneReview } from "../../lib/chat-birth";
import { CitySearch, type CityChoice } from "../en/astrology/CitySearch";
import styles from "./chat.module.css";

type NearbyPlace = CityChoice & { distanceKm: number };
type Location = { placeId: number; cityQuery: string } | { placeId: number | null; coordinates: string };
type ReviewedTime = BirthTimeZoneReview & { date: string; time: string };

const requestErrors: Record<string, string> = {
  already_exists: "This account already has a birth profile. Reload to see the saved details.",
  sign_in_required: "Your session has expired. Sign in again to continue.",
  rate_limited: "Wait a moment before trying again.",
};

async function postBirthRequest<Result>(path: string, input: unknown, fallback: string): Promise<Result> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.message ?? requestErrors[result?.code] ?? fallback);
  return result as Result;
}

export function BirthProfileForm() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [mode, setMode] = useState<"city" | "coordinates">("city");
  const [query, setQuery] = useState("");
  const [coordinates, setCoordinates] = useState("");
  const [nearby, setNearby] = useState<{ point: BirthCoordinates; places: NearbyPlace[] } | null>(null);
  const [location, setLocation] = useState<Location | null>(null);
  const [review, setReview] = useState<ReviewedTime | null>(null);
  const [offsetSource, setOffsetSource] = useState<"iana" | "manual">("iana");
  const [ianaOffset, setIanaOffset] = useState("");
  const [manualOffset, setManualOffset] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<"locate" | "review" | "save" | null>(null);
  const [saved, setSaved] = useState(false);
  const disabled = pending !== null || saved;
  const canUseIana = Boolean(review?.offsets.length && !review.requiresVerification);
  const offset = offsetSource === "manual" ? parseHistoricalOffset(manualOffset) : ianaOffset === "" ? null : Number(ianaOffset);

  function clearReview() {
    setReview(null);
    setConfirmed(false);
    setError("");
  }

  function chooseLocation(selection: Location | null) {
    setLocation(selection);
    clearReview();
  }

  async function locate() {
    setPending("locate");
    chooseLocation(null);
    try {
      const suggestions = await postBirthRequest<{ point: BirthCoordinates; places: NearbyPlace[] }>("/api/chat/places", coordinates, "Nearby places are unavailable. Try again in a moment.");
      setNearby(suggestions);
      chooseLocation({ placeId: suggestions.places[0]?.id ?? null, coordinates });
    } catch (issue) {
      setNearby(null);
      setError(issue instanceof Error ? issue.message : "Check the coordinates and try again.");
    } finally { setPending(null); }
  }

  async function checkTimeZone() {
    if (!location || !form.current) return;
    const fields = new FormData(form.current);
    const date = fields.get("date");
    const time = fields.get("time");
    clearReview();
    if (typeof date !== "string" || !date || typeof time !== "string" || !time) {
      setError("Enter your birth date and exact local birth time first.");
      return;
    }
    setPending("review");
    try {
      const result = await postBirthRequest<BirthTimeZoneReview>("/api/chat/birth-profile?review=1", { date, time, ...location }, "The historical time zone is unavailable. Try again in a moment.");
      setReview({ ...result, date, time });
      setOffsetSource(result.requiresVerification || result.offsets.length === 0 ? "manual" : "iana");
      setIanaOffset(result.offsets.length === 1 ? String(result.offsets[0]) : "");
      setManualOffset("");
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Check your birth details and try again.");
    } finally { setPending(null); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!location || !review || !confirmed || offset === null || disabled) return;
    const fields = new FormData(event.currentTarget);
    if (fields.get("date") !== review.date || fields.get("time") !== review.time) {
      clearReview();
      setError("Review the time zone again for the updated birth details.");
      return;
    }
    setPending("save");
    setError("");
    try {
      await postBirthRequest("/api/chat/birth-profile", { date: review.date, time: review.time, ...location, confirmed, offsetSource, utcOffsetMinutes: offset }, "We couldn’t save your birth profile. Try again in a moment.");
      setSaved(true);
      router.refresh();
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "We couldn’t save your birth profile.");
    } finally { setPending(null); }
  }

  return <form ref={form} className={styles.birthForm} onSubmit={save}>
    <div className={styles.birthTimeFields}>
      <label>Birth date<input name="date" type="date" min="1900-01-01" required disabled={disabled} onInput={clearReview} /></label>
      <label>Local birth time<input name="time" type="time" step="1" required disabled={disabled} onInput={clearReview} /></label>
    </div>
    <div className={styles.birthLocation}>
      <button type="button" disabled={disabled} onClick={() => { setMode(mode === "city" ? "coordinates" : "city"); setNearby(null); setQuery(""); chooseLocation(null); }}>
        {mode === "city" ? "Use map coordinates" : "Search by city"}
      </button>
      {mode === "city" ? <CitySearch value={query} locale="en" scope="account" disabled={disabled}
        onChange={(value) => { setQuery(value); chooseLocation(null); }}
        onSelect={(place) => { chooseLocation({ placeId: place.id, cityQuery: query }); setQuery(place.label); }} /> : <>
        <label>Birth coordinates<input type="text" value={coordinates} placeholder="42.86820, 74.617663" maxLength={160} disabled={disabled} onChange={(event) => { setCoordinates(event.target.value); setNearby(null); chooseLocation(null); }} /></label>
        <button type="button" disabled={disabled || !coordinates.trim()} onClick={locate}>{pending === "locate" ? "Finding nearby places…" : "Find nearby places"}</button>
        {nearby && <>
          {nearby.places.length === 0 && <p role="status">No nearby city was found. You can keep the coordinates and verify the historical UTC offset yourself.</p>}
          {nearby.places.length > 0 && <label>Nearby city to use as a time zone reference
            <select value={location?.placeId ?? ""} disabled={disabled} onChange={(event) => chooseLocation({ placeId: event.target.value ? Number(event.target.value) : null, coordinates })}>
              {nearby.places.map((place) => <option key={place.id} value={place.id}>{place.label} · {place.distanceKm} km</option>)}
              <option value="">Use coordinates only</option>
            </select>
          </label>}
          <p>Birth coordinates · {nearby.point.latitude}, {nearby.point.longitude}. Confirm the time zone for that exact location.</p>
        </>}
      </>}
    </div>
    <button type="button" disabled={disabled || !location} onClick={checkTimeZone}>{pending === "review" ? "Checking time zone…" : "Review birth time zone"}</button>
    {review && <div className={styles.birthLocation}>
      {review.timezone && <p role="status">Time zone reference · {review.timezone}{review.offsets.length > 0 && ` · ${review.offsets.map(formatHistoricalOffset).join(" or ")}`}</p>}
      {!review.timezone && <p role="status">The coordinates alone do not establish a historical time zone. Verify the offset for that location and date before saving.</p>}
      {review.requiresVerification && <p>Before 1970, the database may be incomplete for this location. Check a reliable historical source and enter the offset it gives for your birth date.</p>}
      {review.timezone && review.offsets.length === 0 && <p>This local time did not exist under the database rules. Check your date and time. If a reliable source gives a different historical rule, enter its documented offset.</p>}
      {canUseIana && <label>How did you verify the offset?
        <select value={offsetSource} disabled={disabled} onChange={(event) => { setOffsetSource(event.target.value === "manual" ? "manual" : "iana"); setConfirmed(false); }}>
          <option value="iana">Use the offset from the time zone database</option>
          <option value="manual">Enter an offset verified independently</option>
        </select>
      </label>}
      {canUseIana && offsetSource === "iana" && review.offsets.length > 1 && <label>Which UTC offset applied at birth?
        <select value={ianaOffset} required disabled={disabled} onChange={(event) => { setIanaOffset(event.target.value); setConfirmed(false); }}>
          <option value="">Choose the documented offset</option>
          {review.offsets.map((value) => <option key={value} value={value}>{formatHistoricalOffset(value)}</option>)}
        </select>
      </label>}
      {offsetSource === "manual" && <label>UTC offset verified for your birth date
        <input value={manualOffset} placeholder="+06:00" required disabled={disabled} onChange={(event) => { setManualOffset(event.target.value); setConfirmed(false); }} />
      </label>}
      {offsetSource === "manual" && manualOffset && offset === null && <p>Enter the offset as +06:00 or −04:30.</p>}
    </div>}
    <details>
      <summary>How to check historical time</summary>
      <p>Use the UTC offset that applied at the exact birthplace, date and local time. Rules can change by year and season. This matters for places in the former USSR as well as other regions. Check historical time zone records or official clock-change notices for that locality. Look for daylight saving time and use an independently verified offset if it differs from the suggestion.</p>
    </details>
    <details>
      <summary>I’m missing a birth detail</summary>
      <p>An uncertain date, time, place or UTC offset can shift the chart and period dates. Verify the details before saving. If you only know an approximate birth time, consult an astrologer about paid birth time rectification.</p>
    </details>
    {review && <label className={styles.confirmation}>
      <input type="checkbox" required checked={confirmed} disabled={disabled || offset === null} onChange={(event) => setConfirmed(event.target.checked)} />
      <span>I confirm my birth details and the UTC offset that applied at the time.</span>
    </label>}
    <p>Each account has one birth profile. Check the details before saving.</p>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {saved && <p role="status">Birth profile saved.</p>}
    <button className={styles.primary} type="submit" disabled={!review || offset === null || !confirmed || disabled}>
      {pending === "save" ? "Saving…" : "Save birth profile"}
    </button>
  </form>;
}
