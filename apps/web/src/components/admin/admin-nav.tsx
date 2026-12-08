'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import type { AdminCopy } from '@/lib/admin-copy';

interface Props {
  readonly copy: AdminCopy;
}

/** Вкладки админки: аккаунты и тарифы — разные страницы, подсветка по пути. */
const TABS = [
  { href: '/admin', label: 'accounts' },
  { href: '/admin/plans', label: 'plans' },
] as const;

/**
 * Переключатель разделов админки.
 *
 * Тарифная сетка глобальная (не привязана к аккаунту), поэтому живёт отдельной
 * страницей: на `/admin` без выбранного клиента оператор видит только итоги и
 * поиск, а сетка не отвлекает и не открывается случайно.
 */
export function AdminNav({ copy }: Props) {
  const pathname = usePathname();

  return (
    <nav aria-label={copy.heading} className="flex flex-wrap gap-2">
      {TABS.map((tab) => {
        const active =
          tab.href === '/admin' ? pathname === '/admin' : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              active
                ? 'bg-neutral-900 text-white'
                : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            {copy.adminNav[tab.label]}
          </Link>
        );
      })}
    </nav>
  );
}
