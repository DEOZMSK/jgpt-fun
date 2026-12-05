import Link from "next/link";

export default function PrivacyPage() {
  return <main className="lab-about">
    <h1>Privacy</h1>
    <p>Sign-in uses Descope, which stores your verified email and manages your session. Google processes sign-in if you choose Google. After you open the chat, we save your verified email in private Vercel storage so the application owner can manage accounts. Signing in does not subscribe you to marketing emails.</p>
    <p>If you submit a birth profile, its birth date, time and location are saved in private Vercel storage for your personal reading. You and the application owner can view your birth details. Chart facts are stored privately when you prepare your birth chart. This preview does not send messages or birth details to an AI model.</p>
    <p><Link href="/auth">Back to sign-in</Link></p>
    <p><a href={process.env.NEXT_PUBLIC_SOURCE_URL}>Source code</a></p>
  </main>;
}
