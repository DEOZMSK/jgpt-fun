"use client";

import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatHistoricalOffset, parseHistoricalOffset, type BirthCoordinates } from "../../lib/birth-coordinates";
import type { BirthTimeZoneReview } from "../../lib/chat-birth";
import { CitySearch, type CityChoice } from "../en/astrology/CitySearch";
import { Orbit } from "./Orbit";
import profile from "./birth-profile.module.css";

type NearbyPlace = CityChoice & { distanceKm: number };
type Location = { placeId: number; cityQuery: string } | { placeId: number | null; coordinates: string };
type ReviewedTime = BirthTimeZoneReview & { date: string; time: string };
const steps = ["date", "time", "place", "review"] as const;
const questions = {
  date: "When were you born?",
  time: "What time were you born?",
  place: "Where were you born?",
  review: "Does this look right?",
};
const fields = {
  date: [["day", "Day", "DD"], ["month", "Month", "MM"], ["year", "Year", "YYYY"]],
  time: [["hour", "Hour", "HH"], ["minute", "Minute", "MM"], ["second", "Second", "00"]],
} as const;
const pad = (part: string) => part.padStart(2, "0");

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
  const [step, setStep] = useState<typeof steps[number]>("date");
  const [moment, setMoment] = useState({ day: "", month: "", year: "", hour: "", minute: "", second: "" });
  const title = useRef<HTMLHeadingElement>(null);
  const previous = useRef(step);
  const date = [moment.year, pad(moment.month), pad(moment.day)].join("-");
  const time = [moment.hour, moment.minute, moment.second].map(pad).join(":");
  const number = steps.indexOf(step) + 1;
  useLayoutEffect(() => {
    if (step === previous.current) return;
    previous.current = step;
    title.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);
  const [mode, setMode] = useState<"city" | "coordinates">("city");
  const [query, setQuery] = useState("");
  const [coordinates, setCoordinates] = useState("");
  const [nearby, setNearby] = useState<{ point: BirthCoordinates; places: NearbyPlace[] } | null>(null);
  const [location, setLocation] = useState<Location | null>(null);
  const [positionSource, setPositionSource] = useState<"coordinates" | "city">("coordinates");
  const [exactCoordinates, setExactCoordinates] = useState(false);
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
  const locationPayload = location && "coordinates" in location ? { ...location, positionSource } : location;
  const needsExactConfirmation = mode === "coordinates" && positionSource === "coordinates";
  const canSave = Boolean(review && offset !== null && confirmed && (!needsExactConfirmation || exactCoordinates) && !disabled);
  const needsLookup = mode === "coordinates" && !nearby;
  const selectedCity = mode === "city" ? query : nearby?.places.find(city => city.id === location?.placeId)?.label;

  function clearReview() {
    setReview(null);
    setConfirmed(false);
    setError("");
  }

  function chooseLocation(selection: Location | null, source?: "coordinates" | "city") {
    setLocation(selection);
    if (source) {
      setPositionSource(source);
      setExactCoordinates(false);
    }
    clearReview();
  }

  async function locate() {
    setPending("locate");
    chooseLocation(null, "coordinates");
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
    if (!locationPayload || (needsExactConfirmation && !exactCoordinates)) return;
    clearReview();
    setPending("review");
    try {
      const result = await postBirthRequest<BirthTimeZoneReview>("/api/chat/birth-profile?review=1", { date, time, ...locationPayload }, "The historical time zone is unavailable. Try again in a moment.");
      setReview({ ...result, date, time });
      setOffsetSource(result.requiresVerification || result.offsets.length === 0 ? "manual" : "iana");
      setIanaOffset(result.offsets.length === 1 ? String(result.offsets[0]) : "");
      setManualOffset("");
      setStep("review");
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Check your birth details and try again.");
    } finally { setPending(null); }
  }

  async function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    setError("");
    if (step === "date") {
      const parsed = new Date(date + "T00:00:00Z");
      if (moment.year.length !== 4 || date < "1900-01-01" || !(parsed <= new Date()) ||
          parsed.toISOString().slice(0, 10) !== date) {
        setError("Enter a valid date from 1900 to today.");
        return;
      }
      setStep("time");
      return;
    }
    if (step === "time") {
      if (!moment.hour || !moment.minute || !/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time)) {
        setError("Use a 24-hour time. Hours run from 00 to 23, minutes and seconds from 00 to 59.");
        return;
      }
      setStep("place");
      return;
    }
    if (step === "place") {
      if (needsLookup) return locate();
      return checkTimeZone();
    }
    if (!locationPayload || !review || !canSave) return;
    if (date !== review.date || time !== review.time) {
      clearReview();
      setStep("place");
      setError("Review the time zone again for the updated birth details.");
      return;
    }
    setPending("save");
    setError("");
    try {
      const result = await postBirthRequest<{ code: string }>("/api/chat/birth-profile", { date: review.date, time: review.time, ...locationPayload,
        ...(needsExactConfirmation ? { exactCoordinates } : {}), confirmed, offsetSource, utcOffsetMinutes: offset }, "We couldn’t save your birth profile. Try again in a moment.");
      if (result.code !== "saved") throw new Error("We couldn’t confirm your saved profile. Reload before trying again.");
      setSaved(true);
      router.refresh();
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "We couldn’t save your birth profile.");
    } finally { setPending(null); }
  }

  const action = step === "review" ? saved ? "Saved" : pending ? "Saving…" : "Save birth profile" :
    step !== "place" ? "Continue" : needsLookup ? pending ? "Finding places…" : "Find nearby places" :
    pending ? "Checking time zone…" : "Check time zone";
  const blocked = step === "review" ? !canSave : step === "place" &&
    (needsLookup ? !coordinates.trim() : !location || (needsExactConfirmation && !exactCoordinates));

  return <form method="post" className={profile.form} data-step={step} aria-labelledby="birth-question" onSubmit={advance}>
    <Orbit profileStep={step} stage={pending ? "preparing" : "idle"} />
    <div className={profile.progress}>
      <span>Birth profile</span>
      <span aria-hidden="true">{steps.map((name, i) => <i key={name} data-lit={i < number} />)}</span>
      <span>{number} of {steps.length}</span>
    </div>
    <div key={step} className={profile.content}>
      <h2 id="birth-question" ref={title} tabIndex={-1} aria-label={`Step ${number} of ${steps.length}. ${questions[step]}`}>
        {questions[step].split(" ").map((word, i) => <span key={i} style={{animationDelay: i * 48 + "ms"}}>{word} </span>)}
      </h2>
      {(step === "date" || step === "time") && <>
        <p className={profile.intro} id="moment-tip">{step === "date" ? "Start with the date on your birth record." :
          "Enter the exact local time (24-hour clock). Seconds are optional."}</p>
        <div className={profile.digits}>
          {fields[step].map(([name, label, hint]) => <label key={name}>{label}
            <input name={name} type="text" inputMode="numeric" autoComplete="off" placeholder={hint}
              maxLength={hint.length} required={name !== "second"} aria-describedby="moment-tip" value={moment[name]}
              onChange={event => {
                const value = event.target.value;
                if (!/^\d*$/.test(value)) return;
                setMoment({ ...moment, [name]: value });
                clearReview();
              }} />
          </label>)}
        </div>
      </>}
      {step === "place" && <div className={profile.location}>
        <div className={profile.modes} role="group" aria-label="Find your birthplace">
          {(["city", "coordinates"] as const).map(item => <button key={item} type="button" disabled={disabled}
            aria-pressed={mode === item} onClick={() => {
              if (item === mode) return;
              setMode(item); setNearby(null); setQuery(""); chooseLocation(null, "coordinates");
            }}>{item === "city" ? "City" : "Coordinates"}</button>)}
        </div>
        {mode === "city" ? <CitySearch value={query} locale="en" scope="account" disabled={disabled}
          onChange={(value) => { setQuery(value); chooseLocation(null); }}
          onSelect={(place) => { chooseLocation({ placeId: place.id, cityQuery: query }); setQuery(place.label); }} /> : <>
          <label>Birth coordinates<input type="text" value={coordinates} placeholder="42.86820, 74.617663" maxLength={160} disabled={disabled} onChange={(event) => { setCoordinates(event.target.value); setNearby(null); chooseLocation(null, "coordinates"); }} /></label>
          {nearby && <>
            {nearby.places.length === 0 && <p role="status">No nearby city was found. You can keep the coordinates and verify the historical UTC offset yourself.</p>}
            {nearby.places.length > 0 && <label>Nearby city and time zone reference
              <select value={location?.placeId ?? ""} disabled={disabled} onChange={(event) => {
                const placeId = event.target.value ? Number(event.target.value) : null;
                chooseLocation({ placeId, coordinates }, placeId === null ? "coordinates" : undefined);
              }}>
                {nearby.places.map((place) => <option key={place.id} value={place.id}>{place.label} · {place.distanceKm} km</option>)}
                <option value="">No city reference</option>
              </select>
            </label>}
            {selectedCity && <p>{selectedCity} is the time zone reference. Keep your exact point below or use the city centre.</p>}
            {nearby.places.length > 0 && !selectedCity && <p>Without a city reference, you’ll need to verify the historical UTC offset yourself.</p>}
            <p>Pasted coordinates · {nearby.point.latitude}, {nearby.point.longitude}</p>
            {location?.placeId != null && <fieldset className={profile.positionChoice}>
              <legend>Location for the calculation</legend>
              <label>
                <input type="radio" name="position-source" checked={positionSource === "coordinates"} disabled={disabled} onChange={() => chooseLocation(location, "coordinates")} />
                <span>Use my exact coordinates</span>
              </label>
              <label>
                <input type="radio" name="position-source" checked={positionSource === "city"} disabled={disabled} onChange={() => chooseLocation(location, "city")} />
                <span>Use the selected city’s coordinates</span>
              </label>
            </fieldset>}
            {needsExactConfirmation && <label>
              <input type="checkbox" checked={exactCoordinates} disabled={disabled} onChange={(event) => setExactCoordinates(event.target.checked)} />
              <span>I confirm these are the exact coordinates of my birthplace.</span>
            </label>}
          </>}
          <details>
            <summary>Tips for choosing a birthplace</summary>
            <p>If you know where you were born, such as the exact location of the hospital, use those coordinates. Check the nearby cities to make sure the point is in the right area. If the point is approximate, you can use the city’s coordinates instead. The nearest city is suggested automatically for its time zone. Verify that its UTC offset also applied at your birthplace on your birth date, especially near a time zone boundary.</p>
          </details>
        </>}
      </div>}
      {step === "review" && review && <div className={profile.location}>
        <dl className={profile.summary}>
          <div><dt>Born</dt><dd>{new Date(date + "T00:00:00Z").toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" })} · <time>{time}</time></dd></div>
          {selectedCity && <div><dt>{needsExactConfirmation ? "Nearby city" : "Birthplace"}</dt><dd>{selectedCity}</dd></div>}
          <div><dt>{needsExactConfirmation ? "Exact point" : "City centre"}</dt><dd>{review.position.latitude}, {review.position.longitude}</dd></div>
          {review.timezone && <div><dt>Time zone</dt><dd>{review.timezone}{review.offsets.map((minutes, i) =>
            <span key={minutes}>{i ? " or " : " · "}<bdi>{formatHistoricalOffset(minutes)}</bdi></span>)}</dd></div>}
        </dl>
        {!review.timezone && <p role="status">The coordinates alone do not establish a historical time zone. Verify the offset for that location and date before saving.</p>}
        {review.requiresVerification && <p>Before 1970, the database may be incomplete for this location. Check a reliable historical source and enter the offset it gives for your birth date.</p>}
        {review.timezone && review.offsets.length === 0 && <p>This local time did not exist under the database rules. Check your date and time. If a reliable source gives a different historical rule, enter its documented offset.</p>}
        {canUseIana && review.offsets.length > 1 && <p>Clocks moved back that day. This local time occurred twice. Check which offset applied before saving.</p>}
        {canUseIana && <label>Offset at birth
          <select value={offsetSource} disabled={disabled} onChange={(event) => { setOffsetSource(event.target.value === "manual" ? "manual" : "iana"); setConfirmed(false); }}>
            <option value="iana">Use historical time zone</option>
            <option value="manual">Enter verified offset</option>
          </select>
        </label>}
        {canUseIana && offsetSource === "iana" && review.offsets.length > 1 && <label>Which UTC offset applied at birth?
          <select value={ianaOffset} required disabled={disabled} onChange={(event) => { setIanaOffset(event.target.value); setConfirmed(false); }}>
            <option value="">Choose an offset</option>
            {review.offsets.map((value) => <option key={value} value={value}>{formatHistoricalOffset(value)}</option>)}
          </select>
        </label>}
        {offsetSource === "manual" && <label>UTC offset verified for your birth date
          <input value={manualOffset} placeholder="+06:00" required disabled={disabled} onChange={(event) => { setManualOffset(event.target.value); setConfirmed(false); }} />
        </label>}
        {offsetSource === "manual" && manualOffset && offset === null && <p>Enter the offset as +06:00 or −04:30.</p>}
        <details>
          <summary>How to check historical time</summary>
          <p>Use the UTC offset that applied at the exact birthplace, date and local time. Rules can change by year and season. This matters for places in the former USSR as well as other regions. Check historical time zone records or official clock-change notices for that locality. Look for daylight saving time and use an independently verified offset if it differs from the suggestion.</p>
        </details>
        <label>
          <input type="checkbox" required checked={confirmed} disabled={disabled || offset === null} onChange={(event) => setConfirmed(event.target.checked)} />
          <span>I confirm my birth details and the UTC offset{offset !== null && <> <bdi>({formatHistoricalOffset(offset)})</bdi></>} that applied at the time.</span>
        </label>
        <p>Each account has one birth profile. Check the details before saving.</p>
      </div>}
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Birth profile saved.</p>}
      <div className={profile.controls}>
        {number > 1 && <button className={profile.back} type="button" disabled={disabled} onClick={() => {
          clearReview();
          setStep(steps[number - 2]);
        }}>Back</button>}
        <button className={profile.next} type="submit" disabled={blocked || disabled}>
          {action}
          {!pending && !saved && <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M2 10h15m-6-6 6 6-6 6" /></svg>}
        </button>
      </div>
      {step !== "review" && <details className={profile.help}>
        <summary>I’m missing a birth detail</summary>
        <p>An uncertain date, time, place or UTC offset can shift the chart and period dates. Verify the details before saving. If you only know an approximate birth time, consult an astrologer about paid birth time rectification.</p>
      </details>}
    </div>
  </form>;
}
