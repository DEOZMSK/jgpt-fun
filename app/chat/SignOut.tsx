"use client";

import { useDescope } from "@descope/nextjs-sdk/client";
import { useState } from "react";

export function SignOut() {
  const { logout } = useDescope();
  const [state, setState] = useState<"ready" | "pending" | "failed">("ready");

  async function signOut() {
    setState("pending");
    try {
      const response = await logout();
      if (!response.ok) throw new Error("Sign-out failed.");
      window.location.replace("/auth");
    } catch {
      setState("failed");
    }
  }

  return <>
    <button disabled={state === "pending"} onClick={signOut} type="button">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5v16h5M9 12h12m-5-5 5 5-5 5"/></svg>
      {state === "pending" ? "Signing out…" : "Sign out"}
    </button>
    {state === "failed" && <span role="alert">Could not sign out. Try again.</span>}
  </>;
}
