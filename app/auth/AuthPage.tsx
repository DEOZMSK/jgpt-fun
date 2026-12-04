import { redirect } from "next/navigation";
import { authProjectId, currentLabUser } from "../../lib/lab-auth";
import { EntryScreen } from "./EntryScreen";
import { SignIn } from "./SignIn";

export async function AuthPage({ intro }: { intro: boolean }) {
  if (await currentLabUser()) redirect("/chat");
  return <EntryScreen intro={intro}>
    <SignIn configured={Boolean(authProjectId())} flowId={process.env.JGPT_FUN_AUTH_FLOW_ID || "sign-up-or-in"} />
  </EntryScreen>;
}
