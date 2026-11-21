import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';

import { copy } from '@/lib/copy';

import './globals.css';

export const metadata: Metadata = {
  title: copy.meta.title,
  description: copy.meta.description,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col bg-white font-sans text-neutral-900 antialiased">
        <header className="border-b border-neutral-200">
          <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-4 px-6 py-5">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              {copy.product.name}
            </Link>
            <nav className="flex items-center gap-6 text-sm text-neutral-600">
              <Link href="/" className="hover:text-neutral-900">
                {copy.nav.home}
              </Link>
              <Link href="/pricing" className="hover:text-neutral-900">
                {copy.nav.pricing}
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">{children}</main>

        <footer className="border-t border-neutral-200">
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 px-6 py-8 text-sm text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
            <p>{copy.footer.rights}</p>
            <nav className="flex items-center gap-6">
              <Link href="/terms" className="hover:text-neutral-900">
                {copy.footer.terms}
              </Link>
              <Link href="/privacy" className="hover:text-neutral-900">
                {copy.footer.privacy}
              </Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
