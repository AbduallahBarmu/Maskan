import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { members } from '@/server/db/sample/members';
import { fileReport, readScreenshot, startScreenshot } from '@/server/services/reports';
import { fileStorage, setFileStorage } from '@/server/storage';
import { localStorage, readTicket } from '@/server/storage/local';
import { reportStore } from '@/server/store/reports';

const layla = members.find((m) => m.id === 'member-layla')!;
const now = new Date();
let dir: string;

beforeAll(async () => {
  process.env.BETTER_AUTH_SECRET ??= 'unit-test-secret-0000000000000000000000';
  dir = await mkdtemp(path.join(tmpdir(), 'maskan-reports-'));
  setFileStorage(localStorage(dir));
});
afterAll(async () => {
  setFileStorage(undefined);
  await rm(dir, { recursive: true, force: true });
});

const screenshot = () =>
  sharp({ create: { width: 900, height: 1600, channels: 3, background: '#eeeeee' } })
    .withExif({ IFD0: { Make: 'Phone' } })
    .png()
    .toBuffer();

/** What her browser does with the address it was given. */
async function upload(body: Buffer, type = 'image/png') {
  const start = await startScreenshot(layla, { type, size: body.length });
  if (!start.ok) throw new Error(start.reason);
  const ticket = readTicket(start.target.url.split('/').pop()!, new Date());
  await fileStorage().write(ticket!.key, body, type);
  return start.id;
}

const target = { kind: 'listing' as const, listingId: 'room-near-university' };

describe('report screenshots', () => {
  it('refuses files that are not pictures', async () => {
    expect(await startScreenshot(layla, { type: 'application/pdf', size: 10 })).toEqual({
      ok: false,
      reason: 'notImage',
    });
  });

  it('are kept with the report, cleaned, for staff to open', async () => {
    const ids = [await upload(await screenshot()), await upload(await screenshot())];
    const result = await fileReport(
      layla,
      target,
      'rules',
      'The photos are not this room.',
      now,
      ids,
    );
    expect(result.ok).toBe(true);
    const report = (await reportStore().all()).at(-1)!;
    expect(report.pictures).toEqual(ids.map((id) => `report-pictures/member-layla/${id}.jpg`));
    const kept = await readScreenshot(report.id, 1);
    const meta = await sharp(kept!).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.exif).toBeUndefined();
    expect(await readScreenshot(report.id, 2)).toBeNull();
  });

  it('a screenshot that never arrived, or a made-up name, sends nothing', async () => {
    const before = (await reportStore().all()).length;
    const missing = crypto.randomUUID();
    expect(await fileReport(layla, target, 'rules', '', now, [missing])).toEqual({
      ok: false,
      reason: 'notImage',
    });
    expect(await fileReport(layla, target, 'rules', '', now, ['../../etc/passwd'])).toEqual({
      ok: false,
      reason: 'notImage',
    });
    expect((await reportStore().all()).length).toBe(before);
  });
});
