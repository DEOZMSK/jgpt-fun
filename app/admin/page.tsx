import Link from "next/link";
import { requireLabOwner } from "../../lib/lab-auth";

export default async function OwnerPage() {
  await requireLabOwner();
  return <main lang="ru" className="lab-about">
    <h1>Панель владельца</h1>
    <p><Link href="/ru/astrology/home">Астрологическая мастерская</Link></p>
    <p><Link href="/admin/crm">CRM: зарегистрированные пользователи</Link></p>
    <p><Link href="/admin/usage" prefetch={false}>Расходы OpenAI</Link></p>
    <p><Link href="/admin/compare" prefetch={false}>Сравнение моделей</Link></p>
    <p><Link href="/chat">Перейти в чат</Link></p>
  </main>;
}
