import type { Metadata } from 'next';

import { getDictionary } from '@/lib/i18n';
import { requireActor } from '@/lib/session';
import { ProjectForm } from '@/components/project-form';

export async function generateMetadata(): Promise<Metadata> {
  const dictionary = await getDictionary();
  return {
    title: `${dictionary.auth.projects.formHeading} · ${dictionary.product.name}`,
  };
}

// Страница живёт на каждый запрос: контент зависит от cookie, заготавливать
// на сборке нечего.
export const instant = false;

/**
 * Форма «добавить сайт». Страница — серверная: заголовок и подводку берёт из
 * словаря, сам `ProjectForm` — клиентский (fetch + роутер).
 */
export default async function NewProjectPage() {
  // requireActor: без сессии — редирект на /login.
  await requireActor();
  const dictionary = await getDictionary();

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-8">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">{dictionary.auth.projects.formHeading}</h1>
        <p className="text-neutral-600">{dictionary.auth.projects.formLead}</p>
      </section>

      <ProjectForm dictionary={dictionary} />
    </div>
  );
}
