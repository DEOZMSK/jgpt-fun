"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import styles from "./entry-screen.module.css";

const SignInFlow = dynamic(() => import("@descope/nextjs-sdk").then((module) => module.Descope), {
  ssr: false,
  loading: () => <p role="status">Loading sign-in…</p>,
});

export function SignIn({ configured, flowId }: { configured: boolean; flowId: string }) {
  return <section className={styles.signIn} aria-labelledby="sign-in-title">
    <h2 id="sign-in-title">Welcome to JyotishGPT</h2>
    <p>Sign in to start your personal Jyotish reading.</p>
    {configured
      ? <ConnectedSignIn flowId={flowId} />
      : <p role="status" className={styles.notice}>Sign-in is temporarily unavailable.</p>}
    <footer>
      <Link href="/privacy">Privacy</Link>
      <a href={process.env.NEXT_PUBLIC_SOURCE_URL}>Source code</a>
    </footer>
  </section>;
}

function ConnectedSignIn({ flowId }: { flowId: string }) {
  const [failed, setFailed] = useState(false);

  return <>
    <SignInFlow flowId={flowId} theme="dark" onSuccess={() => window.location.replace("/chat")}
      onError={() => setFailed(true)} />
    {failed && <p role="alert" className={styles.notice}>Sign-in could not be completed. Try again.</p>}
  </>;
}
