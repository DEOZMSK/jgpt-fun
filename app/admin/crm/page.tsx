import descope from "@descope/node-sdk";
import Link from "next/link";
import { authProjectId, requireLabOwner } from "../../../lib/lab-auth";

async function readContacts() {
  const managementKey = process.env.JGPT_FUN_CRM_READ_KEY;
  if (!managementKey) return null;

  try {
    const sdk = descope({ projectId: authProjectId(), managementKey });
    const result = await sdk.management.user.searchAll(undefined, undefined, 101, 0);
    if (!result.ok || !result.data) return null;
    return result.data;
  } catch {
    return null;
  }
}

export default async function CrmPage() {
  await requireLabOwner();
  const contacts = await readContacts();

  return <main lang="ru" className="lab-about">
    <h1>CRM</h1>
    <p><Link href="/admin">Панель владельца</Link></p>
    <h2>Зарегистрированные пользователи</h2>
    {contacts === null
      ? <p>Список контактов временно недоступен.</p>
      : <ul>{contacts.slice(0, 100).filter((user) => user.verifiedEmail && user.email).map((user) =>
        <li key={user.userId} className="break-all">{user.email}</li>)}</ul>}
    {contacts && contacts.length > 100 && <p>Показаны первые 100 записей.</p>}
  </main>;
}
