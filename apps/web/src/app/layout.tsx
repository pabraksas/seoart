import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';

import { LocaleSwitcher } from '@/components/locale-switcher';
import { dictionaries, getDictionary, getLocale } from '@/lib/i18n';
import { getCurrentActor } from '@/lib/session';

import './globals.css';

// Локаль живёт в cookie, поэтому весь документ — и `<html lang>`, и шапка, и
// подвал — рисуется на каждый запрос: заготавливать на сборке нечего.
export const instant = false;

// Заголовок и описание берутся из словаря локали, поэтому metadata — асинхронная
// generateMetadata: статический экспорт не знает, какой cookie прислал браузер.
export async function generateMetadata(): Promise<Metadata> {
  const dictionary = await getDictionary();
  return {
    title: dictionary.meta.title,
    description: dictionary.meta.description,
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const dictionary = dictionaries[locale];
  // Авторизованный пользователь: логотип и Home ведут в кабинет, в навигации —
  // Dashboard, а справа от переключателя языка — кнопка Logout. Гость видит
  // старое меню.
  const actor = await getCurrentActor();
  const homeHref = actor !== null ? '/app' : '/';

  return (
    <html lang={locale} className="h-full">
      <body className="flex min-h-full flex-col bg-white font-sans text-neutral-900 antialiased">
        <header className="border-b border-neutral-200">
          <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-4 px-6 py-5">
            <Link href={homeHref} className="text-lg font-semibold tracking-tight">
              {dictionary.product.name}
            </Link>
            <nav className="flex items-center gap-6 text-sm text-neutral-600">
              {actor !== null ? (
                <Link href="/app" className="hover:text-neutral-900">
                  {dictionary.nav.dashboard}
                </Link>
              ) : (
                <Link href="/" className="hover:text-neutral-900">
                  {dictionary.nav.home}
                </Link>
              )}
              <Link href="/pricing" className="hover:text-neutral-900">
                {dictionary.nav.pricing}
              </Link>
              <Link href="/blog" className="hover:text-neutral-900">
                {dictionary.nav.blog}
              </Link>
              <Link href="/news" className="hover:text-neutral-900">
                {dictionary.nav.news}
              </Link>
              <Link href="/faq" className="hover:text-neutral-900">
                {dictionary.nav.faq}
              </Link>
            </nav>
            <div className="flex flex-wrap items-center gap-3">
              <LocaleSwitcher dictionary={dictionary} active={locale} />
              {actor !== null ? (
                <form action="/api/auth/logout" method="post">
                  <button
                    type="submit"
                    className="cursor-pointer rounded-md border border-neutral-300 px-3 py-1 text-sm text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900"
                  >
                    {dictionary.nav.logout}
                  </button>
                </form>
              ) : (
                <>
                  <Link href="/login" className="text-sm text-neutral-600 hover:text-neutral-900">
                    {dictionary.nav.login}
                  </Link>
                  <Link
                    href="/register"
                    className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-neutral-700"
                  >
                    {dictionary.nav.register}
                  </Link>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">{children}</main>

        <footer className="border-t border-neutral-200">
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 px-6 py-8 text-sm text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
            <p>{dictionary.footer.rights}</p>
            <nav className="flex items-center gap-6">
              <Link href="/tools" className="hover:text-neutral-900">
                {dictionary.footer.tools}
              </Link>
              <Link href="/faq" className="hover:text-neutral-900">
                {dictionary.footer.faq}
              </Link>
              <Link href="/referral" className="hover:text-neutral-900">
                {dictionary.footer.referral}
              </Link>
              <Link href="/terms" className="hover:text-neutral-900">
                {dictionary.footer.terms}
              </Link>
              <Link href="/privacy" className="hover:text-neutral-900">
                {dictionary.footer.privacy}
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
