import type { IconName } from '@/components/Icon';
import type { PlanPurpose, Transport } from '@/types/plan';

export const transportIcons: Record<Transport, IconName> = {
  flight: 'plane',
  bus: 'bus',
  train: 'train',
  car: 'car',
};

export const purposeIcons: Record<PlanPurpose, IconName> = {
  tourism: 'globe',
  umrah: 'mosque',
  ziyarah: 'star',
  relocation: 'home',
  study: 'book',
  family: 'users',
  other: 'more',
};
