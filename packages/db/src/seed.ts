import { sql } from 'drizzle-orm';
import { createDb } from './client';
import { plans } from './schema';

type PlanInsert = typeof plans.$inferInsert;

/** Стартовая тарифная сетка (раздел 9 дизайна). */
const SEED_PLANS: PlanInsert[] = [
  {
    id: 'free',
    name: 'Free',
    priceUsd: '0',
    creditsPerPeriod: 1,
    maxProjects: 1,
  },
  {
    id: 'starter',
    name: 'Starter',
    priceUsd: '49',
    creditsPerPeriod: 30,
    maxProjects: 1,
  },
  {
    id: 'growth',
    name: 'Growth',
    priceUsd: '99',
    creditsPerPeriod: 100,
    maxProjects: 3,
  },
];

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (url === undefined || url === '') {
    throw new Error('DATABASE_URL не задан — seed не знает, куда писать');
  }

  const db = createDb(url);
  try {
    // on conflict do nothing: повторный seed не перезаписывает тарифы,
    // которые могли быть поправлены вручную.
    await db
      .insert(plans)
      .values(SEED_PLANS)
      .onConflictDoNothing({ target: plans.id });

    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(plans);

    console.log(`plans: ${row?.count ?? 0} строк`);
  } finally {
    await db.$client.end({ timeout: 1 });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
