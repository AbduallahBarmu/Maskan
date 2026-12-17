import 'server-only';
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { nextCookies } from 'better-auth/next-js';
import * as z from 'zod';
import { getDb } from '../db/client';
import { accounts, authVerifications, sessions, users } from '../db/schema';

/**
 * Sign-in (D-5): Better Auth keeps the sessions, signs the session cookie and hashes
 * passwords. Our own flows (src/server/services/auth.ts) check the code or the password,
 * then call `startSession` below. No Better Auth URL is mounted: everything goes through
 * server actions, so there are no sign-in endpoints on the web to attack.
 */

const SESSION_DAYS = 30;

/** Only callable from our server code: never registered as a URL. */
const maskanSignIn = {
  id: 'maskan-sign-in',
  endpoints: {
    startSession: createAuthEndpoint.serverOnly(
      { method: 'POST', body: z.object({ userId: z.string() }) },
      async (ctx) => {
        const user = await ctx.context.internalAdapter.findUserById(ctx.body.userId);
        if (!user) throw new Error('No such account.');
        const session = await ctx.context.internalAdapter.createSession(user.id);
        await setSessionCookie(ctx, { session, user });
        return ctx.json({ ok: true });
      },
    ),
  },
} satisfies BetterAuthPlugin;

function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!secret || secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be set, at least 32 characters (see .env.example).');
  }
  if (!baseURL) throw new Error('BETTER_AUTH_URL must be set (see .env.example).');
  return betterAuth({
    appName: 'Maskan',
    baseURL,
    secret,
    database: drizzleAdapter(getDb(), {
      provider: 'pg',
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: authVerifications,
      },
    }),
    session: {
      expiresIn: SESSION_DAYS * 24 * 60 * 60,
      // Each day of use moves the end of the session on.
      updateAge: 24 * 60 * 60,
    },
    advanced: {
      cookiePrefix: 'maskan',
      useSecureCookies: baseURL.startsWith('https://'),
      database: { generateId: () => crypto.randomUUID() },
    },
    telemetry: { enabled: false },
    // nextCookies must be last: it writes Better Auth's cookies from server actions.
    plugins: [maskanSignIn, nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as unknown as { maskanAuth?: Auth };

/** Made on first use, so building the app needs no secret and no database. */
export function getAuth(): Auth {
  globalForAuth.maskanAuth ??= createAuth();
  return globalForAuth.maskanAuth;
}
