import type { Metadata } from "next";
import { AuthPage } from "./AuthPage";

export const metadata: Metadata = { title: "Sign in — JyotishGPT" };

export default function Page() {
  return <AuthPage intro={false} />;
}
