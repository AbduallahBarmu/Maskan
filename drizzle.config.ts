import { loadEnvConfig } from '@next/env';
import { defineConfig } from 'drizzle-kit';

// Reads DATABASE_URL from .env.local, the same way Next.js does.
loadEnvConfig(process.cwd());

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  casing: 'snake_case',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
  strict: true,
  verbose: true,
});
