"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

// Keep one neutral response for unknown pages and denied owner routes.
// Retry only on request. A fresh server render must authorize the route again.
export default function NotFound() {
  const ru = usePathname().startsWith("/ru/");
  const router = useRouter();
  return <main lang={ru ? "ru" : "en"} className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-5 px-6 py-10">
    <p className="text-sm font-semibold tracking-widest text-zinc-500">404</p>
    <h1 className="text-3xl font-semibold tracking-tight">{ru ? "Страница не найдена" : "Page not found"}</h1>
    <p className="leading-relaxed text-zinc-600">{ru
      ? "Проверь ссылку. Если эта страница раньше открывалась, повтори попытку или войди заново."
      : "Check the link. If you could open this page before, try again or sign in."}</p>
    <div className="flex flex-wrap items-center gap-5">
      <button type="button" className="rounded-xl bg-zinc-950 px-5 py-3 text-white" onClick={() => router.refresh()}>
        {ru ? "Повторить" : "Try again"}
      </button>
      <Link href="/auth" prefetch={false} className="underline">{ru ? "Войти" : "Sign in"}</Link>
    </div>
  </main>;
}
