import Link from "next/link";
import { notFound } from "next/navigation";
import { formatHistoricalOffset } from "../../../../lib/birth-coordinates";
import { birthSummary, type BirthSummary } from "../../../../lib/chat-birth";
import { readChatBirth } from "../../../../lib/chat-birth-storage";
import { requireLabOwner } from "../../../../lib/lab-auth";

export default async function CrmBirthProfilePage({ params }: { params: Promise<{ contactKey: string }> }) {
  await requireLabOwner();
  const { contactKey } = await params;
  if (!/^[a-f0-9]{64}$/.test(contactKey)) notFound();
  let birth: BirthSummary | null = null;
  let unavailable = false;
  try {
    const stored = await readChatBirth(contactKey);
    birth = stored ? birthSummary(stored) : null;
  } catch { unavailable = true; }

  return <main lang="ru" className="lab-about">
    <p><Link href="/admin/crm">Все контакты</Link></p>
    <h1>Профиль рождения</h1>
    {unavailable && <p>Профиль временно недоступен.</p>}
    {!unavailable && !birth && <p>Пользователь пока не сохранил данные рождения.</p>}
    {birth && <dl>
      <dt>Дата и местное время</dt><dd>{birth.date} · {birth.time}</dd>
      <dt>Место рождения</dt><dd>{birth.place}</dd>
      {birth.coordinates && <><dt>Точные координаты рождения</dt><dd>{birth.coordinates.latitude}, {birth.coordinates.longitude}</dd></>}
      <dt>Смещение на дату рождения</dt>
      <dd>{birth.offsetSource === "manual" ? "Подтверждено вручную" : birth.timezone} · {formatHistoricalOffset(birth.utcOffsetMinutes)}</dd>
    </dl>}
  </main>;
}
