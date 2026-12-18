import { formatHistoricalOffset } from "../../lib/birth-coordinates";
import type { BirthSummary } from "../../lib/chat-birth";
import styles from "./chat.module.css";

export function ProfileDetails({ birth }: { birth: BirthSummary }) {
  const date = new Date(birth.date + "T00:00:00Z").toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" });
  return <section className={styles.savedProfile}>
    <h3>Birth profile</h3>
    <dl>
      <div><dt>Date</dt><dd><time dateTime={birth.date}>{date}</time></dd></div>
      <div><dt>Local time</dt><dd>{birth.time}</dd></div>
      <div><dt>Birthplace</dt><dd>{birth.place}</dd></div>
      {birth.coordinates && <div><dt>Exact point</dt>
        <dd>{birth.coordinates.latitude}, {birth.coordinates.longitude}</dd></div>}
      <div><dt>Time zone</dt><dd>{birth.offsetSource !== "manual" && <>{birth.timezone} · </>}
        <bdi>{formatHistoricalOffset(birth.utcOffsetMinutes)}</bdi>
        {birth.offsetSource === "manual" && <small>Verified independently</small>}
      </dd></div>
    </dl>
  </section>;
}
