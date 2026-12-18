import descope from "@descope/node-sdk";
import { cookies } from "next/headers";
import Link from "next/link";
import { after } from "next/server";
import { formatHistoricalOffset } from "../../lib/birth-coordinates";
import { birthSummary, type BirthSummary } from "../../lib/chat-birth";
import { readChatBirth } from "../../lib/chat-birth-storage";
import { readChatHistory, readChatTurn } from "../../lib/chat-history-storage";
import { readingProviderKey } from "../../lib/chat-interpretation";
import { hasChatReading, remainingAttempts } from "../../lib/chat-reading-storage";
import { isReadingTurnId, visibleReadingTurns, type ReadingTurn } from "../../lib/chat-thread";
import { syncVerifiedContact } from "../../lib/crm-contacts";
import { authProjectId, requireLabUser } from "../../lib/lab-auth";
import { accountStorageKey, privateStorageConfigured } from "../../lib/lab-storage";
import { readingAccessForAccount } from "../../lib/reading-access";
import { BirthProfileForm } from "./BirthProfileForm";
import { ChatHeader } from "./ChatHeader";
import { PrepareReading } from "./PrepareReading";
import { SignOut } from "./SignOut";
import styles from "./chat.module.css";

export const viewport = { themeColor: "#fcfbf8" };

export default async function ChatPage({ searchParams }: { searchParams: Promise<{ turn?: string | string[] }> }) {
  const user = await requireLabUser();
  const projectId = authProjectId();
  const key = accountStorageKey(projectId, user.id);
  const readingAccess = readingAccessForAccount(user.owner, key);
  const readingState = readingAccess ? (readingProviderKey() ? "enabled" : "unavailable") : "closed";
  let birth: BirthSummary | null = null;
  let readingPrepared = false;
  let remaining: number | null = null;
  let history: ReadingTurn[] | null = [];
  let olderThan: string | null = null;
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
        const [prepared, page, balance] = await Promise.all([
          hasChatReading(key, savedBirth, 2).then(ready => ready || hasChatReading(key, savedBirth)).catch(() => false),
          readChatHistory(key).catch(() => null),
          readingAccess && readingAccess.kind !== "pilot" ? remainingAttempts(readingAccess).catch(() => null) : null,
        ]);
        remaining = balance;
        readingPrepared = prepared;
        if (page) {
          const { turn } = await searchParams;
          const earlier = isReadingTurnId(turn) && !page.turns.some(entry => entry.id === turn)
            ? await readChatTurn(key, turn).catch(() => null) : null;
          history = visibleReadingTurns(earlier ? [earlier, ...page.turns] : page.turns);
        } else {
          history = null;
        }
        olderThan = page?.olderThan ?? null;
      }
    } catch { profileAvailable = false; }
  }

  const account = <>
    {user.owner && <Link lang="ru" href="/admin">Панель владельца</Link>}
    {birth && <div className={styles.savedProfile}>
        <h3>Birth profile</h3>
        <p>{birth.date} · {birth.time}</p>
        <p>{birth.place}{birth.offsetSource !== "manual" && ` · ${birth.timezone}`} · {formatHistoricalOffset(birth.utcOffsetMinutes)}</p>
        {birth.offsetSource === "manual" && <p>Historical offset verified independently</p>}
        {birth.coordinates && <p>Exact birth coordinates · {birth.coordinates.latitude}, {birth.coordinates.longitude}</p>}
    </div>}
    <a href={process.env.NEXT_PUBLIC_SOURCE_URL}>Source code</a>
    <Link href="/privacy">Privacy</Link>
    <SignOut />
  </>;

  return <main className={styles.page}>
    {birth ? <PrepareReading account={account} alreadyPrepared={readingPrepared} history={history} olderThan={olderThan} readingState={readingState} showWorkshopLinks={user.owner}
          allowance={readingAccess && readingAccess.kind !== "pilot" ? { remaining, limit: readingAccess.lastSlot, renewsOn: readingAccess.renewsOn } : undefined} />
      : <>
        <ChatHeader account={account} />
        <section className={styles.setup}>
          <h2>Your birth profile</h2>
          {!profileAvailable ? <p role="status">Birth profiles are temporarily unavailable. Try again in a moment.</p> : <>
            <p>Enter your birth date, exact time and birthplace to set up your personal reading.</p>
            <BirthProfileForm />
          </>}
        </section>
      </>}
  </main>;
}
