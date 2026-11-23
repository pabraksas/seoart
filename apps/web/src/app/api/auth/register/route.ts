/**
 * POST /api/auth/register — создаёт аккаунт и отправляет письмо с подтверждением.
 *
 * Сессию не выдаём: email ещё не подтверждён, а вход после регистрации человек
 * сделает сам (или по ссылке из письма). Правила регистрации — в @seobot/auth.
 */

import { registerAccount } from '@seobot/auth';
import { getDb } from '@seobot/db';
import type { NextRequest } from 'next/server';
import { fail, ok, readFields } from '@/lib/auth-request';
import { publicOrigin } from '@/lib/public-origin';

export async function POST(request: NextRequest): Promise<Response> {
  const fields = await readFields(request);

  try {
    const created = await registerAccount(
      getDb(),
      {
        email: fields.email ?? '',
        password: fields.password ?? '',
        accountName: fields.accountName,
      },
      { origin: publicOrigin(request) },
    );

    return ok(
      request,
      '/login?registered=1',
      { userId: created.userId, accountId: created.accountId },
    );
  } catch (error) {
    return fail(request, error, '/register');
  }
}
