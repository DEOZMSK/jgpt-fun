import Link from "next/link";

export default function PrivacyPage() {
  return <main className="lab-about">
    <h1>Privacy</h1>
    <p>Sign-in uses Descope, which stores your verified email and manages your session. Google processes sign-in if you choose Google. The application owner can see registered email addresses for account management. Signing in does not subscribe you to marketing emails.</p>
    <p>This sign-in preview does not request birth details or send chat messages to a model.</p>
    <p><Link href="/auth">Back to sign-in</Link></p>
    <p><a href={process.env.NEXT_PUBLIC_SOURCE_URL}>Source code</a></p>
  </main>;
}
