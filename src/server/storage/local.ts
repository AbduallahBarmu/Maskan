import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { UPLOAD_SECONDS, type FileStorage } from './types';

interface Ticket {
  key: string;
  type: string;
  size: number;
  /** Seconds since 1970. */
  until: number;
}

function secret(): string {
  const value = process.env.BETTER_AUTH_SECRET;
  if (!value) throw new Error('BETTER_AUTH_SECRET is needed to sign upload addresses.');
  return value;
}

const sign = (body: string) => createHmac('sha256', secret()).update(body).digest('base64url');

/** A signed upload ticket for /api/uploads/[ticket]: the local stand-in for a presigned URL. */
export function makeTicket(ticket: Ticket): string {
  const body = Buffer.from(JSON.stringify(ticket)).toString('base64url');
  return `${body}.${sign(body)}`;
}

/** The ticket, if it is ours, unchanged and not expired. */
export function readTicket(token: string, now: Date): Ticket | null {
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const ticket = JSON.parse(Buffer.from(body, 'base64url').toString()) as Ticket;
    return ticket.until * 1000 > now.getTime() ? ticket : null;
  } catch {
    return null;
  }
}

/** Files in a folder on this machine, outside `public/`, for development and tests. */
export function localStorage(dir: string): FileStorage {
  const root = path.resolve(dir);
  const fileOf = (key: string) => {
    const file = path.resolve(root, key);
    if (!file.startsWith(root + path.sep)) throw new Error(`Bad storage key: ${key}`);
    return file;
  };
  return {
    async uploadTarget(key, type, size) {
      const until = Math.floor(Date.now() / 1000) + UPLOAD_SECONDS;
      return {
        url: `/api/uploads/${makeTicket({ key, type, size, until })}`,
        headers: { 'Content-Type': type },
      };
    },
    async read(key, maxBytes) {
      try {
        const file = fileOf(key);
        if ((await stat(file)).size > maxBytes) return null;
        return await readFile(file);
      } catch {
        return null;
      }
    },
    async write(key, body) {
      const file = fileOf(key);
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, body);
    },
    async remove(keys) {
      await Promise.all(keys.map((key) => rm(fileOf(key), { force: true })));
    },
  };
}
