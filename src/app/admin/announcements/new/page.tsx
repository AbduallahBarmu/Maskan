import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AnnouncementForm } from '@/features/admin/AnnouncementForms';
import { AdminHead } from '@/features/admin/ui';
import { istanbulDay } from '@/lib/shift-rules';
import { audienceSizes } from '@/server/services/admin/announcements';
import { requireStaff } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.news');
  return { title: t('write') };
}

async function NewAnnouncementContent() {
  await connection();
  await requireStaff('announce');
  const t = await getTranslations('admin.news');
  return (
    <>
      <AdminHead eyebrow={t('heading')} title={t('write')} />
      <AnnouncementForm sizes={await audienceSizes()} today={istanbulDay(new Date())} />
    </>
  );
}

export default function NewAnnouncement() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <NewAnnouncementContent />
    </Suspense>
  );
}
