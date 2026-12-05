import Link from "next/link";
import { listVerifiedContacts } from "../../../lib/crm-contacts";
import { requireLabOwner } from "../../../lib/lab-auth";

export default async function CrmPage() {
  await requireLabOwner();
  const directory = await listVerifiedContacts();

  return <main lang="ru" className="lab-about">
    <h1>CRM</h1>
    <p><Link href="/admin">Панель владельца</Link></p>
    <h2>Зарегистрированные пользователи</h2>
    {!directory && <p>Список контактов временно недоступен.</p>}
    {directory?.contacts.length === 0 && <p>Подтверждённые контакты появятся после входа пользователей в чат.</p>}
    {directory && directory.contacts.length > 0 && <ul>{directory.contacts.map((contact) =>
      <li key={contact.key} className="break-all"><Link href={`/admin/crm/${contact.key}`} prefetch={false}>{contact.email}</Link></li>)}</ul>}
    {directory?.hasMore && <p>Показаны первые 100 записей.</p>}
  </main>;
}
