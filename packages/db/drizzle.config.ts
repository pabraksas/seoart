import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './drizzle',
  dbCredentials: {
    // URL берём из окружения: в dev это .env, в CI — секрет пайплайна.
    url: process.env.DATABASE_URL ?? '',
  },
});
