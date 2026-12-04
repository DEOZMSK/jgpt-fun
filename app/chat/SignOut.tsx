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
    <button disabled={state === "pending"} onClick={signOut} type="button">Sign out</button>
    {state === "failed" && <span role="alert">Could not sign out. Try again.</span>}
  </>;
}
