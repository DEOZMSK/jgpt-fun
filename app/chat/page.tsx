import descope from "@descope/node-sdk";
import { cookies } from "next/headers";
import Link from "next/link";
import { after } from "next/server";
import { contactsConfigured, syncVerifiedContact } from "../../lib/crm-contacts";
import { authProjectId, requireLabUser } from "../../lib/lab-auth";
import { SignOut } from "./SignOut";
import styles from "./chat.module.css";

export default async function ChatPage() {
  const user = await requireLabUser();
  if (contactsConfigured()) {
    const refreshToken = (await cookies()).get(descope.RefreshTokenCookieName)?.value;
    if (refreshToken && refreshToken.length <= 4096) {
      after(() => syncVerifiedContact(authProjectId(), user.id, refreshToken));
    }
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
      <p>You’re signed in. Personal readings will be available here once birth details and calculations are connected.</p>
    </section>
    <footer><a href={process.env.NEXT_PUBLIC_SOURCE_URL}>Source code</a> · <Link href="/privacy">Privacy</Link></footer>
  </main>;
}
