import descope from "@descope/node-sdk";
import { cookies } from "next/headers";
import Link from "next/link";
import { after } from "next/server";
import { formatHistoricalOffset } from "../../lib/birth-coordinates";
import { birthSummary, type BirthSummary } from "../../lib/chat-birth";
import { readChatBirth } from "../../lib/chat-birth-storage";
import { readChatHistory } from "../../lib/chat-history-storage";
import { readingPreviewKey } from "../../lib/chat-interpretation";
import { hasChatReading } from "../../lib/chat-reading-storage";
import { visibleReadingTurns, type ReadingTurn } from "../../lib/chat-thread";
import { syncVerifiedContact } from "../../lib/crm-contacts";
import { authProjectId, requireLabUser } from "../../lib/lab-auth";
import { accountStorageKey, privateStorageConfigured } from "../../lib/lab-storage";
import { readingPreviewAccess } from "../../lib/reading-preview-access";
import { BirthProfileForm } from "./BirthProfileForm";
import { PrepareReading } from "./PrepareReading";
import { SignOut } from "./SignOut";
import styles from "./chat.module.css";

export default async function ChatPage() {
  const user = await requireLabUser();
  const projectId = authProjectId();
  const key = accountStorageKey(projectId, user.id);
  const readingAccess = readingPreviewAccess(user.owner, key);
  const preview = readingAccess ? (readingPreviewKey() ? "enabled" : "unavailable") : "closed";
  let birth: BirthSummary | null = null;
  let readingPrepared = false;
  let history: ReadingTurn[] | null = [];
  let profileAvailable = privateStorageConfigured();
  if (profileAvailable) {
    const refreshToken = (await cookies()).get(descope.RefreshTokenCookieName)?.value;
    if (refreshToken && refreshToken.length <= 4096) {
      after(() => syncVerifiedContact(projectId, user.id, refreshToken));
    }
    try {
      const savedBirth = await readChatBirth(key);
      birth = savedBirth ? birthSummary(savedBirth) : null;
      if (savedBirth) {
        [readingPrepared, history] = await Promise.all([
          hasChatReading(key, savedBirth, 2).then(ready => ready || hasChatReading(key, savedBirth)).catch(() => false),
          readChatHistory(key).then(visibleReadingTurns).catch(() => null),
        ]);
      }
    } catch { profileAvailable = false; }
  }

  return <main className={styles.page}>
    <header>
      <div>JyotishGPT</div>
      <nav aria-label="Account">
        {user.owner && <Link href="/admin">Панель владельца</Link>}
        <SignOut />
      </nav>
    </header>
    <section aria-labelledby="chat-title">
      <h1 id="chat-title">Your Jyotish chat</h1>
      {!profileAvailable && <p role="status">Birth profiles are temporarily unavailable. Try again in a moment.</p>}
      {profileAvailable && !birth && <>
        <p>Enter your birth date, exact time and birthplace to set up your personal reading.</p>
        <BirthProfileForm />
      </>}
      {birth && <div className={styles.savedProfile}>
        <h2>Birth profile saved</h2>
        <p>{birth.date} · {birth.time}</p>
        <p>{birth.place}{birth.offsetSource !== "manual" && ` · ${birth.timezone}`} · {formatHistoricalOffset(birth.utcOffsetMinutes)}</p>
        {birth.offsetSource === "manual" && <p>Historical offset verified independently</p>}
        {birth.coordinates && <p>Exact birth coordinates · {birth.coordinates.latitude}, {birth.coordinates.longitude}</p>}
        <PrepareReading alreadyPrepared={readingPrepared} history={history} preview={preview} showWorkshopLinks={user.owner} />
      </div>}
    </section>
    <footer><a href={process.env.NEXT_PUBLIC_SOURCE_URL}>Source code</a> · <Link href="/privacy">Privacy</Link></footer>
  </main>;
}
