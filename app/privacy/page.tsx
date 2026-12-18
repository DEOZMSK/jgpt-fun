import Link from "next/link";

export default function PrivacyPage() {
  return <main className="lab-about">
    <h1>Privacy</h1>
    <p>Sign-in uses Descope, which stores your verified email and manages your session. Google processes sign-in if you choose Google. After you open the chat, we save your verified email in private Vercel storage so the application owner can manage accounts. Signing in does not subscribe you to marketing emails.</p>
    <p>If you submit a birth profile, its birth date, time and location are saved in private Vercel storage for your personal reading. You and the application owner can view your birth details. Chart facts are stored privately when you prepare your birth chart.</p>
    <p>When a reading is requested, OpenAI processes the question, up to three recent question-and-answer pairs, and selected chart positions, dasha periods or transit facts. We send no account email, account ID, or birth profile. Avoid including personal details in your messages. We do not request that OpenAI store the response for later retrieval.</p>
    <p>Completed exchanges are saved in private Vercel storage for up to 365 days so you can return to your chat from another device signed in to the same account.</p>
    <p>If you choose a chat theme, a cookie remembers Light or Dark in this browser for up to a year. It contains no account or birth details.</p>
    <p>For up to 365 days, the owner can see a private usage report with request times, model, token counts, estimated costs and whether an answer was saved. The report excludes customer identifiers, messages and birth data.</p>
    <p>For monthly limits, we keep a private record of each request slot for up to 40 days. A request counts once reserved, even if the provider fails to respond. Opening a saved answer does not count.</p>
    <p><Link href="/auth">Back to sign-in</Link></p>
    <p><a href={process.env.NEXT_PUBLIC_SOURCE_URL}>Source code</a></p>
  </main>;
}
